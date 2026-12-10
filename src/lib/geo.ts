import { normalizeState } from "./states";

export type Place = { city: string; state: string };

const CITY_KEYS = ["city", "town", "village", "hamlet", "municipality"] as const;

type Address = Record<string, unknown>;

function text(value: unknown): string {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
}

/** City and USPS state code from a Nominatim reverse result, or null when it is not a US place. */
export function placeFromNominatim(body: unknown): Place | null {
  if (!body || typeof body !== "object") return null;
  const address = (body as { address?: unknown }).address;
  if (!address || typeof address !== "object") return null;
  const fields = address as Address;
  const country = text(fields.country_code).toLowerCase();
  if (country && country !== "us") return null;
  const city = CITY_KEYS.map((key) => text(fields[key])).find((value) => value.length >= 2) ?? "";
  const iso = text(fields["ISO3166-2-lvl4"]);
  const fromIso = iso.toUpperCase().startsWith("US-") ? normalizeState(iso.slice(3)) : "";
  const state = fromIso || normalizeState(text(fields.state));
  if (!city || !state) return null;
  if (!/^[\p{L}\p{M}\p{N} .'-]+$/u.test(city) || city.length > 80) return null;
  return { city, state };
}

const cache = new Map<string, { place: Place; at: number }>();
const CACHE_MS = 24 * 60 * 60 * 1000;
let lastOutbound = 0;
let outbound: Promise<void> = Promise.resolve();

export function cacheKey(lat: number, lon: number): string {
  return `${lat.toFixed(3)},${lon.toFixed(3)}`;
}

export function cachedPlace(lat: number, lon: number, now = Date.now()): Place | null {
  const hit = cache.get(cacheKey(lat, lon));
  if (!hit || now - hit.at > CACHE_MS) return null;
  return hit.place;
}

export function rememberPlace(lat: number, lon: number, place: Place, now = Date.now()) {
  cache.set(cacheKey(lat, lon), { place, at: now });
}

const USER_AGENT = "RoadrunnerUSA-DriverTripReport/1.0 (https://drivers.rdrunnerusa.com)";

export async function reverseGeocode(
  lat: number,
  lon: number,
  fetchImpl: typeof fetch = fetch,
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
): Promise<Place | null> {
  const cached = cachedPlace(lat, lon);
  if (cached) return cached;
  const run = outbound.then(async () => {
    const again = cachedPlace(lat, lon);
    if (again) return again;
    const wait = Math.max(0, lastOutbound + 1100 - Date.now());
    if (wait) await sleep(wait);
    lastOutbound = Date.now();
    const url = new URL("https://nominatim.openstreetmap.org/reverse");
    url.searchParams.set("lat", String(lat));
    url.searchParams.set("lon", String(lon));
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("addressdetails", "1");
    const response = await fetchImpl(url, {
      headers: { accept: "application/json", "user-agent": USER_AGENT },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return null;
    const place = placeFromNominatim(await response.json());
    if (place) rememberPlace(lat, lon, place);
    return place;
  });
  outbound = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

const lookups = new Map<string, number[]>();

export function allowLookup(driverId: string, now = Date.now()): boolean {
  const recent = (lookups.get(driverId) ?? []).filter((at) => now - at < 15 * 60 * 1000);
  if (recent.length >= 30) {
    lookups.set(driverId, recent);
    return false;
  }
  recent.push(now);
  lookups.set(driverId, recent);
  return true;
}
