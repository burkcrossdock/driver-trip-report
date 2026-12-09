import assert from "node:assert/strict";
import { test } from "node:test";
import { readOdometer } from "./odometer";
import { parseOdometer } from "./validate";

test("mileage accepts 800,000, 800000, and spaces around a comma reading", () => {
  for (const value of ["800,000", "800000", " 800,000 "]) {
    assert.equal(readOdometer(value), 800000);
    assert.equal(parseOdometer(value, "the starting miles"), 800000);
  }
});
