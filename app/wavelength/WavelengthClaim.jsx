"use client";

// A SEALED-OFF Wavelength demo. Nothing here touches the game's real payout.
// It boots Lightning Labs' brand-new self-custodial wallet (Wavelength) straight
// in the browser — no node, no server — and hands the winner a real signet
// Lightning invoice for their prize. The keys never leave this tab.
//
// Everything is wrapped in an error boundary and lazy-loaded, so if this alpha
// SDK falls over, the game keeps working and the player just sees a small notice.

import { Component, useEffect, useRef, useState } from "react";
import {
  createWebWalletEngine,
  defaultConfig,
} from "@lightninglabs/wavelength-web";
import {
  WavelengthProvider,
  useWallet,
  useWalletCreate,
  useWalletUnlock,
  useWalletReceive,
  useWalletBalance,
} from "@lightninglabs/wavelength-react";
import QRCode from "qrcode";

// The engine is created once, when this lazy chunk first loads (i.e. the moment
// the player taps the Wavelength button — never before). Signet = play money.
let sharedEngine = null;
function getEngine() {
  if (!sharedEngine) {
    // Must be an ABSOLUTE url: the runtime resolves worker files with
    // new URL(name, base), which throws on a bare "/wavewalletdk/" path. Build
    // it from the page origin so it works on localhost and on the deployed site.
    const runtimeBaseUrl = `${window.location.origin}/wavewalletdk/`;
    sharedEngine = createWebWalletEngine({
      runtimeBaseUrl, // the wasm runtime we self-host in public/wavewalletdk/
      config: defaultConfig("signet"),
      autoStart: true,
    });
  }
  return sharedEngine;
}

// A throwaway password. The wallet is self-custodial, but on signet the funds are
// play money, so a fixed demo password just satisfies the API and lets a page
// reload re-open the same wallet instead of erroring.
const DEMO_PASSWORD = "hack-btc-signet-demo";

// ---- Error boundary: the seal. Any crash below shows a notice, nothing more. ----
class Seal extends Component {
  constructor(props) {
    super(props);
    this.state = { crashed: false };
  }
  static getDerivedStateFromError() {
    return { crashed: true };
  }
  componentDidCatch(err) {
    // Swallow — the game must never be affected. Log for the curious dev console.
    console.warn("[wavelength] contained failure:", err);
  }
  render() {
    if (this.state.crashed) {
      return (
        <div className="wl-note">
          ⚡ Wavelength couldn’t start in this browser — that’s fine, it’s alpha
          software. Your sat above is unaffected.
        </div>
      );
    }
    return this.props.children;
  }
}

// ---- The actual claim flow ----
function Claim({ amountSat }) {
  const { phase, error } = useWallet();
  const { create, createPending } = useWalletCreate();
  const { unlock, unlockPending } = useWalletUnlock();
  const { receive, receivePending, receiveData } = useWalletReceive();
  const balance = useWalletBalance();

  const [qr, setQr] = useState(null);
  const [localErr, setLocalErr] = useState(null);
  const openedRef = useRef(false); // guard: only try to open the wallet once

  // As soon as the runtime tells us whether a wallet exists, open one.
  useEffect(() => {
    if (openedRef.current) return;
    if (phase === "needsWallet") {
      openedRef.current = true;
      create({ password: DEMO_PASSWORD }).catch((e) => {
        openedRef.current = false;
        setLocalErr(e?.message || "Couldn’t create the wallet.");
      });
    } else if (phase === "locked") {
      openedRef.current = true;
      unlock({ password: DEMO_PASSWORD }).catch((e) => {
        openedRef.current = false;
        setLocalErr(e?.message || "Couldn’t unlock the wallet.");
      });
    }
  }, [phase, create, unlock]);

  // Lightning can't receive below the ~1000-sat "dust limit", and the prizes are
  // 1–3 sats. On signet the amount is play money, so we ask for the 1000-sat
  // minimum and label it honestly below.
  const invoiceSat = Math.max(amountSat, 1000);

  // Once the wallet is ready, mint the invoice (once).
  const invoicedRef = useRef(false);
  useEffect(() => {
    if (phase !== "ready" || invoicedRef.current) return;
    invoicedRef.current = true;
    receive({ amountSat: invoiceSat, memo: "Can You Hack BTC — prize (signet)" }).catch((e) => {
      invoicedRef.current = false;
      setLocalErr(e?.message || "Couldn’t create the invoice.");
    });
  }, [phase, receive, invoiceSat]);

  // Turn the invoice into a scannable QR.
  useEffect(() => {
    const inv = receiveData?.invoice;
    if (!inv) return;
    QRCode.toDataURL(`lightning:${inv}`, { margin: 1, width: 200 })
      .then(setQr)
      .catch(() => {});
  }, [receiveData]);

  const invoice = receiveData?.invoice;

  // Human-readable status for each phase of the boot.
  const statusText = (() => {
    if (localErr) return localErr;
    if (error) return error.message || "Wavelength error.";
    if (invoice) return "Self-custodial invoice ready — keys never left this tab.";
    if (phase === "loading" || phase === "starting")
      return "Booting a self-custodial wallet in your browser…";
    if (createPending) return "Creating your wallet…";
    if (unlockPending) return "Opening your wallet…";
    if (phase === "syncing" || phase === "restoring") return "Syncing with signet…";
    if (receivePending) return "Minting your prize invoice…";
    if (phase === "ready") return "Wallet ready.";
    return "Starting Wavelength…";
  })();

  return (
    <div className="wl-box">
      <div className="wl-title">⚡ Powered by Wavelength · signet</div>
      <div className="wl-status">{statusText}</div>

      {qr && (
        <div className="qr">
          <img src={qr} alt="Wavelength Lightning invoice" />
        </div>
      )}

      {invoice && (
        <>
          <div className="wl-cap">
            {invoiceSat}-sat signet invoice (Lightning’s 1000-sat minimum) · scan
            or copy · self-custodial, no node
          </div>
          <textarea className="wl-invoice" readOnly value={invoice} rows={3} />
        </>
      )}

      {balance && (
        <div className="wl-cap">
          Wallet balance: {balance.confirmedSat} sat confirmed
        </div>
      )}
    </div>
  );
}

// The default export: mounts the provider + seal. Rendering this is what kicks
// the whole thing off (the engine boots on first import of this chunk).
export default function WavelengthClaim({ amountSat = 1 }) {
  return (
    <Seal>
      <WavelengthProvider engine={getEngine()}>
        <Claim amountSat={amountSat} />
      </WavelengthProvider>
    </Seal>
  );
}
