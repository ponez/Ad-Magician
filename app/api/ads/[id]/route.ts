import { NextResponse } from "next/server";
import { clearTokens, getAccessToken, getRefreshToken, setTokens } from "../../_lib/tokenStore";
import { getUserId } from "../../_lib/session";

export const runtime = "nodejs";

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

function pickFirstString(input: unknown): string | null {
  if (typeof input === "string" && input.trim()) return input;
  if (Array.isArray(input)) {
    for (const v of input) {
      if (typeof v === "string" && v.trim()) return v;
      if (v && typeof v === "object" && typeof (v as any).url === "string") return (v as any).url;
    }
  }
  return null;
}

export async function GET(_req: Request, ctx: { params: { id: string } }) {
  const { id } = ctx.params;
  const mockAds = process.env.MOCK_ADS === "1";
  if (mockAds) {
    return NextResponse.json({
      id,
      title: "iPhone 13 Pro (Mock)",
      description:
        "Used iPhone 13 Pro, clean, no scratch.\n- 128GB\n- FaceID OK\n- Battery 90%\n- Includes box",
      image: "https://picsum.photos/seed/admagician1/600/400",
    });
  }

  const apiKey = process.env.DIVAR_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "Missing env DIVAR_API_KEY" }, { status: 500 });

  const accessToken = await getAccessToken();
  if (!accessToken) return NextResponse.json({ error: "Not logged in" }, { status: 401 });

  const callDetails = async (token: string) => {
    return fetch(`https://open-api.divar.ir/v1/open-platform/finder/post/${encodeURIComponent(id)}`, {
      headers: {
        "x-api-key": apiKey,
        Authorization: `Bearer ${token}`,
      },
    });
  };

  let res = await callDetails(accessToken);
  if (res.status === 401) {
    const refreshed = await refreshAccessToken();
    if (refreshed) res = await callDetails(refreshed);
  }

  if (res.status === 401) {
    await clearTokens();
    return NextResponse.json({ error: "Session expired. Please login again." }, { status: 401 });
  }

  if (!res.ok) {
    const text = await res.text();
    return NextResponse.json({ error: "Failed to fetch ad details", details: text }, { status: 502 });
  }

  const data = (await res.json()) as Record<string, unknown>;

  const title =
    (data["title"] as string | undefined) ??
    (data["subject"] as string | undefined) ??
    ((data["post"] as any)?.title as string | undefined) ??
    "";

  const description =
    (data["description"] as string | undefined) ??
    (data["desc"] as string | undefined) ??
    (data["text"] as string | undefined) ??
    ((data["post"] as any)?.description as string | undefined) ??
    "";

  const image =
    pickFirstString(data["image"]) ??
    pickFirstString(data["images"]) ??
    pickFirstString((data["post"] as any)?.images) ??
    null;

  return NextResponse.json({ id, title, description, image });
}
