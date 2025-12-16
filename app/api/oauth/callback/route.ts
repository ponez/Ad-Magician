import { NextResponse } from "next/server";
import { getOAuthState, setTokens } from "../../_lib/tokenStore";
import { query, queryOne } from "../../_lib/db";
import { setUserId } from "../../_lib/session";

export const runtime = "nodejs";

type TokenResponse = {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  token_type?: string;
  scope?: string;
  error?: string;
  error_description?: string;
};

type DivarUserResponse = {
  phone_numbers?: string[];
  user_id?: string;
};

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const error = url.searchParams.get("error");
  const errorDescription = url.searchParams.get("error_description");

  // Mock mode: skip OAuth and create a mock session
  if (process.env.MOCK_ADS === "1") {
    try {
      // Find or create a mock user
      let mockUser = await queryOne<{ id: number }>(
        "SELECT id FROM users WHERE phone = $1 LIMIT 1",
        ["mock-user"]
      );

      if (!mockUser) {
        const result = await query<{ id: number }>(
          `INSERT INTO users (phone, access_token, refresh_token) 
           VALUES ($1, $2, $3) 
           RETURNING id`,
          ["mock-user", "mock-token", "mock-refresh-token"]
        );
        mockUser = result[0];
      }

      if (mockUser) {
        await setUserId(mockUser.id);
        return NextResponse.redirect(new URL("/?oauth=success", url));
      }
    } catch (err) {
      console.error("Mock mode DB error:", err);
      // Fall through to error
    }
  }

  if (error) {
    return NextResponse.redirect(
      new URL(`/?oauth=error&reason=${encodeURIComponent(`${error}${errorDescription ? `:${errorDescription}` : ""}`)}`, url)
    );
  }

  if (!code) {
    return NextResponse.redirect(new URL("/?oauth=error&reason=missing_code", url));
  }

  const expectedState = getOAuthState();
  if (expectedState && state && state !== expectedState) {
    return NextResponse.redirect(new URL("/?oauth=error&reason=bad_state", url));
  }

  const clientId = process.env.DIVAR_CLIENT_ID;
  const clientSecret = process.env.DIVAR_CLIENT_SECRET;
  const redirectUri = process.env.OAUTH_REDIRECT_URI ?? "http://localhost:3000/api/oauth/callback";
  const apiKey = process.env.DIVAR_API_KEY;

  if (!clientId || !clientSecret) {
    return NextResponse.json(
      { error: "Missing env DIVAR_CLIENT_ID or DIVAR_CLIENT_SECRET" },
      { status: 500 }
    );
  }

  // Exchange code for tokens
  const tokenRes = await fetch("https://oauth.divar.ir/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
    }).toString(),
  });

  const tokenData = (await tokenRes.json()) as TokenResponse;

  if (!tokenRes.ok || !tokenData.access_token) {
    return NextResponse.redirect(
      new URL(`/?oauth=error&reason=${encodeURIComponent(tokenData.error_description ?? "token_exchange_failed")}`, url)
    );
  }

  // Fetch user info from Divar API
  let phone: string | null = null;
  let divarUserId: string | null = null;

  if (apiKey) {
    try {
      const userRes = await fetch("https://open-api.divar.ir/v1/open-platform/users", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
          Authorization: `Bearer ${tokenData.access_token}`,
        },
        body: "{}",
      });

      if (userRes.ok) {
        const userData = (await userRes.json()) as DivarUserResponse;
        phone = userData.phone_numbers?.[0] ?? null;
        divarUserId = userData.user_id ?? null;
      }
    } catch (err) {
      console.error("Error fetching user info from Divar:", err);
      // Continue without user info - tokens are still valid
    }
  }

  // Save or update user in database
  try {
    const expiresAt = tokenData.expires_in
      ? new Date(Date.now() + tokenData.expires_in * 1000)
      : null;

    // Try to find existing user by divar_user_id or phone
    let user = null;
    if (divarUserId) {
      user = await queryOne<{ id: number }>("SELECT id FROM users WHERE divar_user_id = $1 LIMIT 1", [
        divarUserId,
      ]);
    }
    if (!user && phone) {
      user = await queryOne<{ id: number }>("SELECT id FROM users WHERE phone = $1 LIMIT 1", [phone]);
    }

    let userId: number;

    if (user) {
      // Update existing user
      userId = user.id;
      await query(
        `UPDATE users 
         SET access_token = $1, refresh_token = $2, expires_at = $3, 
             phone = COALESCE($4, phone), divar_user_id = COALESCE($5, divar_user_id),
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $6`,
        [
          tokenData.access_token,
          tokenData.refresh_token ?? null,
          expiresAt,
          phone,
          divarUserId,
          userId,
        ]
      );
    } else {
      // Create new user
      const result = await query<{ id: number }>(
        `INSERT INTO users (divar_user_id, phone, access_token, refresh_token, expires_at)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id`,
        [divarUserId, phone, tokenData.access_token, tokenData.refresh_token ?? null, expiresAt]
      );
      userId = result[0].id;
    }

    // Set session cookie
    await setUserId(userId);

    return NextResponse.redirect(new URL("/?oauth=success", url));
  } catch (err) {
    console.error("Error saving user to database:", err);
    return NextResponse.redirect(
      new URL(`/?oauth=error&reason=${encodeURIComponent("database_error")}`, url)
    );
  }
}
