// The brains of the game. All of this runs on the SERVER so a player can never
// cheat by editing what's in their browser.
//
// The game: we show a big number N that is secretly two prime numbers multiplied
// together (this is baby-RSA). You "hack" it by finding those two primes.
//
// Note: the hardest level makes a 16-digit number, which is bigger than plain
// JavaScript can count to exactly. So we use "BigInt" (exact big-number math)
// everywhere the target number is involved — no rounding, ever.

import crypto from "crypto";

// A secret string only the server knows. It's used to "sign" each challenge so a
// player can't invent their own easy number and claim a prize for it.
const SECRET = process.env.HACK_SECRET || "dev-secret-change-me-before-you-deploy";

// The three difficulty levels, named with love for the crowd.
//   - "product" levels: any two different primes whose product is under `cap`.
//   - "range" levels: two different primes drawn from [min, max].
export const MODES = {
  shrimp: {
    label: "SHRIMP",
    kind: "product",
    cap: 100,
    minPrime: 2, // anything goes — one-digit primes allowed
    blurb: "Mental math.",
    sats: 1, // reward for cracking this tier
  },
  whale: {
    label: "WHALE",
    kind: "product",
    cap: 1000,
    minPrime: 10, // rule: no one-digit primes (both factors are 2+ digits)
    blurb: "Good luck.",
    sats: 2,
  },
  satoshi: {
    label: "SATOSHI",
    kind: "range",
    min: 31_700_000, // rule: no one- or two-digit primes (these are 8-digit)
    max: 94_900_000, // two ~8-digit primes -> a 16-digit number.
    blurb: "Thoughts and prayers.",
    sats: 3,
  },
};

// Is this number prime? (Only divisible by 1 and itself.)
// Only ever called on values up to ~10^8, where trial division is instant.
export function isPrime(n) {
  if (!Number.isInteger(n) || n < 2) return false;
  if (n < 4) return true; // 2 and 3
  if (n % 2 === 0 || n % 3 === 0) return false;
  for (let i = 5; i * i <= n; i += 6) {
    if (n % i === 0 || n % (i + 2) === 0) return false;
  }
  return true;
}

// All primes up to a small limit (used for the two easy levels).
function primesUpTo(limit) {
  const sieve = new Array(limit + 1).fill(true);
  sieve[0] = sieve[1] = false;
  for (let i = 2; i * i <= limit; i++) {
    if (sieve[i]) for (let j = i * i; j <= limit; j += i) sieve[j] = false;
  }
  const out = [];
  for (let i = 2; i <= limit; i++) if (sieve[i]) out.push(i);
  return out;
}

// Pick a random prime between min and max (inclusive).
function randomPrime(min, max) {
  for (let tries = 0; tries < 100000; tries++) {
    const candidate = crypto.randomInt(min, max + 1);
    if (isPrime(candidate)) return candidate;
  }
  throw new Error("Could not find a prime — check the range.");
}

// Choose two DIFFERENT primes for a mode. Returns them as regular numbers.
function pickTwoPrimes(mode) {
  if (mode.kind === "product") {
    // Any two distinct primes whose product is <= cap, each at least minPrime.
    const minP = mode.minPrime || 2;
    const primes = primesUpTo(mode.cap).filter((p) => p >= minP);
    for (let tries = 0; tries < 100000; tries++) {
      const p = primes[crypto.randomInt(0, primes.length)];
      const options = primes.filter((q) => q !== p && p * q <= mode.cap);
      if (options.length === 0) continue;
      const q = options[crypto.randomInt(0, options.length)];
      return [p, q];
    }
    throw new Error("Could not build a challenge.");
  }
  // range mode
  let p = randomPrime(mode.min, mode.max);
  let q = randomPrime(mode.min, mode.max);
  while (q === p) q = randomPrime(mode.min, mode.max);
  return [p, q];
}

// ---- Signing challenges so they can't be faked ----

function b64url(obj) {
  return Buffer.from(JSON.stringify(obj)).toString("base64url");
}
function sign(payloadB64) {
  return crypto.createHmac("sha256", SECRET).update(payloadB64).digest("base64url");
}

// ---- Encrypt the answer INSIDE the token ----
// The token is readable (base64), so we must not store the primes in the clear or
// a player could just decode them for free. Instead we AES-encrypt "p,q" with a
// key only the server knows. The "cheat" feature decrypts it AFTER payment.
function answerKey() {
  return crypto.createHash("sha256").update(`${SECRET}:answer`).digest();
}
function encryptAnswer(p, q) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", answerKey(), iv);
  const enc = Buffer.concat([cipher.update(`${p},${q}`, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString("base64url");
}
export function decryptAnswer(f) {
  const raw = Buffer.from(String(f), "base64url");
  const iv = raw.subarray(0, 12);
  const tag = raw.subarray(12, 28);
  const enc = raw.subarray(28);
  const decipher = crypto.createDecipheriv("aes-256-gcm", answerKey(), iv);
  decipher.setAuthTag(tag);
  const dec = Buffer.concat([decipher.update(enc), decipher.final()]).toString("utf8");
  return dec.split(","); // [p, q] as strings
}

// Verify a token's signature + freshness and hand back its payload. Used by the
// cheat endpoint, which needs the payload but not the answer-checking of verifyAnswer.
export function readToken(token) {
  if (typeof token !== "string" || !token.includes(".")) return { ok: false };
  const [payloadB64, sig] = token.split(".");
  const expected = sign(payloadB64);
  const sigBuf = Buffer.from(sig || "", "utf8");
  const expBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return { ok: false };
  }
  let payload;
  try {
    payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString());
  } catch {
    return { ok: false };
  }
  if (Date.now() > payload.exp) return { ok: false, expired: true };
  return { ok: true, payload };
}

// Build a fresh challenge for the chosen difficulty.
// Returns the number to show the player (as a STRING, since it can be huge) plus
// a signed token that proves WE made it.
export function createChallenge(modeKey) {
  const mode = MODES[modeKey];
  if (!mode) throw new Error("Unknown mode");

  const [p, q] = pickTwoPrimes(mode);
  const n = BigInt(p) * BigInt(q);

  const payload = {
    n: n.toString(), // store as string; BigInt can't go into JSON directly
    mode: modeKey,
    nonce: crypto.randomUUID(), // unique id so each challenge can only be won once
    exp: Date.now() + 30 * 60 * 1000, // expires in 30 minutes
    f: encryptAnswer(p, q), // the answer, encrypted — revealed only by the paid cheat
  };
  const payloadB64 = b64url(payload);
  const token = `${payloadB64}.${sign(payloadB64)}`;

  return { n: n.toString(), mode: modeKey, token };
}

// Turn user input into a BigInt, but only if it's a clean string of digits.
function toBigIntStrict(v) {
  const s = String(v).trim();
  if (!/^\d+$/.test(s)) return null;
  try {
    return BigInt(s);
  } catch {
    return null;
  }
}

// Check a player's answer. Returns { ok, reason, payload }.
// Stateless proof-checking: confirm the token is really ours, then confirm their
// two numbers are both prime and multiply to N.
export function verifyAnswer(token, a, b) {
  if (typeof token !== "string" || !token.includes(".")) {
    return { ok: false, reason: "Missing challenge — get a target first." };
  }
  const [payloadB64, sig] = token.split(".");

  // 1. Did WE really issue this challenge? (signature check)
  const expected = sign(payloadB64);
  const sigBuf = Buffer.from(sig || "", "utf8");
  const expBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return { ok: false, reason: "That challenge wasn't issued by us." };
  }

  let payload;
  try {
    payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString());
  } catch {
    return { ok: false, reason: "Corrupted challenge." };
  }

  // 2. Still fresh?
  if (Date.now() > payload.exp) {
    return { ok: false, reason: "Challenge expired — get a new target." };
  }

  // 3. Are their two numbers the real prime factors of N?
  const x = toBigIntStrict(a);
  const y = toBigIntStrict(b);
  if (x === null || y === null || x < 2n || y < 2n) {
    return { ok: false, reason: "Enter two whole numbers, each bigger than 1." };
  }
  const n = BigInt(payload.n);
  if (x * y !== n) {
    return {
      ok: false,
      reason: `Those don't multiply to the target — they make ${(x * y).toLocaleString()}.`,
    };
  }
  // Because N is a product of two primes, any factor pair (both > 1) MUST be
  // those two primes — and they're small enough to check as regular numbers.
  if (!isPrime(Number(x)) || !isPrime(Number(y))) {
    return { ok: false, reason: "They multiply to N, but they aren't both prime." };
  }

  return { ok: true, payload };
}
