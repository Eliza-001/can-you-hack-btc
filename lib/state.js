// Tiny in-memory memory of the game. Good enough for a live demo running on one
// machine. (If we later deploy across many servers, swap this for a database.)

// Which winning challenges have already been paid — stops the same win being
// claimed twice (replay protection).
const spentNonces = new Set();

// The most recent winner, for the "LAST CRACKED" ticker on the page.
let lastWin = null;

// ---- Practice vs. REAL money toggle ----
// When this is OFF, the "real sat" button just pretends (no money moves). When
// it's ON, winners get a genuine mainnet voucher out of the LNbits wallet.
//
// It starts from an env var so a fresh server boots in the mode you chose:
//   REAL_PAYOUTS=on   -> boots LIVE
//   (anything else)   -> boots in safe PRACTICE mode
// During a live demo you can flip it without redeploying via /api/admin.
let realEnabled = process.env.REAL_PAYOUTS === "on";

export function isSpent(nonce) {
  return spentNonces.has(nonce);
}

export function markSpent(nonce) {
  spentNonces.add(nonce);
}

export function setLastWin(win) {
  lastWin = win;
}

export function getLastWin() {
  return lastWin;
}

export function isRealEnabled() {
  return realEnabled;
}

export function setRealEnabled(on) {
  realEnabled = !!on;
  return realEnabled;
}
