import assert from "node:assert/strict";
import test from "node:test";

import { serializePublicBidListQuery } from "./query.ts";

function query(overrides = {}) {
  const view = overrides.view ?? "ALL";
  return {
    view,
    sort: overrides.sort ?? (view === "RESULT" ? "openAt,desc" : "bidCloseAt,asc"),
    bidTypes: [],
    regionCodes: [],
    industryCodes: [],
    contractMethods: [],
    regionOnly: false,
    jointContract: "ALL",
    page: 1,
    size: 10,
    ...overrides,
  };
}

test("serializes the active row contract and converts UI page once", () => {
  const params = serializePublicBidListQuery(query({
    view: "ALL",
    keyword: "  환경 개선  ",
    bidTypes: ["SERVICE", "GOODS"],
    regionCodes: ["30230", "30", "30230"],
    industryCodes: ["0037"],
    contractMethods: ["LIMITED", "GENERAL"],
    dateType: "BID_CLOSE",
    dateFrom: "2026-08-01",
    dateTo: "2026-08-31",
    amountType: "ESTIMATED_PRICE",
    amountMin: 100_000_000,
    amountMax: 499_999_999,
    regionOnly: true,
    jointContract: "AVAILABLE",
    page: 3,
    size: 20,
  }));

  assert.equal(params.get("view"), "ALL");
  assert.equal(params.get("keyword"), "환경 개선");
  assert.deepEqual(params.getAll("bidTypes"), ["GOODS", "SERVICE"]);
  assert.deepEqual(params.getAll("regionCodes"), ["30", "30230"]);
  assert.deepEqual(params.getAll("industryCodes"), ["0037"]);
  assert.deepEqual(params.getAll("contractMethods"), ["GENERAL", "LIMITED"]);
  assert.equal(params.get("dateType"), "BID_CLOSE");
  assert.equal(params.get("amountType"), "ESTIMATED_PRICE");
  assert.equal(params.get("regionOnly"), "true");
  assert.equal(params.get("jointContract"), "AVAILABLE");
  assert.equal(params.get("page"), "2");
  assert.equal(params.get("size"), "20");
  assert.equal(params.get("sort"), "bidCloseAt,asc");
  assert.equal(params.has("allowedIndustryCodes"), false);
  assert.equal(params.has("statuses"), false);
  assert.equal(params.has("bidCloseFrom"), false);
});

test("validates dependent region, date, and amount conditions before HTTP", () => {
  assert.throws(() => serializePublicBidListQuery(query({ regionOnly: true })), /regionOnly/);
  assert.throws(() => serializePublicBidListQuery(query({ dateFrom: "2026-08-01" })), /dateType/);
  assert.throws(() => serializePublicBidListQuery(query({ amountMin: 1 })), /amountType/);
  assert.throws(() => serializePublicBidListQuery(query({ page: 0 })), /page/);
});

test("RESULT sends opening-date range without dateType and uses result ordering", () => {
  const params = serializePublicBidListQuery(query({
    view: "RESULT",
    dateFrom: "2026-08-01",
    dateTo: "2026-08-31",
  }));

  assert.equal(params.get("view"), "RESULT");
  assert.equal(params.get("dateFrom"), "2026-08-01");
  assert.equal(params.get("dateTo"), "2026-08-31");
  assert.equal(params.has("dateType"), false);
  assert.equal(params.get("sort"), "openAt,desc");
  assert.throws(
    () => serializePublicBidListQuery(query({ view: "RESULT", dateType: "BID_CLOSE" })),
    /must not include dateType/,
  );
});

test("RESULT final award amount uses inclusive bounds and is not allowed on other views", () => {
  const params = serializePublicBidListQuery(query({ view: "RESULT", successfulBidAmountMin: 0, successfulBidAmountMax: 100 }));
  assert.equal(params.get("successfulBidAmountMin"), "0");
  assert.equal(params.get("successfulBidAmountMax"), "100");
  assert.throws(() => serializePublicBidListQuery(query({ successfulBidAmountMin: 1 })), /requires RESULT/);
  assert.throws(() => serializePublicBidListQuery(query({ view: "RESULT", successfulBidAmountMin: 101, successfulBidAmountMax: 100 })), /greater/);
  assert.throws(() => serializePublicBidListQuery(query({ view: "RESULT", successfulBidAmountMin: -1 })), /non-negative/);
});

test("CLOSING_SOON rejects a caller-supplied date filter", () => {
  const params = serializePublicBidListQuery(query({ view: "CLOSING_SOON" }));
  assert.equal(params.get("sort"), "bidCloseAt,asc");
  assert.throws(
    () => serializePublicBidListQuery(query({
      view: "CLOSING_SOON",
      dateType: "BID_CLOSE",
      dateFrom: "2026-08-01",
    })),
    /three-day window/,
  );
});

test("rejects unsupported runtime enums instead of forwarding them", () => {
  assert.throws(() => serializePublicBidListQuery(query({ view: "RECOMMENDED" })), /view/);
  assert.throws(() => serializePublicBidListQuery(query({ dateType: "OPEN_DATE" })), /dateType/);
  assert.throws(() => serializePublicBidListQuery(query({ amountType: "BUDGET" })), /amountType/);
  assert.throws(() => serializePublicBidListQuery(query({ jointContract: "UNKNOWN" })), /jointContract/);
  assert.throws(() => serializePublicBidListQuery(query({ bidTypes: ["UNKNOWN"] })), /bidTypes/);
  assert.throws(() => serializePublicBidListQuery(query({ contractMethods: ["UNKNOWN"] })), /contractMethods/);
  assert.throws(
    () => serializePublicBidListQuery(query({ sort: "openAt,desc" })),
    /sort/,
  );
});
