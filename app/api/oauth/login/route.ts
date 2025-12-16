import { NextResponse } from "next/server";
import { setOAuthState } from "../../_lib/tokenStore";

export const runtime = "nodejs";

export async function GET(req: Request) {
  // TEST-ONLY: when mocking ads, skip Divar OAuth entirely.
  if (process.env.MOCK_ADS === "1") {
    const origin = new URL(req.url).origin;
    return NextResponse.redirect(new URL("/?oauth=mock", origin));
  }

  const clientId = process.env.DIVAR_CLIENT_ID;
  const redirectUri = process.env.OAUTH_REDIRECT_URI ?? "http://localhost:3000/api/oauth/callback";
  const scope = process.env.DIVAR_OAUTH_SCOPE ?? "USER_PHONE USER_POSTS_GET POST_GET offline_access";

  if (!clientId) {
    return NextResponse.json(
      { error: "Missing env DIVAR_CLIENT_ID" },
      { status: 500 }
    );
  }

  // TEST-ONLY: single-user state value stored in memory.
  const state = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
  setOAuthState(state);

  const params = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    scope,
    state,
    redirect_uri: redirectUri,
  });

  const url = `https://oauth.divar.ir/oauth2/auth?${params.toString()}`;
  return NextResponse.redirect(url);
}


