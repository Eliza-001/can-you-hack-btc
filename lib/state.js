// Tiny in-memory memory of the game. Good enough for a live demo running on one
// machine. (If we later deploy across many servers, swap this for a database.)

// Which winning challenges have already been paid — stops the same win being
// claimed twice (replay protection).
const spentNonces = new Set();

// The most recent winner, for the "LAST CRACKED" ticker on the page.
let lastWin = null;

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
