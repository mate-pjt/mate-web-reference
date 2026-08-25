import assert from "node:assert/strict";
import test from "node:test";

import {
  buildCompanyRegistrationSelection,
  preferredBidNoticeAmountOptions,
} from "./company-registration-selection.ts";

test("representative registration omits a manually entered position", () => {
  assert.deepEqual(buildCompanyRegistrationSelection({
    positionName: "이사",
    preferredBidNoticeAmountRange: "FROM_100_MILLION_TO_500_MILLION",
    representative: true,
  }), {
    preferredBidNoticeAmountRange: "FROM_100_MILLION_TO_500_MILLION",
    representative: true,
  });
});

test("non-representative registration requires and normalizes a company position", () => {
  assert.equal(buildCompanyRegistrationSelection({
    positionName: "   ",
    preferredBidNoticeAmountRange: "ANY",
    representative: false,
  }), null);
  assert.deepEqual(buildCompanyRegistrationSelection({
    positionName: "  대리  ",
    preferredBidNoticeAmountRange: "ANY",
    representative: false,
  }), {
    positionName: "대리",
    preferredBidNoticeAmountRange: "ANY",
    representative: false,
  });
});

test("registration stays incomplete until representative and preferred range are selected", () => {
  assert.equal(buildCompanyRegistrationSelection({
    positionName: "대표자",
    preferredBidNoticeAmountRange: null,
    representative: true,
  }), null);
  assert.equal(buildCompanyRegistrationSelection({
    positionName: "사원",
    preferredBidNoticeAmountRange: "BELOW_100_MILLION",
    representative: null,
  }), null);
  assert.deepEqual(preferredBidNoticeAmountOptions.map(({ value }) => value), [
    "BELOW_100_MILLION",
    "FROM_100_MILLION_TO_500_MILLION",
    "FROM_500_MILLION_TO_1_BILLION",
    "FROM_1_BILLION_TO_5_BILLION",
    "AT_LEAST_5_BILLION",
    "ANY",
  ]);
});
