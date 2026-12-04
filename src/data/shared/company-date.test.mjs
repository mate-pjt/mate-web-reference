import assert from "node:assert/strict";
import test from "node:test";
import { formatCompanyDate } from "./company-date.ts";

test("company dates match team and document labels in Korea regardless of browser timezone", () => {
  assert.equal(formatCompanyDate("2026-03-24T05:32:00Z", "date-time"), "2026-03-24 14:32");
  assert.equal(formatCompanyDate("2024-03-14T23:00:00Z"), "2024-03-15");
  assert.equal(formatCompanyDate("2024-03-15T00:00:00+09:00", "korean"), "2024년 3월 15일");
  assert.equal(formatCompanyDate(null), "미제공");
  assert.equal(formatCompanyDate("unknown"), "unknown");
});
