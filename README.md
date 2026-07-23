# Can You Hack BTC?

A playable, tongue-in-cheek lesson in why Bitcoin is unbreakable — built for the bitcoin++ Toronto (Consensus Edition) hackathon.

Every target number is two secret primes multiplied together (baby-RSA). Find the two primes to "hack" it and win a satoshi. Three tiers: **PLEB** (product < 100), **WHALE** (product < 1,000), and **SATOSHI** (a 16-digit monster).

**Payouts** run on Lightning via [Wavelength](https://wavelength.lightning.engineering) (Signet). **Every win is stamped onto the Bitcoin blockchain** with [OpenTimestamps](https://opentimestamps.org) — gloriously unnecessary, entirely real.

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
