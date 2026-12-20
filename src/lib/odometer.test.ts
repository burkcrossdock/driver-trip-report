import assert from "node:assert/strict";
import { test } from "node:test";
import { formatOdometer } from "./dates";
import { readOdometer } from "./odometer";
import { parseOdometer } from "./validate";

test("mileage accepts 800,000, 800000, and spaces around a comma reading", () => {
  for (const value of ["800,000", "800000", " 800,000 "]) {
    assert.equal(readOdometer(value), 800000);
    assert.equal(parseOdometer(value, "the starting miles"), 800000);
  }
});

test("start and end miles use commas, and a missing ending reading is a dash", () => {
  assert.equal(formatOdometer(428200), "428,200");
  assert.equal(formatOdometer(429651), "429,651");
  assert.equal(formatOdometer(null), "—");
});
