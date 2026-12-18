import assert from "node:assert/strict";
import { test } from "node:test";
import { CLOSE_BEFORE_PAID, paidMarkError } from "./paid-mark";

const open = { status: "open", existingPaidOn: null, existingPaidVia: null };

test("an open trip cannot be marked paid", () => {
  assert.equal(paidMarkError({ ...open, paidOn: "2026-12-16", paidVia: "Zelle" }), CLOSE_BEFORE_PAID);
  assert.equal(paidMarkError({ ...open, paidOn: "2026-12-16", paidVia: "ACH" }), CLOSE_BEFORE_PAID);
});

test("an open trip can be saved without a paid mark, and a paid mark can be cleared", () => {
  assert.equal(paidMarkError({ ...open, paidOn: null, paidVia: null }), null);
  assert.equal(paidMarkError({
    status: "open",
    existingPaidOn: "2026-12-01",
    existingPaidVia: "ACH",
    paidOn: null,
    paidVia: null,
  }), null);
});

test("an open trip that is already paid can keep that mark while other fields are saved", () => {
  assert.equal(paidMarkError({
    status: "open",
    existingPaidOn: "2026-12-01",
    existingPaidVia: "Zelle",
    paidOn: "2026-12-01",
    paidVia: "Zelle",
  }), null);
  assert.equal(paidMarkError({
    status: "open",
    existingPaidOn: "2026-12-01",
    existingPaidVia: "Zelle",
    paidOn: "2026-12-16",
    paidVia: "Zelle",
  }), CLOSE_BEFORE_PAID);
});

test("a closed trip can be marked paid", () => {
  assert.equal(paidMarkError({
    status: "closed",
    existingPaidOn: null,
    existingPaidVia: null,
    paidOn: "2026-12-16",
    paidVia: "ACH",
  }), null);
});
