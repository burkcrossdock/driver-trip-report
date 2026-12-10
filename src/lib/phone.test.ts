import assert from "node:assert/strict";
import { test } from "node:test";
import { formatPhone, normalizePhone } from "./phone";

test("phone numbers normalize to 10 digits", () => {
  assert.equal(normalizePhone("(214) 555-0199"), "2145550199");
  assert.equal(normalizePhone("1-214-555-0199"), "2145550199");
  assert.equal(normalizePhone("214.555.0199"), "2145550199");
  assert.equal(normalizePhone("2145550199"), "2145550199");
});

test("a cell phone is shown as (214) 555-0199", () => {
  assert.equal(formatPhone("2145550199"), "(214) 555-0199");
  assert.equal(formatPhone("1 (214) 555-0199"), "(214) 555-0199");
});

test("a number that is not 10 digits is rejected", () => {
  assert.equal(normalizePhone("555-0199"), null);
  assert.equal(normalizePhone("21455501991"), null);
  assert.equal(normalizePhone(""), null);
});
