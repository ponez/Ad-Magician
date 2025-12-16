import { NextResponse } from "next/server";
import { queryOne, query } from "../../_lib/db";
import { getUserId, setUserId } from "../../_lib/session";

export const runtime = "nodejs";

type ReqBody = {
  amount?: number;
  description?: string;
  mobile?: string;
  email?: string;
};

function getZarinpalBase() {
  const sandbox = process.env.ZARINPAL_SANDBOX === "1";
  return sandbox ? "https://sandbox.zarinpal.com" : "https://www.zarinpal.com";
}

export async function POST(req: Request) {
  const mock = process.env.MOCK_ZARINPAL === "1";
  const merchantId = (process.env.ZARINPAL_MERCHANT_ID ?? "").trim();
  const origin = new URL(req.url).origin;
  const callbackUrl = process.env.ZARINPAL_CALLBACK_URL ?? `${origin}/api/zarinpal/callback`;
  const sandbox = process.env.ZARINPAL_SANDBOX === "1";
  const apiBase = sandbox ? "https://sandbox.zarinpal.com" : "https://api.zarinpal.com";
  const gatewayBase = sandbox ? "https://sandbox.zarinpal.com" : "https://www.zarinpal.com";

  let body: ReqBody = {};
  try {
    body = (await req.json()) as ReqBody;
  } catch {
    body = {};
  }

  const amount = Number.isFinite(body.amount) ? (body.amount as number) : 1000;
  const description = (body.description ?? "Ad Magician test payment").toString();

  // TEST-ONLY: keep this intentionally minimal.
  if (mock || !merchantId) {
    return NextResponse.json({
      mode: "mock",
      authority: "A000000000000000000000000000000000",
      startPayUrl: `${gatewayBase}/pg/StartPay/A000000000000000000000000000000000`,
      request: {
        merchant_id: merchantId || "(empty)",
        amount,
        description,
        callback_url: callbackUrl,
      },
    });
  }

  // Request payment (v4)
  const res = await fetch(`${apiBase}/pg/v4/payment/request.json`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      merchant_id: merchantId,
      amount,
      description,
      callback_url: callbackUrl,
      ...(body.mobile ? { mobile: body.mobile } : null),
      ...(body.email ? { email: body.email } : null),
    }),
  });

  const text = await res.text();
  if (!res.ok) {
    return NextResponse.json({ error: "Zarinpal request failed", details: text }, { status: 502 });
  }

  let parsed: any = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = null;
  }

  const authority = parsed?.data?.authority ?? parsed?.authority ?? null;
  const code = parsed?.data?.code ?? parsed?.code ?? null;

  // Persist payment (best-effort) so callback can verify amount/status.
  try {
    let userId = await getUserId();
    if (!userId) {
      // Create a lightweight guest user to attach the payment to.
      const existing = await queryOne<{ id: number }>("SELECT id FROM users WHERE phone = $1 LIMIT 1", ["guest"]);
      if (existing) {
        userId = existing.id;
      } else {
        const created = await query<{ id: number }>(
          "INSERT INTO users (phone, access_token) VALUES ($1, $2) RETURNING id",
          ["guest", null]
        );
        userId = created[0]?.id ?? null;
      }
      if (userId) await setUserId(userId);
    }

    if (authority && userId) {
      await query(
        `INSERT INTO payments (user_id, zarinpal_authority, amount, status, metadata)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (zarinpal_authority) DO UPDATE
           SET amount = EXCLUDED.amount, status = EXCLUDED.status, metadata = EXCLUDED.metadata, updated_at = CURRENT_TIMESTAMP`,
        [userId, authority, amount, "pending", { code, raw: parsed ?? text }]
      );
    }
  } catch {
    // ignore DB errors for test route
  }

  return NextResponse.json({
    mode: sandbox ? "sandbox" : "production",
    code,
    authority,
    startPayUrl: authority ? `${gatewayBase}/pg/StartPay/${authority}` : null,
    raw: parsed ?? text,
  });
}


