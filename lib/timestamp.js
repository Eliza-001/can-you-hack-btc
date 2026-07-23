// The gloriously unnecessary bit. Every time someone cracks a number, we take a
// fingerprint of that win and "stamp" it onto the actual Bitcoin blockchain using
// OpenTimestamps. Completely pointless. Completely real.

import crypto from "crypto";
import OpenTimestamps from "opentimestamps";

// Turn a win into a stamped proof.
// Returns { ok, hashHex, otsBase64, info }.
export async function stampWin({ mode, n, a, b, nonce }) {
  // 1. Make a fingerprint (SHA-256 hash) of exactly what happened.
  const record = `hack-btc|${mode}|${n}=${a}x${b}|${nonce}`;
  const hash = crypto.createHash("sha256").update(record).digest();

  try {
    // 2. Ask OpenTimestamps to stamp that fingerprint.
    const detached = OpenTimestamps.DetachedTimestampFile.fromHash(
      new OpenTimestamps.Ops.OpSHA256(),
      hash
    );
    // Talk to public calendar servers — but never wait more than 5s. Without this
    // cap a slow calendar can hang the whole win request until the server kills it,
    // which the browser shows as "Something broke". The stamp is a flourish; the
    // win must not depend on it.
    await Promise.race([
      OpenTimestamps.stamp(detached),
      new Promise((_, reject) => setTimeout(() => reject(new Error("ots-timeout")), 5000)),
    ]);
    const otsBytes = detached.serializeToBytes();

    return {
      ok: true,
      hashHex: hash.toString("hex"),
      otsBase64: Buffer.from(otsBytes).toString("base64"),
      info: "Stamped. Pending confirmation in a future Bitcoin block (a few hours).",
    };
  } catch (err) {
    // If the calendar servers are slow/unreachable, we still show the fingerprint.
    return {
      ok: false,
      hashHex: hash.toString("hex"),
      otsBase64: null,
      info: "Fingerprint made, but the timestamp calendar didn't answer in time.",
    };
  }
}
