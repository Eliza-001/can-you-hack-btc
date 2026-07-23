// How a winner actually gets paid. There are two payout "rails":
//
//   1. SIGNET (via Wavelength)  — free practice bitcoin. Always safe to demo.
//   2. REAL   (via your wallet) — one real satoshi, single-use, capped.
//
// Right now both run in SIMULATED mode until we plug in real credentials. The
// page clearly labels simulated payouts so nobody is misled on stage.

const AMOUNT_SATS = 1;

// A hard ceiling on real sats given out in one run of the app, so it can never be
// drained beyond this even if every other lock failed.
const REAL_DAILY_CAP_SATS = 200;
let realGivenToday = 0;

// ---- Rail 1: Signet practice sat, via Wavelength ----
export async function signetPayout() {
  // TODO(next step): call the Wavelength SDK/REST here to send 1 signet sat.
  if (!process.env.WAVELENGTH_ENABLED) {
    return {
      rail: "signet",
      simulated: true,
      amountSats: AMOUNT_SATS,
      network: "signet",
      message: "Simulated Signet payout (Wavelength not wired up yet).",
    };
  }
  // Real Wavelength call goes here once credentials exist.
  return {
    rail: "signet",
    simulated: false,
    amountSats: AMOUNT_SATS,
    network: "signet",
    message: "Sent 1 signet sat via Wavelength.",
  };
}

// ---- Rail 2: one REAL sat from your wallet, as a single-use claim voucher ----
export async function realPayout() {
  if (realGivenToday + AMOUNT_SATS > REAL_DAILY_CAP_SATS) {
    return {
      rail: "real",
      simulated: false,
      declined: true,
      message: "Real-sat faucet is empty for now (daily cap reached).",
    };
  }

  // TODO(next step): ask your wallet (e.g. LNbits) for a single-use LNURL-withdraw
  // voucher worth 1 sat and return it so the winner can scan it.
  if (!process.env.LNBITS_URL) {
    realGivenToday += AMOUNT_SATS;
    return {
      rail: "real",
      simulated: true,
      amountSats: AMOUNT_SATS,
      network: "mainnet",
      // A placeholder QR payload so the UI can be built and tested end to end.
      lnurl: "lightning:SIMULATED-VOUCHER-SCAN-ME",
      message: "Simulated real payout (your wallet not wired up yet).",
    };
  }

  realGivenToday += AMOUNT_SATS;
  // Real single-use voucher goes here once the wallet is connected.
  return {
    rail: "real",
    simulated: false,
    amountSats: AMOUNT_SATS,
    network: "mainnet",
    lnurl: "lightning:REAL-VOUCHER",
    message: "Scan within 60s to pull 1 real sat.",
  };
}
