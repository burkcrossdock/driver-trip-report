import { requireAdmin } from "@/lib/auth";
import { exportClosedTrips, tripsToCsv } from "@/lib/export-trips";
import { tripQueryFromFields } from "@/lib/filters";
import { handle } from "@/lib/http";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const session = await requireAdmin(request);
    if (session instanceof Response) return session;
    const url = new URL(request.url);
    const rows = await exportClosedTrips(
      tripQueryFromFields((name) => url.searchParams.get(name) ?? "", { status: "closed", order: "asc" }),
    );
    return new Response(tripsToCsv(rows), {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": "attachment; filename=\"roadrunner-trips.csv\"",
        "cache-control": "private, no-store",
      },
    });
  } catch (error) {
    return handle(error);
  }
}
