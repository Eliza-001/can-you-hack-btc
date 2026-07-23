// The live "practice vs. real money" switch.
//
//   GET  /api/admin            -> public. Tells the page which mode we're in.
//   POST /api/admin { secret, enabled } -> flips real payouts on/off. Needs the
//                                          ADMIN_SECRET so random players can't.
//
// Only YOU know the secret (it lives in .env.local, never in the browser bundle).
import { isRealEnabled, setRealEnabled } from "../../../lib/state";

export async function GET() {
  return Response.json({
    realEnabled: isRealEnabled(),
    // So the page can warn you if you flip to LIVE but forgot to add wallet keys.
    walletConfigured: !!(process.env.LNBITS_URL && process.env.LNBITS_ADMIN_KEY),
  });
}

export async function POST(request) {
  const secret = process.env.ADMIN_SECRET;
  // No secret set = the switch is bolted shut. You must configure one to go live.
  if (!secret) {
    return Response.json(
      { ok: false, reason: "No ADMIN_SECRET configured on the server." },
      { status: 403 }
    );
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, reason: "Bad request." }, { status: 400 });
  }

  if (body?.secret !== secret) {
    return Response.json({ ok: false, reason: "Wrong password." }, { status: 401 });
  }

  const realEnabled = setRealEnabled(!!body.enabled);
  return Response.json({ ok: true, realEnabled });
}
