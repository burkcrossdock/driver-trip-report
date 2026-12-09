import { requireAdmin } from "@/lib/auth";
import { getTrip } from "@/lib/data";
import { handle, HttpError, isUuid, json, readBody } from "@/lib/http";
import { postTripClosed } from "@/lib/webhook";
import { asRecord } from "@/lib/validate";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const session = await requireAdmin(request);
    if (session instanceof Response) return session;
    const body = asRecord(await readBody(request));
    const tripId = typeof body.tripId === "string" ? body.tripId : "";
    if (!isUuid(tripId)) throw new HttpError(400, "Enter a trip id.");
    const trip = await getTrip(tripId);
    if (!trip) throw new HttpError(404, "Trip not found.");
    const result = await postTripClosed(trip);
    if (!result.ok) {
      const status = result.error.includes("not configured") ? 503 : result.error.includes("not closed") ? 400 : 502;
      return json({ error: result.error }, status);
    }
    return json({ ok: true, status: result.status });
  } catch (error) {
    return handle(error);
  }
}
