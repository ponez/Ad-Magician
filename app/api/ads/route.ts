import { NextResponse } from "next/server";
import { clearTokens, getAccessToken, getRefreshToken, setTokens } from "../_lib/tokenStore";
import { getUserId } from "../_lib/session";

export const runtime = "nodejs";

type DivarPostsResponse = {
  posts?: Array<Record<string, unknown>>;
};

async function refreshAccessToken() {
  const refreshToken = await getRefreshToken();
  if (!refreshToken) return null;

  const clientId = process.env.DIVAR_CLIENT_ID;
  const clientSecret = process.env.DIVAR_CLIENT_SECRET;
  const redirectUri = process.env.OAUTH_REDIRECT_URI ?? "http://localhost:3000/api/oauth/callback";

  if (!clientId || !clientSecret) return null;

  const res = await fetch("https://oauth.divar.ir/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
    }).toString(),
  });

  const data = (await res.json()) as { access_token?: string; refresh_token?: string; expires_in?: number };
  if (!res.ok || !data.access_token) return null;

  const userId = await getUserId();
  if (!userId) return null;

  await setTokens({
    userId,
    accessToken: data.access_token,
    refreshToken: data.refresh_token ?? refreshToken,
    expiresIn: data.expires_in,
  });

  return data.access_token;
}

export async function GET() {
  const mockAds = process.env.MOCK_ADS === "1";
  if (mockAds) {
    return NextResponse.json([
      {
        id: "mock-1",
        title: "iPhone 13 Pro (Mock)",
        description: "Used, clean, no scratch. Battery 90%. Includes box.",
        image: "https://picsum.photos/seed/admagician1/200/200",
      },
    ]);
  }

  const apiKey = process.env.DIVAR_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "Missing env DIVAR_API_KEY" }, { status: 500 });
  }

  const accessToken = await getAccessToken();
  if (!accessToken) {
    return NextResponse.json({ error: "Not logged in" }, { status: 401 });
  }

  const callList = async (token: string) => {
    return fetch("https://open-api.divar.ir/v1/open-platform/finder/user-posts", {
      headers: {
        "x-api-key": apiKey,
        Authorization: `Bearer ${token}`,
      },
    });
  };

  let res = await callList(accessToken);
  if (res.status === 401) {
    const refreshed = await refreshAccessToken();
    if (refreshed) res = await callList(refreshed);
  }

  if (res.status === 401) {
    await clearTokens();
    return NextResponse.json({ error: "Session expired. Please login again." }, { status: 401 });
  }

  if (!res.ok) {
    const text = await res.text();
    return NextResponse.json({ error: "Failed to fetch ads", details: text }, { status: 502 });
  }

  const data = (await res.json()) as DivarPostsResponse;
  const posts = Array.isArray(data.posts) ? data.posts : [];

  const mapped = posts.map((p) => {
    const id =
      (p["token"] as string | undefined) ??
      (p["id"] as string | undefined) ??
      (p["post_token"] as string | undefined) ??
      (p["postToken"] as string | undefined) ??
      "";

    const title =
      (p["title"] as string | undefined) ?? (p["subject"] as string | undefined) ?? "";

    const description =
      (p["description"] as string | undefined) ?? (p["desc"] as string | undefined) ?? null;

    const image =
      (p["image"] as string | undefined) ??
      (p["thumbnail"] as string | undefined) ??
      (p["image_url"] as string | undefined) ??
      null;

    return { id, title, description, image };
  });

  return NextResponse.json(mapped);
}
