// GET /api/last  ->  the most recent winning crack, for the ticker.
import { getLastWin } from "../../../lib/state";

export async function GET() {
  return Response.json({ last: getLastWin() });
}
