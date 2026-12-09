import assert from "node:assert/strict";
import { test } from "node:test";
import { searchCities } from "./cities";

const rows = [
  "Arlington Heights|IL",
  "Arlington Heights|OH",
  "Arlington Heights|PA",
  "Arlington Park|IL",
  "Arlington|GA",
  "Arlington|KY",
  "Arlington|MA",
  "Arlington|NE",
  "Arlington|OR",
  "Arlington|SD",
  "Arlington|TN",
  "Arlington|TX",
  "Arlington|VA",
  "Arlington|WA",
  "Fontana|CA",
  "Fontana|KS",
];

test("typing Arlington shows Arlington, TX ahead of Arlington Heights", () => {
  const hits = searchCities(rows, "Arlington");
  assert.equal(hits[0]?.city, "Arlington");
  assert.equal(hits[0]?.state, "TX");
  const firstHeights = hits.findIndex((hit) => hit.city !== "Arlington");
  const lastExact = hits.filter((hit) => hit.city === "Arlington").length - 1;
  assert.ok(firstHeights === -1 || firstHeights > lastExact);
});

test("Arlington, TX resolves to that one city", () => {
  const hits = searchCities(rows, "Arlington, TX");
  assert.deepEqual(hits, [{ city: "Arlington", state: "TX" }]);
});
