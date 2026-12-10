import assert from "node:assert/strict";
import { test } from "node:test";
import { cachedPlace, placeFromBigDataCloud, placeFromNominatim, placeFromPhoton, rememberPlace, reverseGeocode } from "./geo";

test("a Texas city comes back as a two-letter state for stop pay", () => {
  const place = placeFromNominatim({
    address: {
      city: "Dallas",
      state: "Texas",
      "ISO3166-2-lvl4": "US-TX",
      country_code: "us",
    },
  });
  assert.deepEqual(place, { city: "Dallas", state: "TX" });
});

test("a California town uses the state name when the code is missing", () => {
  const place = placeFromNominatim({
    address: { town: "Fontana", state: "California", country_code: "us" },
  });
  assert.deepEqual(place, { city: "Fontana", state: "CA" });
});

test("a place outside the US is not used", () => {
  assert.equal(
    placeFromNominatim({ address: { city: "Juarez", state: "Chihuahua", country_code: "mx" } }),
    null,
  );
});

test("Fontana coordinates from the backup providers are Fontana, CA", () => {
  assert.deepEqual(
    placeFromBigDataCloud({
      locality: "Fontana",
      city: "San Bernardino",
      principalSubdivision: "California",
      principalSubdivisionCode: "US-CA",
      countryCode: "US",
    }),
    { city: "Fontana", state: "CA" },
  );
  assert.deepEqual(
    placeFromPhoton({
      features: [{ properties: { city: "Fontana", state: "California", countrycode: "US" } }],
    }),
    { city: "Fontana", state: "CA" },
  );
});

test("a blocked Nominatim response falls through to the next provider", async () => {
  const hosts: string[] = [];
  const place = await reverseGeocode(
    34.092,
    -117.435,
    async (input) => {
      const host = new URL(String(input)).host;
      hosts.push(host);
      if (host.includes("nominatim")) return new Response("blocked", { status: 403 });
      return Response.json({
        features: [{ properties: { city: "Fontana", state: "California", countrycode: "US" } }],
      });
    },
    async () => undefined,
  );
  assert.deepEqual(hosts, ["nominatim.openstreetmap.org", "photon.komoot.io"]);
  assert.deepEqual(place, { city: "Fontana", state: "CA" });
});

test("a repeated lookup uses the cached city and does not call the geocoder again", async () => {
  rememberPlace(32.776, -96.797, { city: "Dallas", state: "TX" });
  assert.deepEqual(cachedPlace(32.7764, -96.7972), { city: "Dallas", state: "TX" });
  let calls = 0;
  const place = await reverseGeocode(32.7764, -96.7972, async () => {
    calls += 1;
    return new Response("{}", { status: 200 });
  });
  assert.equal(calls, 0);
  assert.deepEqual(place, { city: "Dallas", state: "TX" });
});
