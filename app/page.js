"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

const MODES = [
  { key: "shrimp", label: "SHRIMP", blurb: "Mental math." },
  { key: "whale", label: "WHALE", blurb: "Good luck." },
  { key: "satoshi", label: "SATOSHI", blurb: "Thoughts and prayers." },
];

// Format a number-string with commas, even when it's too big for plain JS numbers.
function fmt(nStr) {
  try {
    return BigInt(nStr).toLocaleString();
  } catch {
    return nStr;
  }
}

export default function Home() {
  const [mode, setMode] = useState("shrimp");
  const [challenge, setChallenge] = useState(null); // { n, token }
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [status, setStatus] = useState({ text: "Pick a difficulty and get a target.", kind: "" });
  const [busy, setBusy] = useState(false);
  const [win, setWin] = useState(null); // { payout, timestamp }
  const [realClaim, setRealClaim] = useState(null); // { payout, qr }
  const [last, setLast] = useState(null);
  const [modeInfo, setModeInfo] = useState(null); // { realEnabled, walletConfigured }
  const [adminSecret, setAdminSecret] = useState(null); // set if ?admin=... is in the URL

  const blurb = MODES.find((m) => m.key === mode)?.blurb || "";

  useEffect(() => {
    fetch("/api/last")
      .then((r) => r.json())
      .then((d) => setLast(d.last))
      .catch(() => {});
    // Am I the operator? (?admin=SECRET in the address bar unlocks the switch.)
    const s = new URLSearchParams(window.location.search).get("admin");
    if (s) setAdminSecret(s);
    refreshMode();
  }, []);

  function refreshMode() {
    fetch("/api/admin")
      .then((r) => r.json())
      .then(setModeInfo)
      .catch(() => {});
  }

  async function toggleReal(next) {
    try {
      const r = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ secret: adminSecret, enabled: next }),
      });
      const d = await r.json();
      if (d.ok) setModeInfo((m) => ({ ...m, realEnabled: d.realEnabled }));
      else alert(d.reason || "Couldn't flip the switch.");
    } catch {
      alert("Couldn't reach the server.");
    }
  }

  async function getTarget(nextMode = mode) {
    setBusy(true);
    setWin(null);
    setRealClaim(null);
    setA("");
    setB("");
    setStatus({ text: "Fetching target…", kind: "" });
    try {
      const r = await fetch(`/api/challenge?mode=${nextMode}`);
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Failed");
      setChallenge(d);
      setStatus({ text: "Target locked. Find its two prime factors.", kind: "" });
    } catch {
      setStatus({ text: "Could not get a target — try again.", kind: "err" });
    } finally {
      setBusy(false);
    }
  }

  function pickMode(k) {
    setMode(k);
    setChallenge(null);
    setWin(null);
    setRealClaim(null);
    setStatus({ text: "Get a target to begin.", kind: "" });
  }

  async function crackIt() {
    if (!challenge) {
      setStatus({ text: "Get a target first.", kind: "err" });
      return;
    }
    setBusy(true);
    setStatus({ text: "Verifying on the server…", kind: "" });
    try {
      const r = await fetch("/api/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: challenge.token, a, b, rail: "signet" }),
      });
      const d = await r.json();
      if (!d.ok) {
        setStatus({ text: d.reason || "Nope.", kind: "err" });
        return;
      }
      setWin(d);
      setStatus({ text: "ACCESS GRANTED.", kind: "ok" });
      fetch("/api/last").then((x) => x.json()).then((x) => setLast(x.last)).catch(() => {});
    } catch {
      setStatus({ text: "Something broke — try again.", kind: "err" });
    } finally {
      setBusy(false);
    }
  }

  async function claimReal() {
    if (!challenge) return;
    setBusy(true);
    try {
      const r = await fetch("/api/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: challenge.token, a, b, rail: "real" }),
      });
      const d = await r.json();
      if (!d.ok) {
        setRealClaim({ error: d.reason || "Couldn't issue a voucher." });
        return;
      }
      let qr = null;
      if (d.payout?.lnurl) {
        try {
          qr = await QRCode.toDataURL(d.payout.lnurl, { margin: 1, width: 168 });
        } catch {}
      }
      setRealClaim({ payout: d.payout, qr });
    } catch {
      setRealClaim({ error: "Something broke — try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="wrap">
      <h1 className="title">
        CAN YOU HACK <span className="btc">BTC</span><span className="star">*</span>
        <span className="q">?</span>
      </h1>
      <p className="tagline">
        Every number below is two secret primes multiplied together. Find them and{" "}
        <b>win a satoshi</b>. This is how bitcoin keeps your money safe — sort of.
      </p>

      {/* live mode badge: is the app handing out real money right now? */}
      {modeInfo && (
        <div className={`mode-badge ${modeInfo.realEnabled ? "live" : "practice"}`}>
          {modeInfo.realEnabled ? "⚡ LIVE — winners pull REAL sats" : "◈ PRACTICE MODE — no real money"}
        </div>
      )}

      {/* difficulty */}
      <div className="panel">
        <div className="modes">
          {MODES.map((m) => (
            <button
              key={m.key}
              className={`mode-btn ${mode === m.key ? "active" : ""}`}
              onClick={() => pickMode(m.key)}
            >
              {m.label}
            </button>
          ))}
        </div>
        <div className="mode-blurb">{blurb}</div>
      </div>

      {/* target + answer, as an equation to fill in: prime × prime = target */}
      <div className="panel">
        <div className="target-label">Fill in the blanks</div>
        <div className="equation">
          <input
            className="factor"
            inputMode="numeric"
            placeholder="prime"
            value={a}
            onChange={(e) => setA(e.target.value.replace(/[^0-9]/g, ""))}
            disabled={!challenge || !!win}
          />
          <span className="op">×</span>
          <input
            className="factor"
            inputMode="numeric"
            placeholder="prime"
            value={b}
            onChange={(e) => setB(e.target.value.replace(/[^0-9]/g, ""))}
            disabled={!challenge || !!win}
          />
          <span className="op">=</span>
          <span className={`target-inline ${challenge ? "" : "empty"}`}>
            {challenge ? fmt(challenge.n) : "?"}
          </span>
        </div>

        <div className="row" style={{ marginTop: 16 }}>
          {!win && (
            <button className="action" onClick={crackIt} disabled={busy || !challenge}>
              {busy ? "…" : "CRACK IT →"}
            </button>
          )}
          <button className="ghost" onClick={() => getTarget()} disabled={busy}>
            {challenge ? "NEW TARGET" : "GET TARGET"}
          </button>
        </div>

        <div className={`status ${status.kind}`}>
          <span className="blink">▊</span> {status.text}
        </div>
      </div>

      {/* win */}
      {win && (
        <div className="panel win">
          <div className="win-title">◈ ACCESS GRANTED</div>

          {/* signet payout */}
          <div style={{ marginTop: 8 }}>
            <span className={`pill ${win.payout?.simulated ? "sim" : "live"}`}>
              {win.payout?.simulated ? "SIMULATED" : "LIVE"}
            </span>
            <span className="pill">SIGNET · WAVELENGTH</span>
            <div style={{ marginTop: 6 }}>+{win.payout?.amountSats || 1} practice sat — {win.payout?.message}</div>
          </div>

          {/* opentimestamps */}
          <div style={{ marginTop: 16 }}>
            <span className={`pill ${win.timestamp?.ok ? "live" : "sim"}`}>OPENTIMESTAMPS</span>
            <div style={{ marginTop: 6 }}>
              ⛓ This win is being etched into the Bitcoin blockchain. {win.timestamp?.info}
            </div>
            {win.timestamp?.hashHex && (
              <div className="mono-sm" style={{ marginTop: 6 }}>
                fingerprint: {win.timestamp.hashHex.slice(0, 32)}…
              </div>
            )}
          </div>

          {/* real sat */}
          <div style={{ marginTop: 18 }}>
            {!realClaim ? (
              <button className="ghost orange" onClick={claimReal} disabled={busy}>
                ⚡ ALSO PULL 1 REAL SAT →
              </button>
            ) : realClaim.error ? (
              <div className="status err">{realClaim.error}</div>
            ) : (
              <div>
                <span className={`pill ${realClaim.payout?.simulated ? "sim" : "live"}`}>
                  {realClaim.payout?.simulated ? "SIMULATED" : "LIVE"}
                </span>
                <span className="pill">MAINNET · YOUR WALLET</span>
                <div style={{ marginTop: 6 }}>{realClaim.payout?.message}</div>
                {realClaim.qr && (
                  <div className="qr">
                    <img src={realClaim.qr} alt="Scan to claim 1 sat" />
                  </div>
                )}
                <div className="mono-sm" style={{ marginTop: 8 }}>{realClaim.payout?.lnurl}</div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ticker */}
      <div className="ticker">
        {last ? (
          <>
            LAST CRACKED: <b>{fmt(last.n)}</b> ({last.mode}) ·{" "}
            {new Date(last.at).toLocaleTimeString()} ·{" "}
            {last.stamped ? <span className="chain">⛓ etched into Bitcoin</span> : "fingerprint recorded"}
          </>
        ) : (
          <>No one has cracked a number yet. Be the first.</>
        )}
      </div>

      {/* explainer */}
      <div className="explainer">
        <b>The point:</b> multiplying is easy; un-multiplying is brutally hard. Our nastiest
        number is 16 digits and a laptop still cracks it in seconds — but the keys guarding
        real bitcoin are so enormous that every computer on Earth couldn't crack one before
        the universe ends. That one-way gap is what keeps your coins yours.
        <p className="confession">
          <span className="star">*</span> Small confession: factoring primes like this is RSA —
          the encryption behind most of the web — not bitcoin itself. Bitcoin uses elliptic-curve
          crypto, a different lock with the same one-way trick: easy forward, hopeless in reverse.
          We went with primes because a simple version of ECC seemed annoying to do.
        </p>
        <div className="prizes footer-badge">
          <span className="pill">bitcoin++ TORONTO</span>
        </div>
      </div>

      {/* operator-only switch — visible only if you opened the page with ?admin=SECRET */}
      {adminSecret && modeInfo && (
        <div className="admin-bar">
          <span>OPERATOR</span>
          <button
            className={`ghost ${modeInfo.realEnabled ? "orange" : ""}`}
            onClick={() => toggleReal(!modeInfo.realEnabled)}
          >
            {modeInfo.realEnabled ? "Switch to PRACTICE" : "Go LIVE (real sats) →"}
          </button>
          {modeInfo.realEnabled && !modeInfo.walletConfigured && (
            <span className="admin-warn">⚠ no wallet keys — will still simulate</span>
          )}
        </div>
      )}
    </div>
  );
}
