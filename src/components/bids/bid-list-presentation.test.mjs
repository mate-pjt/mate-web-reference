import assert from "node:assert/strict";
import test from "node:test";

import { presentPublicBidListRow } from "./bid-list-presentation.ts";

function row(overrides = {}) {
  return {
    rowKey: "81:CLASSIFICATION:2",
    id: 81,
    noticeNumber: "R26BK000081",
    noticeOrder: "000",
    noticeName: "테스트 공고",
    displayTitle: "테스트 공고 [2분류]",
    bidType: "GOODS",
    status: "NORMAL",
    progressState: "RESULT_AVAILABLE",
    noticePublishedAt: "2026-08-20T01:00:00Z",
    qualificationRegistrationDeadlineAt: null,
    contractMethod: "GENERAL",
    noticeAgencyName: "테스트 기관",
    demandAgencyName: null,
    bidBeginAt: null,
    bidCloseAt: "2026-08-24T01:00:00Z",
    openAt: "2026-08-25T01:00:00Z",
    budgetAmount: 900_000,
    estimatedPrice: 800_000,
    legacyBasePrice: null,
    baseAmountPublicationStatus: "PUBLISHED",
    aValueAcquisitionStatus: "NOT_APPLICABLE",
    lowerBoundRate: null,
    lowerBoundRateStatus: "NOT_PROVIDED",
    participationRegionStatus: "NO_ROWS",
    participationRegionCount: 0,
    participationRegionCollectionState: null,
    participationRegionDisplayName: null,
    participationRegions: [],
    representativeIndustry: null,
    industryCount: 0,
    licenseLimitStatus: "NO_ROWS",
    licenseLimitCollectionState: null,
    resultSummary: {
      bidResultId: 7,
      rebidNo: "000",
      status: "AWARDED",
      plannedOpenAt: "2026-08-26T02:00:00Z",
      actualOpenAt: "2026-08-27T03:00:00Z",
      winnerName: "낙찰 회사",
      successfulBidAmount: 712_345,
      successfulBidRate: 87.6543,
      participantCount: 12,
    },
    row: {
      kind: "CLASSIFICATION",
      bidClsfcNo: "2",
      knownClassificationCount: 3,
      baseAmount: 750_000,
    },
    ...overrides,
  };
}

test("first place remains distinct from the final award and handles missing values", () => {
  const shown = presentPublicBidListRow(row({ resultSummary: { ...row().resultSummary, openingFirstPlace: { companyName: "1순위 회사", bidRate: 88.1 } } }), "/bids");
  assert.equal(shown.firstPlaceName, "1순위 회사");
  assert.equal(shown.firstPlaceBidRate, "88.1%");
  assert.equal(shown.winnerName, "낙찰 회사");
  assert.equal(shown.successfulBidAmount, "712,345원");
  const missing = presentPublicBidListRow(row({ resultSummary: { ...row().resultSummary, openingFirstPlace: null } }), "/bids");
  assert.equal(missing.firstPlaceName, "-");
  assert.equal(missing.firstPlaceBidRate, "-");
});

test("RESULT opening date uses actual, planned, and notice date in that order", () => {
  assert.equal(
    presentPublicBidListRow(row(), "/bids?view=RESULT").resultOpenAt,
    "2026.08.27 12:00",
  );
  assert.equal(
    presentPublicBidListRow(row({
      resultSummary: { ...row().resultSummary, actualOpenAt: null },
    }), "/bids?view=RESULT").resultOpenAt,
    "2026.08.26 11:00",
  );
  assert.equal(
    presentPublicBidListRow(row({
      resultSummary: {
        ...row().resultSummary,
        actualOpenAt: null,
        plannedOpenAt: null,
      },
    }), "/bids?view=RESULT").resultOpenAt,
    "2026.08.25 10:00",
  );
});

test("RESULT renders Backend source values without calculating from notice amounts", () => {
  const presented = presentPublicBidListRow(row(), "/bids?view=RESULT");
  assert.equal(presented.successfulBidAmount, "712,345원");
  assert.equal(presented.successfulBidRate, "87.6543%");
  assert.equal(presented.winnerName, "낙찰 회사");
});

test("classification detail keeps its identity while NOTICE omits bidClsfcNo", () => {
  const classification = presentPublicBidListRow(row(), "/bids?view=ALL&page=2");
  assert.match(classification.detailHref, /bidClsfcNo=2/);
  assert.match(classification.detailHref, /returnTo=%2Fbids%3Fview%3DALL%26page%3D2/);

  const notice = presentPublicBidListRow(row({
    rowKey: "81:NOTICE",
    displayTitle: "테스트 공고",
    row: {
      kind: "NOTICE",
      bidClsfcNo: null,
      knownClassificationCount: 0,
      baseAmount: null,
    },
  }), "/bids");
  assert.doesNotMatch(notice.detailHref, /bidClsfcNo/);
});

test("empty region and industry facts are shown only when Backend confirmed NO_ROWS", () => {
  const confirmed = presentPublicBidListRow(row(), "/bids");
  assert.equal(confirmed.region, "지역 제한 없음");
  assert.equal(confirmed.industry, "업종 제한 없음");

  const unknown = presentPublicBidListRow(row({
    participationRegionStatus: "UNKNOWN",
    licenseLimitStatus: "UNKNOWN",
  }), "/bids");
  assert.equal(unknown.region, "-");
  assert.equal(unknown.industry, "-");

  const processing = presentPublicBidListRow(row({
    participationRegionStatus: "UNKNOWN",
    participationRegionCollectionState: {
      status: "PROCESSING",
      reasonCode: "SOURCE_PROCESSING",
      freshness: "NO_SUCCESS",
      lastAttemptedAt: null,
      lastSuccessfulAt: null,
      sourceVersionAt: null,
    },
    licenseLimitStatus: "FETCH_FAILED",
  }), "/bids");
  assert.equal(processing.region, "-");
  assert.equal(processing.industry, "-");
});

test("confirmed values remain visible without exposing the current collection state", () => {
  const processing = presentPublicBidListRow(row({
    participationRegionStatus: "NO_ROWS",
    participationRegionCollectionState: {
      status: "PROCESSING",
      reasonCode: "SOURCE_PROCESSING",
      freshness: "HAS_SUCCESS",
      lastAttemptedAt: null,
      lastSuccessfulAt: "2026-08-20T01:00:00Z",
      sourceVersionAt: null,
    },
    representativeIndustry: { code: "0037", name: "소프트웨어사업자" },
    industryCount: 1,
    licenseLimitCollectionState: {
      status: "FAILED",
      reasonCode: "SOURCE_FAILED",
      freshness: "HAS_SUCCESS",
      lastAttemptedAt: null,
      lastSuccessfulAt: "2026-08-20T01:00:00Z",
      sourceVersionAt: null,
    },
  }), "/bids");

  assert.equal(processing.region, "지역 제한 없음");
  assert.equal(processing.industry, "소프트웨어사업자");
});

test("RESULT shows the Backend result state when a winner is not available", () => {
  const pending = presentPublicBidListRow(row({
    resultSummary: {
      ...row().resultSummary,
      status: "AWARD_PENDING",
      winnerName: null,
    },
  }), "/bids?view=RESULT");
  assert.equal(pending.winnerName, "낙찰자 결정 중");
});

test("취소된 공고만 취소로 표시한다", () => {
  assert.equal(presentPublicBidListRow(row({ status: "CANCELLED", progressState: "CANCELLED", resultSummary: null }), "/bids").cancelled, true);
  assert.equal(presentPublicBidListRow(row(), "/bids").cancelled, false);
});
