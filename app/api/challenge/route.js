// GET /api/challenge?mode=easy  ->  hands the player a fresh number to crack.
import { createChallenge, MODES } from "../../../lib/game";

export async function GET(request) {
  const mode = new URL(request.url).searchParams.get("mode") || "easy";
  if (!MODES[mode]) {
    return Response.json({ error: "Unknown difficulty." }, { status: 400 });
  }
  const challenge = createChallenge(mode);
  return Response.json(challenge);
}
