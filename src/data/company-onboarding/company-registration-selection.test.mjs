import assert from "node:assert/strict";
import test from "node:test";

import {
  buildCompanyRegistrationSelection,
  preferredBidNoticeAmountOptions,
} from "./company-registration-selection.ts";
import { registrationIndustries } from "./registration-industries.ts";

test("불러온 업종의 식별자와 순서를 유지하면서 주력만 맨 앞에 둔다", () => {
  const interior = { industryId: 11, code: "0037", name: "실내건축공사업" };
  const metal = { industryId: 22, code: "4991", name: "금속창호공사업" };
  const concrete = { industryId: 33, code: "9011", name: "철근콘크리트공사업" };
  const registeredIndustries = [interior, metal, concrete];
  const primaryIndustry = { code: " 4991 ", name: metal.name };
  const loaded = registrationIndustries({ registeredIndustries, primaryIndustry }, null);
  assert.equal(loaded.primaryIndustryCode, metal.code);
  assert.deepEqual(loaded.items, [metal, interior, concrete].map(item => ({ ...item, imported: true })));

  const fallback = registrationIndustries({ registeredIndustries, primaryIndustry: null }, null);
  assert.equal(fallback.primaryIndustryCode, interior.code);
  assert.deepEqual(fallback.items.map(item => item.code), ["0037", "4991", "9011"]);
});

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
