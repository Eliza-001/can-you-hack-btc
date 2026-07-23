# How to deploy this site (the recipe that actually works)

Deploying this project has two traps that waste a lot of time. This file is the
proven, working way around both. Follow it top to bottom.

## The two traps (why the "normal" way fails here)

1. **Vercel BLOCKS the deploy if the git commit email is wrong.**
   Vercel checks who authored the commit. If the email isn't one it recognizes,
   it silently refuses to build — the deploy just sits forever showing "UNKNOWN"
   and never goes live. Use the email on your own Vercel account.

2. **Building on Vercel's servers hangs on this version of Next.js.**
   The fix is to build on your own laptop first, then upload the finished build
   ("prebuilt"). No server-side build = nothing to hang.

## One-time setup (already done — here for the record)

- The wallet and game settings are stored in Vercel (Production).
  To view or change them: `npx vercel env ls production`
- These live ONLY in Vercel and in your local `.env.local` (which is gitignored
  and never uploaded). That's why the deployed site needs its own copy.

## Wavelength on prod (read this once)

The **⚡ Claim via Wavelength** button needs the ~20MB wasm wallet in
`public/wavewalletdk/`. That folder is **gitignored, but `vercel build --prebuilt`
reads your laptop's filesystem, not git** — so whatever is in `public/wavewalletdk/`
at build time **does** ship to prod. Two cases:

- **Want Wavelength live:** make sure the assets are present before you build
  (see the fetch command in `README.md`). They'll be bundled automatically.
- **Don't want it on prod:** delete `public/wavewalletdk/` before `vercel build`.
  The button then just shows its harmless "couldn't start" note; nothing else breaks.

`next.config.mjs` also sets `Cross-Origin-Opener-Policy` / `Cross-Origin-Embedder-Policy`
headers (the wallet's storage needs them). They're safe — the site loads no
cross-origin resources — and apply to prod as well.

## Deploy — every time, in order

Run these from the project folder:

```bash
# 1. Stamp the commit with the email Vercel accepts (trap #1)
git config user.email "<your Vercel account email>"
git config user.name "<your name>"
git commit --amend --reset-author --no-edit   # re-stamps the latest commit

# 2. Build on your laptop (trap #2)
npx vercel build --prod

# 3. Upload the finished build straight to the live site
npx vercel deploy --prebuilt --prod --yes
```

Note: step 3 sometimes looks like it hangs while printing "Building…". That's
just the screen output being slow — the deploy still finishes. Give it ~30s,
then verify below. If it truly stalls, the deploy is already up; just promote it:
`npx vercel promote <the deployment URL it printed> --yes`

Careful with step 1: `--reset-author` writes that email into the commit, and it
stays in the repo's history. If the repo is public, use a private-by-default
address (GitHub's `users.noreply.github.com` one) as your Vercel account email.

## Check it actually worked

```bash
curl -s https://can-you-hack-btc.vercel.app/api/admin
```

You want to see exactly this:

```
{"realEnabled":true,"walletConfigured":true}
```

- `walletConfigured:true` = the wallet keys reached the live site.
- `realEnabled:true`      = the site is handing out REAL sats (LIVE mode).

If you see `404` / a webpage instead of that line, the new code didn't go live —
the deploy was blocked (recheck trap #1) or never promoted.

## Money reminder

The live wallet is deliberately kept tiny. Each win pays 1–3 sats, and once the
balance runs out the app politely says the faucet is dry. The wallet balance is
the real spending cap, so top it up in small amounts only.
