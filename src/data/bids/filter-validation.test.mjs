import assert from "node:assert/strict";
import test from "node:test";
import { validateBidFilter } from "./filter-validation.ts";
const empty = { dateFrom: null, dateTo: null, dateType: null, amountMin: null, amountMax: null, amountType: null, regionOnly: false, regionCodes: [] };
test("range validation rejects impossible dates, reversed ranges, and unsafe amounts before URL mutation", () => {
  assert.match(validateBidFilter({ ...empty, dateType: "BID_CLOSE", dateFrom: "2026-02-30" }), /올바른 날짜/);
  assert.match(validateBidFilter({ ...empty, dateType: "BID_CLOSE", dateFrom: "2026-10-20", dateTo: "2026-10-01" }), /시작일/);
  assert.match(validateBidFilter({ ...empty, amountType: "BASE_PRICE", amountMin: 200, amountMax: 100 }), /최소 금액/);
  assert.match(validateBidFilter({ ...empty, amountType: "BASE_PRICE", amountMin: Number.MAX_SAFE_INTEGER + 1 }), /정수/);
  assert.equal(validateBidFilter({ ...empty, amountType: "BASE_PRICE", amountMin: 0, amountMax: 100 }), null);
});
