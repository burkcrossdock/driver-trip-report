import { apiKeyConfigured, presentedApiKey, secretsMatch } from "@/lib/auth";
import { exportClosedTrips, publicTrip } from "@/lib/export-trips";
import { tripQueryFromFields } from "@/lib/filters";
import { handle, json } from "@/lib/http";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    if (!apiKeyConfigured()) return json({ error: "The trip export is not set up yet." }, 503);
    const configured = process.env.ADMIN_API_KEY ?? "";
    if (!secretsMatch(configured, presentedApiKey(request))) return json({ error: "Unauthorized." }, 401);
    const url = new URL(request.url);
    const rows = await exportClosedTrips(
      tripQueryFromFields((name) => url.searchParams.get(name) ?? "", { status: "closed", order: "asc" }),
    );
    return json({ trips: rows.map(publicTrip) });
  } catch (error) {
    return handle(error);
  }
}
