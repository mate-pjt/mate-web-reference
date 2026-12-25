import type { BidAmountPosition } from "./opening-types";

export type AnalysisMonths = 3 | 6 | 12;
export type AnalysisBidType = "ALL" | "CONSTRUCTION" | "SERVICE" | "GOODS";

/** 여러 개찰을 모아 한 업체의 투찰을 평가한 결과다. 횟수의 기대값은 개찰마다의 1순위 확률을 더한 값이다. */
export type BidPerformance = {
  /** 우리 회사 성적을 볼 때, 계정에 등록한 회사가 없으면 null이다. */
  readonly bidder: { readonly companyName: string; readonly mainRegion: string | null } | null;
  readonly from: string;
  readonly to: string;
  readonly summary: PerformanceSummary | null;
  /** 예정가격이 나올 수 있는 구간과 이 업체가 투찰한 구간이 끊기지 않고 이어진다. 97% 미만과 103% 이상의 투찰은 rateBands에만 있다. */
  readonly rateZones: readonly PerformanceRateZone[];
  readonly rateBands: readonly PerformanceRateBand[];
  readonly history: readonly PerformanceHistoryPoint[];
  readonly agencies: readonly PerformanceAgency[];
  readonly rivals: readonly PerformanceRival[];
};

export type PerformanceSummary = {
  readonly openingCount: number;
  /** 예비가격이나 A값 미공개처럼 다시 계산할 수 없어서 뺀 투찰 수 */
  readonly excludedOpeningCount: number;
  readonly firstPlaceCount: number;
  /** 넣은 금액의 1순위 확률을 모두 더한 값 */
  readonly expectedFirstPlaceCount: number;
  /** 같은 개찰에 참여한 업체가 1순위를 똑같이 나눠 가진다고 볼 때의 값 */
  readonly averageFirstPlaceCount: number;
  readonly averageMultiple: number;
  readonly belowMinimumCount: number;
  readonly medianCompanyCount: number;
  /** 같은 개찰에 AI 투찰가를 넣었다면. 개찰 전 자료로 만든 예측만 센다. bidderExpectedFirstPlaceCount는 이 업체의 금액을 같은 개찰에서만 센 값이다. */
  readonly forecast: { readonly openingCount: number; readonly expectedFirstPlaceCount: number; readonly averageMultiple: number; readonly bidderExpectedFirstPlaceCount: number } | null;
};

export type PerformanceRateZone = { readonly fromRate: number; readonly plannedPriceShare: number; readonly bidShare: number };

export type PerformanceRateBand = {
  /** 구간의 양 끝(%). 맨 아래 구간은 시작이, 맨 위 구간은 끝이 null이다. */
  readonly fromRate: number | null;
  readonly toRate: number | null;
  readonly bidCount: number;
  /** 같은 개찰에 참여한 모든 업체가 이 구간에 넣은 비율 */
  readonly companyShare: number;
  readonly averageMultiple: number | null;
  readonly belowMinimumCount: number;
};

export type PerformanceHistoryPoint = {
  readonly bidNoticeId: number;
  readonly openedOn: string;
  readonly noticeName: string;
  readonly plannedPriceRate: number;
  readonly bidRate: number;
  readonly position: BidAmountPosition;
  readonly openingRank: number | null;
  /** 같은 개찰에 AI 투찰가를 넣었을 때의 자리. 개찰 전 자료로 만든 예측이 없으면 null이다. */
  readonly forecast: { readonly rate: number; readonly position: BidAmountPosition; readonly openingRank: number | null; readonly sameAmountCompanyCount: number } | null;
};

export type PerformanceAgency = { readonly agencyId: number; readonly agencyName: string; readonly bidCount: number; readonly firstPlaceCount: number; readonly averageMultiple: number };

export type PerformanceRival = {
  readonly bidderId: number;
  readonly companyName: string;
  readonly metCount: number;
  /** 두 업체 가운데 우리가 1순위에 더 가까웠던 개찰 수 */
  readonly aheadCount: number;
};

export type PerformanceOpening = PerformanceHistoryPoint & {
  readonly agencyName: string;
  readonly companyCount: number;
  /** 개찰 결과에서 이 업체의 금액을 찾지 못하거나, 계산한 뒤에 금액이 바뀌어 다시 계산하기 전이면 null이다. */
  readonly bidAmount: number | null;
  readonly belowMinimumOrder: number | null;
  readonly firstPlaceProbability: number;
  readonly averageMultiple: number;
};

export type BidderSummary = { readonly bidderId: number; readonly companyName: string; readonly mainRegion: string | null; readonly bidCount: number };

export type BidderRanking = {
  readonly from: string;
  readonly to: string;
  /** 순위에 들기 위한 최소 투찰 수 */
  readonly minimumBidCount: number;
  readonly bidders: readonly RankedBidder[];
};

export type RankedBidder = BidderSummary & {
  readonly rank: number;
  readonly averageMultiple: number;
  readonly expectedFirstPlaceCount: number;
  readonly averageFirstPlaceCount: number;
  readonly firstPlaceCount: number;
};
