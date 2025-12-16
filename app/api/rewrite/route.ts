import { NextResponse } from "next/server";

export const runtime = "nodejs";

type RewriteRequest = {
  text?: string;
};

export async function POST(req: Request) {
  let body: RewriteRequest;
  try {
    body = (await req.json()) as RewriteRequest;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const text = (body.text ?? "").trim();
  if (!text) return NextResponse.json({ error: "Missing text" }, { status: 400 });

  const mockAi = process.env.MOCK_AI === "1";
  if (mockAi) {
    // TEST-ONLY deterministic mock: easy to remove later.
    const rewritten = text
      .replace(/^Title:\s*/i, "")
      .trim()
      .replace(/\s+/g, " ");
    return NextResponse.json({
      rewritten: `✨ ${rewritten}\n✅ Clean and professional\n⭐ Ready to publish`,
    });
  }

  // Free / best-effort inference. Unauthenticated calls may be rate-limited.
  const model = "google/flan-t5-base";
  const prompt = `Rewrite this Divar ad text professionally and persuasively:\n\n${text}\n`;

  const hfRes = await fetch(`https://api-inference.huggingface.co/models/${model}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      inputs: prompt,
      parameters: { max_new_tokens: 160, temperature: 0.7 },
    }),
  });

  const raw = await hfRes.text();
  if (!hfRes.ok) {
    return NextResponse.json(
      { error: "AI endpoint failed (best-effort).", details: raw },
      { status: 502 }
    );
  }

  // HF can return: [{generated_text:"..."}] or {"generated_text":"..."} or other shapes.
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    parsed = null;
  }

  const rewritten =
    (Array.isArray(parsed) && typeof (parsed as any)[0]?.generated_text === "string" && (parsed as any)[0].generated_text) ||
    (parsed && typeof (parsed as any).generated_text === "string" && (parsed as any).generated_text) ||
    raw;

  return NextResponse.json({ rewritten: String(rewritten).trim() });
}


