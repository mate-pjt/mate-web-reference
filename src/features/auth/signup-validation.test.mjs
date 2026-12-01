import assert from "node:assert/strict";
import test from "node:test";
import { signupInputError, signupExpired, normalizeSignupPhone } from "./signup-validation.ts";

test("signup validates server name, date, and phone boundaries before submitting", () => {
  const today = "2026-10-19";
  for (const [name, date, phone] of [["", "", ""], ["a".repeat(51), "", ""], ["홍\u0000길동", "", ""], ["이름", "1899-12-31", ""], ["이름", "2026-10-20", ""], ["이름", "2026-02-30", ""], ["이름", "", "01112345678"]]) assert.ok(signupInputError(name, date, phone, today));
  for (const [date, phone] of [["", ""], ["1900-01-01", "010-1234-5678"], [today, "02 1234 5678"], ["2024-02-29", "031-123-4567"]]) assert.equal(signupInputError(" 이름 ", date, phone, today), null);
  assert.equal(normalizeSignupPhone(" 010-1234 5678 "), "01012345678");
});

test("signup expiry accepts a future server timestamp and rejects the boundary", () => {
  assert.equal(signupExpired("2026-10-19T00:00:00Z", Date.parse("2026-10-19T00:00:00Z")), true);
  assert.equal(signupExpired("2026-10-19T00:00:01Z", Date.parse("2026-10-19T00:00:00Z")), false);
});
