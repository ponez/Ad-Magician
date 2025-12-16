import { NextResponse } from "next/server";
import { queryOne, query } from "../../_lib/db";

export const runtime = "nodejs";

function getZarinpalApiBase() {
  const sandbox = process.env.ZARINPAL_SANDBOX === "1";
  return sandbox ? "https://sandbox.zarinpal.com" : "https://api.zarinpal.com";
}

// Zarinpal redirects user back with ?Authority=...&Status=OK|NOK
export async function GET(req: Request) {
  const url = new URL(req.url);
  const authority = url.searchParams.get("Authority");
  const status = url.searchParams.get("Status");
  const apiBase = getZarinpalApiBase();

  if (!authority) {
    return NextResponse.redirect(new URL("/?zarinpal=error&reason=missing_authority", url));
  }

  // If user cancelled or failed before payment:
  if (status !== "OK") {
    try {
      await query("UPDATE payments SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE zarinpal_authority = $2", [
        "failed",
        authority,
      ]);
    } catch {
      // ignore
    }
    return NextResponse.redirect(new URL(`/?zarinpal=failed&authority=${encodeURIComponent(authority)}`, url));
  }

  const merchantId = (process.env.ZARINPAL_MERCHANT_ID ?? "").trim();
  if (!merchantId) {
    return NextResponse.redirect(new URL("/?zarinpal=error&reason=missing_merchant", url));
  }

  // Look up amount for verify request
  const payment = await queryOne<{ amount: number }>(
    "SELECT amount FROM payments WHERE zarinpal_authority = $1 LIMIT 1",
    [authority]
  );

  const amount = payment?.amount ?? 0;
  if (!amount) {
    return NextResponse.redirect(new URL("/?zarinpal=error&reason=missing_amount", url));
  }

  // Verify payment
  const verifyRes = await fetch(`${apiBase}/pg/v4/payment/verify.json`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      merchant_id: merchantId,
      amount,
      authority,
    }),
  });

  const text = await verifyRes.text();
  let parsed: any = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = null;
  }

  const code = parsed?.data?.code ?? parsed?.code ?? null;
  const refId = parsed?.data?.ref_id ?? parsed?.data?.refId ?? null;

  // Zarinpal commonly uses:
  // - code=100 success
  // - code=101 already verified
  const paid = code === 100 || code === 101;

  try {
    await query(
      "UPDATE payments SET status = $1, zarinpal_ref_id = $2, metadata = $3, updated_at = CURRENT_TIMESTAMP WHERE zarinpal_authority = $4",
      [paid ? "paid" : "failed", refId ? String(refId) : null, { code, raw: parsed ?? text }, authority]
    );
  } catch {
    // ignore
  }

  const redirectTo = paid
    ? `/?zarinpal=paid&ref_id=${encodeURIComponent(String(refId ?? ""))}`
    : `/?zarinpal=failed&reason=${encodeURIComponent(String(code ?? "verify_failed"))}`;

  return NextResponse.redirect(new URL(redirectTo, url));
}


