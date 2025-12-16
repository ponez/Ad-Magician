"use client";

import { useEffect, useMemo, useState } from "react";

type AdListItem = {
  id: string;
  title: string;
  description: string | null;
  image: string | null;
};

type AdDetails = {
  id: string;
  title: string;
  description: string;
  image: string | null;
};

async function fetchJson<T>(input: RequestInfo, init?: RequestInit): Promise<T> {
  const res = await fetch(input, init);
  const text = await res.text();
  const data = text ? (JSON.parse(text) as T) : ({} as T);
  if (!res.ok) {
    const msg = (data as any)?.error ? String((data as any).error) : `HTTP ${res.status}`;
    const details = (data as any)?.details ? `\n${String((data as any).details)}` : "";
    throw new Error(`${msg}${details}`);
  }
  return data;
}

export default function Page() {
  const [ads, setAds] = useState<AdListItem[]>([]);
  const [adsLoading, setAdsLoading] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selected, setSelected] = useState<AdDetails | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);

  const [rewriteTitle, setRewriteTitle] = useState(true);
  const [rewriteDescription, setRewriteDescription] = useState(true);
  const [rewrittenTitle, setRewrittenTitle] = useState<string>("");
  const [rewrittenDescription, setRewrittenDescription] = useState<string>("");
  const [rewriteLoading, setRewriteLoading] = useState(false);

  const [error, setError] = useState<string>("");
  const [oauthStatus, setOauthStatus] = useState<string>("");
  const [zarinpalLoading, setZarinpalLoading] = useState(false);
  const [zarinpalResult, setZarinpalResult] = useState<string>("");
  const [zarinpalAmount, setZarinpalAmount] = useState<number>(1000);
  const [zarinpalDescription, setZarinpalDescription] = useState<string>("Ad Magician test payment");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const oauth = params.get("oauth");
    const reason = params.get("reason");
    if (oauth === "success") setOauthStatus("Logged in (test-only).");
    if (oauth === "error") setOauthStatus(`OAuth error: ${reason ?? "unknown"}`);
  }, []);

  const canRewrite = useMemo(() => !!selected && (rewriteTitle || rewriteDescription), [selected, rewriteTitle, rewriteDescription]);

  async function loadAds() {
    setError("");
    setAdsLoading(true);
    try {
      const data = await fetchJson<AdListItem[]>("/api/ads");
      setAds(data);
      if (!data.length) setOauthStatus("Logged in, but no ads returned.");
    } catch (e: any) {
      setError(e?.message ?? "Failed to fetch ads");
    } finally {
      setAdsLoading(false);
    }
  }

  async function selectAd(id: string) {
    setError("");
    setSelectedId(id);
    setSelected(null);
    setRewrittenTitle("");
    setRewrittenDescription("");
    setDetailsLoading(true);
    try {
      const data = await fetchJson<AdDetails>(`/api/ads/${encodeURIComponent(id)}`);
      setSelected(data);
    } catch (e: any) {
      setError(e?.message ?? "Failed to fetch ad details");
    } finally {
      setDetailsLoading(false);
    }
  }

  async function doRewrite() {
    if (!selected) return;
    setError("");
    setRewriteLoading(true);
    try {
      if (rewriteTitle) {
        const out = await fetchJson<{ rewritten: string }>("/api/rewrite", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: `Title: ${selected.title}` }),
        });
        setRewrittenTitle(out.rewritten);
      } else {
        setRewrittenTitle("");
      }

      if (rewriteDescription) {
        const out = await fetchJson<{ rewritten: string }>("/api/rewrite", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: selected.description }),
        });
        setRewrittenDescription(out.rewritten);
      } else {
        setRewrittenDescription("");
      }
    } catch (e: any) {
      setError(e?.message ?? "Rewrite failed");
    } finally {
      setRewriteLoading(false);
    }
  }

  async function testZarinpal() {
    setError("");
    setZarinpalResult("");
    setZarinpalLoading(true);
    try {
      const out = await fetchJson<any>("/api/zarinpal/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: zarinpalAmount, description: zarinpalDescription }),
      });
      setZarinpalResult(JSON.stringify(out, null, 2));
    } catch (e: any) {
      setError(e?.message ?? "Zarinpal test failed");
    } finally {
      setZarinpalLoading(false);
    }
  }

  async function startZarinpalPayment() {
    setError("");
    setZarinpalResult("");
    setZarinpalLoading(true);
    try {
      const out = await fetchJson<any>("/api/zarinpal/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: zarinpalAmount, description: zarinpalDescription }),
      });
      setZarinpalResult(JSON.stringify(out, null, 2));
      if (out?.startPayUrl) {
        window.location.href = String(out.startPayUrl);
      } else {
        throw new Error("Missing startPayUrl from Zarinpal request");
      }
    } catch (e: any) {
      setError(e?.message ?? "Zarinpal payment start failed");
    } finally {
      setZarinpalLoading(false);
    }
  }

  function applyRewrite() {
    if (!selected) return;
    // TEST-ONLY: console log instead of applying to Divar.
    // eslint-disable-next-line no-console
    console.log("[Ad Magician] Apply rewrite (TEST ONLY):", {
      id: selected.id,
      original: { title: selected.title, description: selected.description },
      rewritten: {
        title: rewrittenTitle || null,
        description: rewrittenDescription || null,
      },
    });
  }

  return (
    <div className="container">
      <div className="header">
        <div>
          <h1 className="title">Ad Magician</h1>
          <p className="subtitle">
            Test-only: Divar OAuth → fetch your ads → AI rewrite → preview → apply (console.log only)
          </p>
        </div>
        <div className="row">
          <button className="btn primary" onClick={() => (window.location.href = "/api/oauth/login")}>
            Login with Divar
          </button>
          <button className="btn" onClick={loadAds} disabled={adsLoading}>
            {adsLoading ? "Loading ads..." : "Fetch ads"}
          </button>
        </div>
      </div>

      {oauthStatus ? <div className="notice">{oauthStatus}</div> : null}
      {error ? <div className="error">{error}</div> : null}

      <div className="grid" style={{ marginTop: 12 }}>
        <div className="card">
          <div className="row" style={{ marginBottom: 10 }}>
            <div style={{ fontWeight: 800 }}>Your ads</div>
            <div className="spacer" />
            <div className="notice">{ads.length ? `${ads.length} items` : "—"}</div>
          </div>

          <div className="list">
            {ads.map((ad) => (
              <div
                key={ad.id}
                className={`item ${selectedId === ad.id ? "active" : ""}`}
                onClick={() => selectAd(ad.id)}
              >
                <img className="thumb" src={ad.image ?? ""} alt="" />
                <div style={{ minWidth: 0 }}>
                  <div className="itemTitle">{ad.title || "(untitled)"}</div>
                  <div className="itemMeta">{ad.id}</div>
                </div>
              </div>
            ))}
            {!ads.length ? (
              <div className="notice">
                Click <b>Login with Divar</b>, then <b>Fetch ads</b>.
              </div>
            ) : null}
          </div>
        </div>

        <div className="card">
          <div className="row" style={{ marginBottom: 10 }}>
            <div style={{ fontWeight: 800 }}>Selected ad</div>
            <div className="spacer" />
            {detailsLoading ? <div className="notice">Loading details...</div> : null}
          </div>

          {!selected ? (
            <div className="notice">Select an ad from the list to load full details.</div>
          ) : (
            <>
              <div className="row" style={{ marginBottom: 10 }}>
                <label className="row" style={{ gap: 8 }}>
                  <input type="checkbox" checked={rewriteTitle} onChange={(e) => setRewriteTitle(e.target.checked)} />
                  <span className="notice">Rewrite title</span>
                </label>
                <label className="row" style={{ gap: 8 }}>
                  <input
                    type="checkbox"
                    checked={rewriteDescription}
                    onChange={(e) => setRewriteDescription(e.target.checked)}
                  />
                  <span className="notice">Rewrite description</span>
                </label>
                <div className="spacer" />
                <button className="btn primary" onClick={doRewrite} disabled={!canRewrite || rewriteLoading}>
                  {rewriteLoading ? "Rewriting..." : "Rewrite"}
                </button>
              </div>

              <div className="split">
                <div>
                  <div className="label">Original</div>
                  <textarea className="field" readOnly value={`Title: ${selected.title}\n\n${selected.description}`} />
                </div>
                <div>
                  <div className="label">Rewritten</div>
                  <textarea
                    className="field"
                    readOnly
                    value={[
                      rewrittenTitle ? `Title: ${rewrittenTitle}` : "",
                      rewrittenDescription ? rewrittenDescription : "",
                    ]
                      .filter(Boolean)
                      .join("\n\n")}
                    placeholder="Click Rewrite to generate..."
                  />
                </div>
              </div>

              <div className="row" style={{ marginTop: 10 }}>
                <button
                  className="btn"
                  onClick={applyRewrite}
                  disabled={!rewrittenTitle && !rewrittenDescription}
                >
                  Apply rewrite (console.log)
                </button>
                <div className="spacer" />
                <div className="notice">
                  Note: HuggingFace unauthenticated calls may fail/rate-limit (best-effort).
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="row" style={{ marginBottom: 10 }}>
          <div style={{ fontWeight: 800 }}>Zarinpal test</div>
          <div className="spacer" />
          <input
            className="input"
            type="number"
            min={100}
            step={100}
            value={zarinpalAmount}
            onChange={(e) => setZarinpalAmount(Number(e.target.value))}
            placeholder="Amount (rials)"
          />
          <button className="btn" onClick={testZarinpal} disabled={zarinpalLoading}>
            {zarinpalLoading ? "Testing..." : "Test Zarinpal"}
          </button>
          <button className="btn primary" onClick={startZarinpalPayment} disabled={zarinpalLoading}>
            {zarinpalLoading ? "Starting..." : "Pay (redirect)"}
          </button>
        </div>
        <div className="row" style={{ marginBottom: 10 }}>
          <input
            className="input"
            style={{ width: 420 }}
            value={zarinpalDescription}
            onChange={(e) => setZarinpalDescription(e.target.value)}
            placeholder="Description"
          />
          <div className="notice">Amount is set in the request step; redirect uses only the Authority.</div>
        </div>
        {zarinpalResult ? <textarea className="field" readOnly value={zarinpalResult} /> : <div className="notice">Uses mock unless you set `ZARINPAL_MERCHANT_ID` and turn off `MOCK_ZARINPAL`.</div>}
      </div>
    </div>
  );
}


