// POST /api/cheat
//   { token }                                   -> open an invoice for DOUBLE the
//                                                  prize; returns bolt11 + a ticket.
//   { token, action:"check", paymentHash, ticket } -> if that invoice is paid,
//                                                  reveal the two primes.
import { readToken, MODES, decryptAnswer } from "../../../lib/game";
import { createInvoice, isPaid, cheatTicket } from "../../../lib/cheat";

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, reason: "Bad request." }, { status: 400 });
  }

  const { token, action = "invoice", paymentHash, ticket } = body;

  // Genuine, unexpired challenge?
  const t = readToken(token);
  if (!t.ok) {
    return Response.json(
      { ok: false, reason: t.expired ? "Challenge expired — get a new target." : "Bad challenge." },
      { status: 400 }
    );
  }
  const { payload } = t;
  if (!payload.f) {
    return Response.json({ ok: false, reason: "Old challenge — get a new target." }, { status: 400 });
  }
  const cheatSats = 2 * (MODES[payload.mode]?.sats || 1); // double the prize

  // ---- Step 2: has the invoice been paid? If so, hand over the answer. ----
  if (action === "check") {
    const expect = cheatTicket(`${payload.nonce}:${paymentHash}:${cheatSats}`);
    if (!ticket || ticket !== expect) {
      return Response.json({ ok: false, reason: "Bad cheat ticket." }, { status: 400 });
    }
    let paid = false;
    try {
      paid = await isPaid(paymentHash);
    } catch {
      return Response.json({ ok: false, reason: "Couldn't reach the wallet." }, { status: 502 });
    }
    if (!paid) return Response.json({ ok: true, paid: false });
    return Response.json({ ok: true, paid: true, factors: decryptAnswer(payload.f) });
  }

  // ---- Step 1: open the invoice. ----
  let inv;
  try {
    inv = await createInvoice(cheatSats, `cheat:${payload.nonce}`);
  } catch {
    return Response.json({ ok: false, reason: "Couldn't reach the wallet — try again." }, { status: 502 });
  }
  if (!inv) {
    // Wallet not configured (practice mode) — just reveal, clearly labelled.
    return Response.json({ ok: true, simulated: true, sats: cheatSats, factors: decryptAnswer(payload.f) });
  }
  const issued = cheatTicket(`${payload.nonce}:${inv.paymentHash}:${cheatSats}`);
  return Response.json({
    ok: true,
    sats: cheatSats,
    bolt11: inv.bolt11,
    paymentHash: inv.paymentHash,
    ticket: issued,
  });
}
