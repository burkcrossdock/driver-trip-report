import { requireDriver } from "@/lib/auth";
import { allowLookup, reverseGeocode } from "@/lib/geo";
import { handle, HttpError, json } from "@/lib/http";

export const runtime = "nodejs";

const MISSING = "Couldn't find your location — type it in";

function coordinate(value: string | null, min: number, max: number): number | null {
  if (!value || !/^-?\d+(\.\d+)?$/.test(value)) return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number < min || number > max) return null;
  return number;
}

export async function GET(request: Request) {
  try {
    const session = await requireDriver(request);
    if (session instanceof Response) return session;
    const url = new URL(request.url);
    const lat = coordinate(url.searchParams.get("lat"), -90, 90);
    const lon = coordinate(url.searchParams.get("lon"), -180, 180);
    console.log(`geo lookup requested lat=${lat ?? "bad"} lon=${lon ?? "bad"}`);
    if (!allowLookup(session.driverId)) {
      console.error("geo lookup rate limited");
      throw new HttpError(429, MISSING);
    }
    if (lat == null || lon == null) throw new HttpError(400, MISSING);
    const place = await reverseGeocode(lat, lon);
    if (!place) throw new HttpError(404, MISSING);
    return json(place);
  } catch (error) {
    return handle(error);
  }
}
