import type { PublicBidDetailApiResponse } from "@/data/bids/detail-api-types";

/** Values visible in Figma 2181:69353, 2196:17153 and 2196:21663.
 * Only used inside the explicit detail-source mock scenario. Unsupported source
 * fields (qualification body, department, contract form) are not invented.
 */
export function withFigmaDetailValues(source: PublicBidDetailApiResponse): PublicBidDetailApiResponse {
  const collected = {
    ...source.amount.baseAmountCollectionState,
    lastAttemptedAt: "2026-05-28T19:24:00+09:00",
    lastSuccessfulAt: "2026-05-28T19:24:00+09:00",
    sourceVersionAt: "2026-05-28T00:00:00+09:00",
  };
  return {
    ...source,
    sourceKey: { bidNtceNo: "R25BK01252718", bidNtceOrd: "000" },
    header: {
      ...source.header,
      noticeName: source.header.bidType === "CONSTRUCTION"
        ? "2026년 시내버스 운수업체 회계감사 및 운송원가 산정 연구용역"
        : "2026년 낙동강 어린이 수상안전교육장 운영․관리 용역",
      status: "NORMAL", noticeChangedAt: "2026-05-28T00:00:00+09:00", changeReason: null, referenceNumber: null,
    },
    amount: {
      ...source.amount,
      basePrice: 1_000_000_000, estimatedPrice: 1_000_000_000, budgetAmount: 1_000_000_000,
      vatAmount: null, projectAmount: null, projectAmountAvailability: "SOURCE_NOT_PROVIDED",
      lowerBoundRate: 89.745, priceDecisionMethod: "복수예가 (15개중 2개)",
      pureConstructionCost: null, pureConstructionCostAvailability: "SOURCE_NOT_PROVIDED",
      baseAmountCollectionState: collected, aValueCollectionState: collected,
    },
    schedule: {
      noticePublishedAt: "2026-05-26T10:00:00+09:00", bidBeginAt: null,
      bidCloseAt: "2026-06-01T10:00:00+09:00", openAt: "2026-06-01T10:00:00+09:00",
      bidQualificationRegistrationDeadlineAt: null,
    },
    procedure: {
      ...source.procedure, contractMethod: "PRIVATE", successfulBidMethod: "소액수의견적",
      successfulBidMethodStandard: "(2인 이상 견적 제출)", bidSecurityCreditorName: null,
    },
    eligibility: {
      ...source.eligibility,
      industries: [{ code: null, name: "학술 ∙ 연구용역", mappedToMaster: false, referenceStatus: "UNMAPPED", sources: ["NOTICE_API"] }],
      participationRegionDisplayName: "부산광역시",
      participationRegions: [{ name: "부산광역시", rawRegionName: "부산광역시", mappingStatus: "MATCHED_EXACT" }],
      licenseLimitCollectionState: collected, participationRegionCollectionState: collected,
    },
    agencies: {
      noticeAgency: { name: "한국어촌어항공단", officerName: "조용희", officerPhone: "02-609-80733", officerEmail: "cyh@fipa.or.kr" },
      demandAgency: { name: "한국어촌어항공단", officerEmail: null }, orderingRegionName: "부산광역시",
    },
  };
}
