// How a winner actually gets paid. There are two payout "rails":
//
//   1. SIGNET (practice)        — free pretend bitcoin. Always safe to demo.
//   2. REAL   (via your wallet) — one real satoshi, single-use, capped.
//
// The REAL rail pays out of an LNbits wallet (a Lightning wallet that lives in a
// browser and, unlike Wallet of Satoshi, lets a website send sats through an API).
// You top that LNbits wallet up once from Wallet of Satoshi; the app mints a
// single-use "withdraw voucher" for each win, which the winner scans to pull 1 sat.

import { isRealEnabled } from "./state";

// A hard ceiling on real sats given out in one run of the app, so it can never be
// drained beyond this even if every other lock failed.
const REAL_DAILY_CAP_SATS = Number(process.env.REAL_DAILY_CAP_SATS || 200);
let realGivenToday = 0;

// ---- Rail 1: practice sat (signet) ----
export async function signetPayout(amountSats = 1) {
  // Kept intentionally simulated: nobody loses real money on the practice rail.
  return {
    rail: "signet",
    simulated: true,
    amountSats,
    network: "signet",
    message: "Practice sats credited (no real money — this rail is for the demo).",
  };
}

// ---- Rail 2: REAL sats from your LNbits wallet, as a single-use voucher ----
export async function realPayout(amountSats = 1) {
  // Master switch. If real payouts are off, or the wallet isn't configured, we
  // hand back a clearly-labelled pretend voucher so the UI still works on stage.
  const walletReady = process.env.LNBITS_URL && process.env.LNBITS_ADMIN_KEY;
  if (!isRealEnabled() || !walletReady) {
    // No real money moved here, so this must NOT count against the safety cap.
    return {
      rail: "real",
      simulated: true,
      amountSats,
      network: "mainnet",
      // A placeholder QR payload so the UI can be built and tested end to end.
      lnurl: "lightning:SIMULATED-VOUCHER-SCAN-ME",
      message: isRealEnabled()
        ? "Simulated payout (LNbits wallet not configured yet)."
        : "Practice mode — flip the switch to hand out real sats.",
    };
  }

  // Safety cap: never give away more than the ceiling in one run of the app.
  if (realGivenToday + amountSats > REAL_DAILY_CAP_SATS) {
    return {
      rail: "real",
      simulated: false,
      declined: true,
      message: "Real-sat faucet is empty for now (safety cap reached).",
    };
  }

  // Ask LNbits for a single-use LNURL-withdraw voucher worth exactly amountSats.
  let lnurl;
  try {
    lnurl = await createWithdrawVoucher(amountSats);
  } catch (err) {
    return {
      rail: "real",
      simulated: false,
      declined: true,
      message: "Couldn't reach the wallet — try again in a second.",
    };
  }

  // Only count it against the cap once the voucher actually exists.
  realGivenToday += amountSats;
  return {
    rail: "real",
    simulated: false,
    amountSats,
    network: "mainnet",
    lnurl: `lightning:${lnurl}`,
    message: `Scan within 60s with any Lightning wallet to pull ${amountSats} real sat${amountSats === 1 ? "" : "s"}.`,
  };
}

// Talk to the LNbits "withdraw" extension to mint a one-time voucher.
// Docs: https://github.com/lnbits/withdraw  (POST /withdraw/api/v1/links)
async function createWithdrawVoucher(amountSats = 1) {
  const base = process.env.LNBITS_URL.replace(/\/+$/, ""); // trim trailing slash
  const res = await fetch(`${base}/withdraw/api/v1/links`, {
    method: "POST",
    headers: {
      "X-Api-Key": process.env.LNBITS_ADMIN_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      title: `Can You Hack BTC — ${amountSats} sat${amountSats === 1 ? "" : "s"}`,
      min_withdrawable: amountSats,
      max_withdrawable: amountSats,
      uses: 1, // single-use
      wait_time: 1, // seconds a wallet must wait before pulling (LNbits requires >=1)
      is_unique: true,
    }),
    // Don't let a slow calendar/wallet hang the request forever.
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`LNbits ${res.status}: ${detail.slice(0, 200)}`);
  }
  const data = await res.json();
  if (!data?.lnurl) throw new Error("LNbits returned no lnurl");
  return data.lnurl; // bech32 "LNURL1..." string
}
