# Can You Hack BTC?

A playable, tongue-in-cheek lesson in why Bitcoin is unbreakable — built for the bitcoin++ Toronto (Consensus Edition) hackathon.

Every target number is two secret primes multiplied together (baby-RSA). Find the two primes to "hack" it and win a satoshi. Three tiers: **SHRIMP** (product < 100), **WHALE** (product < 1,000), and **SATOSHI** (a 16-digit monster).

**Two ways to get paid:** a practice sat (simulated — safe for any demo), or a real single-use Lightning voucher out of an [LNbits](https://lnbits.com) wallet you top up once. Winners can also claim through [Wavelength](https://wavelength.lightning.engineering) — Lightning Labs' brand-new self-custodial wallet that boots right in the browser tab, no node (signet). **Every win is stamped onto the Bitcoin blockchain** with [OpenTimestamps](https://opentimestamps.org) — gloriously unnecessary, entirely real.

## Run it

```bash
npm install
npm run dev
```

Then open the printed local URL.

## Real satoshi payouts

The app can hand every winner a **real** single-use Lightning voucher (a QR they
scan to pull 1 sat), on top of the practice sat. It defaults to safe **practice
mode** — no real money moves until you switch it on.

Because Wallet of Satoshi can't be driven by a website, real payouts flow through
an **LNbits** wallet that you top up once:

1. Make a free LNbits wallet at any instance (e.g. https://demo.lnbits.com) and
   enable its **Withdraw** extension.
2. From Wallet of Satoshi, send it a small float (e.g. 300 sats) — one time.
3. Fill in `.env.local`:
   - `LNBITS_URL` — your LNbits site (e.g. `https://demo.lnbits.com`)
   - `LNBITS_ADMIN_KEY` — that wallet's **Admin key**
   - `ADMIN_SECRET` — a password only you know
4. Run a production build: `npm run build && npm start`.
5. On your phone, open `https://YOUR-SITE/?admin=YOUR_ADMIN_SECRET` and tap
   **Go LIVE**. A `200`-sat total cap (`REAL_DAILY_CAP_SATS`) protects the float.

Every win is also stamped onto the Bitcoin blockchain via
[OpenTimestamps](https://opentimestamps.org) — gloriously unnecessary, entirely real.

## Wavelength (self-custodial demo)

The win screen has a second button, **"Claim via Wavelength."** It boots Lightning
Labs' brand-new self-custodial wallet ([Wavelength](https://wavelength.lightning.engineering),
released July 2026) entirely in the browser — no node, no server — and mints a real
signet Lightning invoice for the prize. The keys never leave the tab.

It's deliberately sealed off: lazy-loaded only when the button is tapped, and wrapped
in an error boundary, so if the alpha SDK fails the game and the real payout are
untouched.

**The wallet's ~20MB wasm runtime is not committed** (it's gitignored). Fetch it once
into `public/wavewalletdk/`:

```bash
gh release download v0.1.0 -R lightninglabs/wavelength -p "Wavewalletdk.wasm.tar.gz"
mkdir -p public/wavewalletdk
tar -xzf Wavewalletdk.wasm.tar.gz -C public/wavewalletdk
rm public/wavewalletdk/wavewalletdk.wasm   # 123MB uncompressed fallback — modern browsers use the .gz
```

Two things make it run: the assets above, and the `Cross-Origin-Opener-Policy` /
`Cross-Origin-Embedder-Policy` headers in `next.config.mjs` (the wallet's SQLite/OPFS
storage needs a cross-origin-isolated page). Those headers are safe here because the
site loads zero cross-origin resources.

Notes: Lightning's ~1000-sat dust limit means the invoice is minted at 1000 sats even
though prizes are 1–3 — on signet it's play money, and the UI says so.
