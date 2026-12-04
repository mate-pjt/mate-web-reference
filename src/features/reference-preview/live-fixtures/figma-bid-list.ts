import type { BidNoticeSummaryApiResponse } from "@/data/bids/api-types";

/**
 * Visible text/value fixtures transcribed from Figma frame 2048:58606.
 * Separate from the generic API interaction fixtures. Dates intentionally remain
 * the design's May 2026 values; this module does not change live expiry policies.
 */
export const mockFigmaBidListSource = {
  frameId: "2048:58606",
  totalElements: 2719,
  noticeName: "대전보건대학교 혁신지원사업 학과 환경개선공사(시스템에어컨설치공사)",
  bidNtceNo: "R25BK01252718",
  bidNtceOrd: "000",
  noticeAgencyName: "대전보건대학교",
  regionName: "대전광역시",
  industryName: "지반조성ㆍ포장공사업",
  noticePublishedAt: "2026-05-20T09:00:00+09:00",
  bidCloseAt: "2026-05-31T11:00:00+09:00",
  amount: 1_010_072_092_000,
} as const;

export const mockFigmaBidListHref = "/preview/live/bids?state=figma&bidTypes=CONSTRUCTION";

export function createFigmaBidSummaryRows(resultView = false): BidNoticeSummaryApiResponse[] {
  const source = mockFigmaBidListSource;
  const collection = {
    status: "SUCCEEDED", reasonCode: "COLLECTION_COMPLETED", freshness: "CURRENT",
    lastAttemptedAt: source.noticePublishedAt, lastSuccessfulAt: source.noticePublishedAt, sourceVersionAt: source.noticePublishedAt,
  } as const;
  return Array.from({ length: source.totalElements }, (_, index) => ({
    // Descending synthetic ids preserve the source's first three contract badges
    // under the actual list endpoint's id tie-breaker. They are fixture ids only.
    id: source.totalElements - index, bidNtceNo: source.bidNtceNo, bidNtceOrd: source.bidNtceOrd,
    noticeName: source.noticeName, bidType: "CONSTRUCTION", status: "NORMAL", progressState: resultView ? "RESULT_AVAILABLE" : "OPEN",
    noticePublishedAt: source.noticePublishedAt, bidQualificationRegistrationDeadlineAt: null,
    contractMethod: resultView ? "GENERAL" : index === 0 ? "PRIVATE" : index === 2 ? "LIMITED" : "GENERAL",
    noticeAgencyName: source.noticeAgencyName, demandAgencyName: null,
    bidBeginAt: null, bidCloseAt: source.bidCloseAt, openAt: resultView ? source.bidCloseAt : null,
    budgetAmount: null, estimatedPrice: source.amount, basePrice: source.amount,
    baseAmountPublicationStatus: "PUBLISHED", baseAmountCollectionState: collection,
    aValueAcquisitionStatus: "APPLICABILITY_UNKNOWN",
    lowerBoundRate: null, lowerBoundRateStatus: "NOT_PROVIDED",
    participationRegionStatus: "HAS_ROWS", participationRegionCount: 1,
    participationRegionCollectionState: collection, participationRegionDisplayName: source.regionName,
    participationRegions: [{ name: source.regionName, rawRegionName: source.regionName, mappingStatus: "MATCHED_EXACT" }],
    // The source contains the display name, not a master code. Do not invent one.
    representativeIndustry: { code: null, name: source.industryName, mappedToMaster: false, referenceStatus: "UNMAPPED", sources: ["NOTICE_API"] },
    industryCount: 1, licenseLimitStatus: "HAS_ROWS", licenseLimitCollectionState: collection,
    // Published synthetic results are required by the RESULT endpoint contract.
    // Visible values follow 2105:73460; AWARDED is a fixture state, not evidence
    // that Figma's "1순위 업체" is equivalent to a real final award.
    resultSummary: resultView ? {
      bidResultId: source.totalElements - index, rebidNo: "000", status: "AWARDED",
      plannedOpenAt: source.bidCloseAt, actualOpenAt: source.bidCloseAt,
      winnerName: "(주)파인엠이에스", successfulBidRate: 87.745,
      openingFirstPlace: { companyName: "(주)파인엠이에스", bidRate: 87.745 },
      successfulBidAmount: source.amount, participantCount: null,
    } : null,
    row: { kind: "CLASSIFICATION", bidClsfcNo: "1", knownClassificationCount: 1, baseAmount: source.amount },
  }));
}
