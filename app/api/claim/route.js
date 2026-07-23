// POST /api/claim  { token, a, b, rail }
// The player submits their two primes. We re-check the win on the server, pay the
// requested rail once, and (on the first claim) stamp the win onto Bitcoin.
import { verifyAnswer, MODES } from "../../../lib/game";
import { signetPayout, realPayout } from "../../../lib/payout";
import { stampWin } from "../../../lib/timestamp";
import { isSpent, markSpent, setLastWin } from "../../../lib/state";

// Give the function room: a cold start + OpenTimestamps stamping shouldn't be
// cut short. The stamp itself is capped at 5s inside stampWin.
export const maxDuration = 20;

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, reason: "Bad request." }, { status: 400 });
  }

  const { token, a, b, rail = "signet" } = body;

  // 1. Is this a genuine, unexpired win?
  const check = verifyAnswer(token, a, b);
  if (!check.ok) {
    return Response.json({ ok: false, reason: check.reason }, { status: 400 });
  }
  const { payload } = check;

  // 2. Each challenge can only pay each rail once.
  const railKey = `${payload.nonce}:${rail}`;
  if (isSpent(railKey)) {
    return Response.json(
      { ok: false, reason: "You already claimed this one." },
      { status: 409 }
    );
  }
  markSpent(railKey);

  // 3. Pay the requested rail — amount depends on the tier that was cracked.
  const amountSats = MODES[payload.mode]?.sats || 1;
  let payout;
  try {
    payout = rail === "real" ? await realPayout(amountSats) : await signetPayout(amountSats);
  } catch {
    return Response.json({ ok: false, reason: "Payout hiccup — try again." }, { status: 500 });
  }

  // 4. Stamp the win onto Bitcoin — but only the first time this win is claimed.
  let timestamp = null;
  const tsKey = `${payload.nonce}:ts`;
  if (!isSpent(tsKey)) {
    markSpent(tsKey);
    timestamp = await stampWin({
      mode: payload.mode,
      n: payload.n,
      a: Number(a),
      b: Number(b),
      nonce: payload.nonce,
    });
    setLastWin({
      mode: payload.mode,
      n: payload.n,
      at: new Date().toISOString(),
      hashHex: timestamp?.hashHex || null,
      stamped: !!timestamp?.ok,
    });
  }

  return Response.json({ ok: true, payout, timestamp });
}
