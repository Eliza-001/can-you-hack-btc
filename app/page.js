"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import QRCode from "qrcode";

// Sealed-off Wavelength demo — loaded ONLY when a winner taps its button, so the
// 19MB wasm never touches a normal player. ssr:false keeps it purely client-side.
const WavelengthClaim = dynamic(() => import("./wavelength/WavelengthClaim"), {
  ssr: false,
  loading: () => <div className="wl-note">⚡ Loading Wavelength…</div>,
});

const MODES = [
  { key: "shrimp", label: "SHRIMP", blurb: "Mental math.", sats: 1 },
  { key: "whale", label: "WHALE", blurb: "Good luck.", sats: 2 },
  { key: "satoshi", label: "SATOSHI", blurb: "Thoughts and prayers.", sats: 3 },
];

// "1 sat" / "2 sats"
function sats(n) {
  return `${n} sat${n === 1 ? "" : "s"}`;
}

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
  const [cheat, setCheat] = useState(null); // { sats, bolt11, paymentHash, ticket, qr, paid, ... }
  const [showWave, setShowWave] = useState(false); // second, isolated Wavelength claim path

  const activeMode = MODES.find((m) => m.key === mode) || MODES[0];
  const blurb = activeMode.blurb;
  const reward = activeMode.sats;

  useEffect(() => {
    // No shared database, so the ticker only ever shows YOUR own win this session
    // (set in crackIt). We don't fetch a "global" last win — on serverless it'd be
    // a random server copy's memory and misleading to show as if it were yours.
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
    setCheat(null);
    setShowWave(false);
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
    setCheat(null);
    setShowWave(false);
    setStatus({ text: "Get a target to begin.", kind: "" });
  }

  // Fill the two inputs with the revealed primes.
  function revealAnswer(factors) {
    if (Array.isArray(factors) && factors.length === 2) {
      setA(String(factors[0]));
      setB(String(factors[1]));
    }
  }

  // Cheat: open an invoice for double the prize; when it's paid we get the primes.
  async function startCheat() {
    if (!challenge || cheat) return;
    setBusy(true);
    setCheat({ loading: true });
    try {
      const r = await fetch("/api/cheat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: challenge.token }),
      });
      const d = await r.json();
      if (!d.ok) {
        setCheat({ error: d.reason || "Couldn't open an invoice." });
        return;
      }
      // Practice mode has no wallet — it reveals immediately.
      if (d.factors) {
        revealAnswer(d.factors);
        setCheat({ sats: d.sats, paid: true, simulated: true });
        setStatus({ text: "Answer filled in. Hit CRACK IT.", kind: "" });
        return;
      }
      let qr = null;
      try {
        qr = await QRCode.toDataURL(`lightning:${d.bolt11}`, { margin: 1, width: 200 });
      } catch {}
      setCheat({ sats: d.sats, bolt11: d.bolt11, paymentHash: d.paymentHash, ticket: d.ticket, qr, paid: false });
    } catch {
      setCheat({ error: "Something broke — try again." });
    } finally {
      setBusy(false);
    }
  }

  // While a cheat invoice is open, quietly poll until it's paid.
  useEffect(() => {
    if (!cheat || cheat.paid || !cheat.paymentHash || !challenge) return;
    let stopped = false;
    const id = setInterval(async () => {
      try {
        const r = await fetch("/api/cheat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            token: challenge.token,
            action: "check",
            paymentHash: cheat.paymentHash,
            ticket: cheat.ticket,
          }),
        });
        const d = await r.json();
        if (!stopped && d.ok && d.paid) {
          revealAnswer(d.factors);
          setCheat((c) => (c ? { ...c, paid: true } : c));
          setStatus({ text: "Answer filled in. Hit CRACK IT.", kind: "" });
        }
      } catch {}
    }, 2500);
    return () => {
      stopped = true;
      clearInterval(id);
    };
  }, [cheat?.paymentHash, cheat?.paid, challenge]);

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
      // Show OUR win in the ticker immediately. On the live (serverless) site the
      // /api/last round-trip can land on a different, empty server copy and come
      // back "no one has cracked it" — so trust what we just cracked right here.
      setLast({
        n: challenge.n,
        mode,
        at: new Date().toISOString(),
        stamped: !!d.timestamp?.ok,
      });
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
        <div className="mode-blurb">
          {blurb} <span className="reward-tag">· wins {sats(reward)}</span>
        </div>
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

        <div className="row button-row" style={{ marginTop: 16 }}>
          <button className="ghost" onClick={() => getTarget()} disabled={busy}>
            {challenge ? "NEW TARGET" : "GET TARGET"}
          </button>
          <button className="action big" onClick={crackIt} disabled={busy || !challenge || !!win}>
            {busy ? "…" : "CRACK IT →"}
          </button>
          <button
            className="ghost orange"
            onClick={startCheat}
            disabled={busy || !challenge || !!win || !!cheat}
            title="Buy the answer for double the prize"
          >
            😈 CHEAT
          </button>
        </div>

        <div className={`status ${status.kind}`}>
          <span className="blink">▊</span> {status.text}
        </div>

        {/* cheat: pay double the prize, get the primes */}
        {cheat && !win && (
          <div className="cheat-box">
            {cheat.error ? (
              <div className="status err">{cheat.error}</div>
            ) : cheat.loading ? (
              <div className="status">Opening an invoice…</div>
            ) : cheat.paid ? (
              <div className="cheat-done">
                😈 Bought. Both primes are filled in above — hit <b>CRACK IT</b>.
                {cheat.simulated && <div className="mono-sm" style={{ marginTop: 6 }}>(practice mode — no real payment)</div>}
              </div>
            ) : (
              <>
                <div className="cheat-title">😈 Buy the answer</div>
                <p className="cheat-sub">
                  Pay <b>{sats(cheat.sats)}</b> — double the prize — and we'll hand you both primes.
                </p>
                {cheat.qr && (
                  <div className="qr">
                    <img src={cheat.qr} alt="Scan to pay" />
                  </div>
                )}
                <div className="reward-cap">Scan with any Lightning wallet · waiting for payment…</div>
              </>
            )}
          </div>
        )}
      </div>

      {/* win */}
      {win && (
        <div className="panel win">
          <div className="win-title">◈ ACCESS GRANTED</div>
          <p className="win-sub">
            You found both primes. {challenge && <b>{fmt(challenge.n)}</b>} is cracked.
          </p>

          {/* your sat — one reveal, no clutter */}
          <div className="reward">
            {!realClaim ? (
              <button className="action" onClick={claimReal} disabled={busy}>
                {busy ? "…" : "⚡ Claim your sat →"}
              </button>
            ) : realClaim.error ? (
              <div className="status err">{realClaim.error}</div>
            ) : (
              <>
                {realClaim.qr && (
                  <div className="qr">
                    <img src={realClaim.qr} alt="Scan to claim your sat" />
                  </div>
                )}
                <div className="reward-cap">
                  {realClaim.payout?.simulated
                    ? "Practice sats — no real money moved."
                    : `Scan within 60s with any Lightning wallet to pull ${sats(realClaim.payout?.amountSats || reward)} real.`}
                </div>
              </>
            )}
          </div>

          {/* one quiet nod to the on-chain stamp */}
          {win.timestamp?.ok && (
            <div className="ots-line">⛓ Stamped onto the Bitcoin blockchain via OpenTimestamps</div>
          )}

          {/* second, fully isolated payout path: Lightning Labs' Wavelength.
              A self-custodial wallet booted right in the browser — no node. */}
          <div className="wl-wrap">
            {!showWave ? (
              <button className="ghost" onClick={() => setShowWave(true)}>
                ⚡ Or claim via Wavelength (signet) →
              </button>
            ) : (
              <WavelengthClaim amountSat={reward} />
            )}
          </div>
        </div>
      )}

      {/* ticker */}
      <div className="ticker">
        {last ? (
          <>
            YOU CRACKED <b>{fmt(last.n)}</b> ({last.mode}) at{" "}
            {new Date(last.at).toLocaleTimeString()} ·{" "}
            {last.stamped ? <span className="chain">⛓ etched into Bitcoin</span> : "fingerprint recorded"}
          </>
        ) : (
          <>Crack a number and it’ll show up here.</>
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
