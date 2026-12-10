import { normalizeState } from "./states";

export type Place = { city: string; state: string };

const CITY_KEYS = ["city", "town", "village", "hamlet", "municipality"] as const;

type Address = Record<string, unknown>;

function text(value: unknown): string {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
}

function usState(code: string, name: string): string {
  const fromCode = code.toUpperCase().startsWith("US-") ? normalizeState(code.slice(3)) : "";
  return fromCode || normalizeState(name);
}

function usableCity(city: string, state: string): Place | null {
  if (!city || !state) return null;
  if (!/^[\p{L}\p{M}\p{N} .'-]+$/u.test(city) || city.length > 80) return null;
  return { city, state };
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
  const state = usState(text(fields["ISO3166-2-lvl4"]), text(fields.state));
  return usableCity(city, state);
}

/** BigDataCloud's locality is the town. Its city field is sometimes the wider metro area. */
export function placeFromBigDataCloud(body: unknown): Place | null {
  if (!body || typeof body !== "object") return null;
  const fields = body as Address;
  const country = text(fields.countryCode).toLowerCase();
  if (country && country !== "us") return null;
  const city = text(fields.locality) || text(fields.city);
  const state = usState(text(fields.principalSubdivisionCode), text(fields.principalSubdivision));
  return usableCity(city, state);
}

export function placeFromPhoton(body: unknown): Place | null {
  if (!body || typeof body !== "object") return null;
  const features = (body as { features?: unknown }).features;
  const first = Array.isArray(features) ? features[0] : null;
  if (!first || typeof first !== "object") return null;
  const fields = ((first as { properties?: unknown }).properties ?? {}) as Address;
  const country = text(fields.countrycode).toLowerCase();
  if (country && country !== "us") return null;
  const city = text(fields.city) || text(fields.name);
  const state = usState("", text(fields.state));
  return usableCity(city, state);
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
const REFERER = "https://drivers.rdrunnerusa.com/";

type Provider = {
  name: string;
  paced: boolean;
  url: (lat: number, lon: number) => URL;
  parse: (body: unknown) => Place | null;
};

const PROVIDERS: Provider[] = [
  {
    name: "nominatim",
    paced: true,
    url: (lat, lon) => {
      const url = new URL("https://nominatim.openstreetmap.org/reverse");
      url.searchParams.set("lat", String(lat));
      url.searchParams.set("lon", String(lon));
      url.searchParams.set("format", "jsonv2");
      url.searchParams.set("addressdetails", "1");
      return url;
    },
    parse: placeFromNominatim,
  },
  {
    name: "photon",
    paced: false,
    url: (lat, lon) => {
      const url = new URL("https://photon.komoot.io/reverse");
      url.searchParams.set("lat", String(lat));
      url.searchParams.set("lon", String(lon));
      return url;
    },
    parse: placeFromPhoton,
  },
  {
    name: "bigdatacloud",
    paced: false,
    url: (lat, lon) => {
      const url = new URL("https://api.bigdatacloud.net/data/reverse-geocode-client");
      url.searchParams.set("latitude", String(lat));
      url.searchParams.set("longitude", String(lon));
      url.searchParams.set("localityLanguage", "en");
      return url;
    },
    parse: placeFromBigDataCloud,
  },
];

async function askProvider(
  provider: Provider,
  lat: number,
  lon: number,
  fetchImpl: typeof fetch,
  sleep: (ms: number) => Promise<void>,
): Promise<Place | null> {
  if (provider.paced) {
    const wait = Math.max(0, lastOutbound + 1100 - Date.now());
    if (wait) await sleep(wait);
    lastOutbound = Date.now();
  }
  const url = provider.url(lat, lon);
  try {
    const response = await fetchImpl(url, {
      headers: { accept: "application/json", "user-agent": USER_AGENT, referer: REFERER },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      console.error(`geo provider ${provider.name} status ${response.status}`);
      return null;
    }
    const place = provider.parse(await response.json());
    if (!place) console.error(`geo provider ${provider.name} had no US city`);
    return place;
  } catch (error) {
    const message = error instanceof Error ? error.message : "request failed";
    console.error(`geo provider ${provider.name} error ${message}`);
    return null;
  }
}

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
    for (const provider of PROVIDERS) {
      const place = await askProvider(provider, lat, lon, fetchImpl, sleep);
      if (!place) continue;
      rememberPlace(lat, lon, place);
      console.log(`geo lookup ok provider=${provider.name} city=${place.city} state=${place.state}`);
      return place;
    }
    console.error("geo lookup failed: no provider returned a US city");
    return null;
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
