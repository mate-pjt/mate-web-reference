import assert from "node:assert/strict";
import test from "node:test";

import {
  BidApiMappingError,
  mapIndustrySearchResponse,
  mapPublicBidListResponse,
  mapRegionMetadataResponse,
} from "./api-mapper.ts";

function item(row, overrides = {}) {
  return {
    id: 41,
    bidNtceNo: "R26BK000041",
    bidNtceOrd: "00",
    noticeName: "환경개선 구매",
    bidType: "GOODS",
    status: "NORMAL",
    progressState: "OPEN",
    noticePublishedAt: "2026-08-26T09:00:00+09:00",
    bidQualificationRegistrationDeadlineAt: null,
    contractMethod: "LIMITED",
    noticeAgencyName: "조달청",
    demandAgencyName: null,
    bidBeginAt: "2026-08-26T10:00:00+09:00",
    bidCloseAt: "2026-08-30T10:00:00+09:00",
    openAt: null,
    budgetAmount: 400000000,
    estimatedPrice: 350000000,
    basePrice: null,
    baseAmountPublicationStatus: "PUBLISHED",
    aValueAcquisitionStatus: "NOT_APPLICABLE",
    lowerBoundRate: 87.745,
    lowerBoundRateStatus: "PROVIDED",
    participationRegionStatus: "HAS_ROWS",
    participationRegionCount: 1,
    participationRegionCollectionState: {
      status: "SUCCEEDED",
      reasonCode: "COLLECTION_COMPLETED",
      freshness: "CURRENT",
      lastAttemptedAt: "2026-08-26T09:00:00+09:00",
      lastSuccessfulAt: "2026-08-26T09:00:00+09:00",
      sourceVersionAt: "2026-08-26T08:00:00+09:00",
    },
    participationRegionDisplayName: "충청남도 외 1개",
    participationRegions: [{
      name: "충청남도",
      rawRegionName: "충청남도",
      mappingStatus: "MATCHED_EXACT",
    }],
    representativeIndustry: {
      code: "0037",
      name: "전기공사업",
      mappedToMaster: true,
      referenceStatus: "ACTIVE",
      sources: ["NOTICE_API", "INDUSTRY_MASTER"],
    },
    industryCount: 2,
    licenseLimitStatus: "HAS_ROWS",
    licenseLimitCollectionState: {
      status: "SUCCEEDED",
      reasonCode: "COLLECTION_COMPLETED",
      freshness: "CURRENT",
      lastAttemptedAt: "2026-08-26T09:00:00+09:00",
      lastSuccessfulAt: "2026-08-26T09:00:00+09:00",
      sourceVersionAt: "2026-08-26T08:00:00+09:00",
    },
    resultSummary: {
      bidResultId: 9,
      rebidNo: "00",
      status: "NOT_PUBLISHED",
      plannedOpenAt: "2026-08-30T11:00:00+09:00",
      actualOpenAt: null,
      winnerName: null,
      successfulBidAmount: null,
      successfulBidRate: null,
      participantCount: null,
    },
    row,
    ...overrides,
  };
}

function page(items) {
  return {
    items,
    page: 0,
    size: 10,
    totalElements: items.length,
    totalPages: 1,
    hasNext: false,
  };
}

test("preserves notice facts and applies the Admin title rule only to 2+ classifications", () => {
  const mapped = mapPublicBidListResponse(page([
    item({ kind: "NOTICE", bidClsfcNo: null, knownClassificationCount: 0, baseAmount: null }, { id: 1 }),
    item({ kind: "CLASSIFICATION", bidClsfcNo: "7", knownClassificationCount: 1, baseAmount: 700 }, { id: 2 }),
    item({ kind: "CLASSIFICATION", bidClsfcNo: "10", knownClassificationCount: 3, baseAmount: 1000 }, { id: 3 }),
  ]), "ALL");

  assert.equal(mapped.page, 1);
  assert.equal(mapped.items[0].displayTitle, "환경개선 구매");
  assert.equal(mapped.items[1].displayTitle, "환경개선 구매");
  assert.equal(mapped.items[2].displayTitle, "환경개선 구매 [10분류]");
  assert.equal(mapped.items[2].rowKey, "3:CLASSIFICATION:10");
  assert.equal(mapped.items[2].row.baseAmount, 1000);
  assert.equal(mapped.items[2].estimatedPrice, 350000000);
  assert.equal(mapped.items[2].participationRegionStatus, "HAS_ROWS");
  assert.equal(mapped.items[2].participationRegionCount, 1);
  assert.equal(mapped.items[2].licenseLimitCollectionState.freshness, "CURRENT");
  assert.equal(mapped.items[2].representativeIndustry.code, "0037");
  assert.equal(mapped.items[2].resultSummary.successfulBidAmount, null);
});

test("RESULT requires a published result and preserves its actual source values", () => {
  const published = item(
    { kind: "CLASSIFICATION", bidClsfcNo: "2", knownClassificationCount: 2, baseAmount: 1000 },
    {
      openAt: "2026-08-30T11:00:00+09:00",
      resultSummary: {
        bidResultId: 91,
        rebidNo: "01",
        status: "AWARDED",
        plannedOpenAt: "2026-08-30T11:00:00+09:00",
        actualOpenAt: "2026-08-30T11:07:00+09:00",
        winnerName: "주식회사 메이트",
        openingFirstPlace: { companyName: "1순위 회사", bidRate: null },
        successfulBidAmount: 123456789,
        successfulBidRate: 87.4321,
        participantCount: 17,
      },
    },
  );

  const mapped = mapPublicBidListResponse(page([published]), "RESULT");
  assert.equal(mapped.items[0].resultSummary.actualOpenAt, "2026-08-30T11:07:00+09:00");
  assert.equal(mapped.items[0].resultSummary.plannedOpenAt, "2026-08-30T11:00:00+09:00");
  assert.equal(mapped.items[0].resultSummary.successfulBidAmount, 123456789);
  assert.equal(mapped.items[0].resultSummary.successfulBidRate, 87.4321);
  assert.deepEqual(mapped.items[0].resultSummary.openingFirstPlace, { companyName: "1순위 회사", bidRate: null });
  const noFirst = { ...published, resultSummary: { ...published.resultSummary, openingFirstPlace: null } };
  assert.equal(mapPublicBidListResponse(page([noFirst]), "RESULT").items[0].resultSummary.openingFirstPlace, null);

  assert.throws(
    () => mapPublicBidListResponse(page([item(published.row, { resultSummary: null })]), "RESULT"),
    /published result/,
  );
  assert.throws(
    () => mapPublicBidListResponse(page([item(published.row)]), "RESULT"),
    /published result/,
  );
});

test("requires a valid classification row for an active view", () => {
  assert.throws(
    () => mapPublicBidListResponse(page([item(null)]), "ALL"),
    BidApiMappingError,
  );
  assert.throws(
    () => mapPublicBidListResponse(page([item({ kind: "CLASSIFICATION", bidClsfcNo: null, knownClassificationCount: 2, baseAmount: 1 })]), "CLOSING_SOON"),
    /requires bidClsfcNo/,
  );
  assert.throws(
    () => mapPublicBidListResponse(page([item({ kind: "NOTICE", bidClsfcNo: null, knownClassificationCount: 1, baseAmount: null })]), "ALL"),
    /NOTICE must have knownClassificationCount 0/,
  );
});

test("keeps classification 1, 2, and 10 as distinct rows for the same notice", () => {
  const mapped = mapPublicBidListResponse(page([
    item({ kind: "CLASSIFICATION", bidClsfcNo: "1", knownClassificationCount: 3, baseAmount: 100 }),
    item({ kind: "CLASSIFICATION", bidClsfcNo: "2", knownClassificationCount: 3, baseAmount: 200 }),
    item({ kind: "CLASSIFICATION", bidClsfcNo: "10", knownClassificationCount: 3, baseAmount: 1000 }),
  ]), "ALL");

  assert.deepEqual(mapped.items.map(({ rowKey }) => rowKey), [
    "41:CLASSIFICATION:1",
    "41:CLASSIFICATION:2",
    "41:CLASSIFICATION:10",
  ]);
  assert.deepEqual(mapped.items.map(({ displayTitle }) => displayTitle), [
    "환경개선 구매 [1분류]",
    "환경개선 구매 [2분류]",
    "환경개선 구매 [10분류]",
  ]);
});

test("maps region and industry wrappers independently", () => {
  const regions = mapRegionMetadataResponse({
    items: [{ code: "30", name: "대전광역시", fullName: "대전광역시", parentCode: null, depth: 1 }],
  });
  const industries = mapIndustrySearchResponse({
    items: [{ code: "0037", name: "전기공사업", classificationCode: "04", classificationName: "전기", categoryCodes: ["ELECTRIC_COMM_FIRE"] }],
    totalCount: 1,
  });

  assert.deepEqual(regions[0], {
    code: "30",
    name: "대전광역시",
    fullName: "대전광역시",
    parentCode: null,
    depth: 1,
  });
  assert.equal(industries[0].code, "0037");
  assert.throws(() => mapRegionMetadataResponse([{ code: "30" }]), /payload/);
  assert.throws(() => mapIndustrySearchResponse({ items: [], totalCount: 1 }), /totalCount/);
});
