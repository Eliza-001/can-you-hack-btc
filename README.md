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
