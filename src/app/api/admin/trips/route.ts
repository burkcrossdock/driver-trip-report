import { requireAdmin } from "@/lib/auth";
import { queryTrips } from "@/lib/data";
import { tripQueryFromFields } from "@/lib/filters";
import { handle, json } from "@/lib/http";
import { settleClosedTrip } from "@/lib/pay";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const session = await requireAdmin(request);
    if (session instanceof Response) return session;
    const url = new URL(request.url);
    const trips = await queryTrips(tripQueryFromFields((name) => url.searchParams.get(name) ?? ""));
    return json({
      trips: trips.map((trip) => ({
        ...trip,
        settlement: settleClosedTrip(trip),
      })),
    });
  } catch (error) {
    return handle(error);
  }
}
