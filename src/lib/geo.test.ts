import assert from "node:assert/strict";
import { test } from "node:test";
import { cachedPlace, placeFromNominatim, rememberPlace, reverseGeocode } from "./geo";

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
