// The "cheat" rail: a player pays an invoice INTO our wallet (double the prize)
// and, once it clears, we reveal the two primes. This is the mirror image of the
// payout rail — money flows toward us here.
//
// Everything is stateless: we never store the invoice. Instead we hand the browser
// a signed "ticket" tying (challenge nonce + payment hash + amount) together, so
// when it comes back asking "is it paid yet?" we can trust the payment hash really
// belongs to a cheat invoice we issued — no database needed (works across the many
// short-lived server copies Vercel runs).

import crypto from "crypto";

const SECRET = process.env.HACK_SECRET || "dev-secret-change-me-before-you-deploy";

// Sign a cheat ticket so it can't be forged by a player.
export function cheatTicket(data) {
  return crypto.createHmac("sha256", `${SECRET}:cheat`).update(data).digest("base64url");
}

function walletBase() {
  const base = process.env.LNBITS_URL?.replace(/\/+$/, "");
  if (!base || !process.env.LNBITS_ADMIN_KEY) return null; // not configured
  return base;
}

// Create an invoice the cheater pays. Returns { paymentHash, bolt11 } or null if
// the wallet isn't configured (practice mode).
export async function createInvoice(amountSats, memo) {
  const base = walletBase();
  if (!base) return null;
  const res = await fetch(`${base}/api/v1/payments`, {
    method: "POST",
    headers: {
      "X-Api-Key": process.env.LNBITS_ADMIN_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ out: false, amount: amountSats, memo }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`LNbits ${res.status}: ${detail.slice(0, 200)}`);
  }
  const d = await res.json();
  // Field names vary across LNbits versions — accept both.
  const paymentHash = d.payment_hash || d.checking_id;
  const bolt11 = d.bolt11 || d.payment_request;
  if (!paymentHash || !bolt11) throw new Error("LNbits returned no invoice");
  return { paymentHash, bolt11 };
}

// Has that invoice been paid yet?
export async function isPaid(paymentHash) {
  const base = walletBase();
  if (!base) return false;
  const res = await fetch(`${base}/api/v1/payments/${paymentHash}`, {
    headers: { "X-Api-Key": process.env.LNBITS_ADMIN_KEY },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return false;
  const d = await res.json();
  return d.paid === true || d.status === "success";
}
