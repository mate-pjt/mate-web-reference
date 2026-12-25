/** 예비가격 15개 중 4개를 뽑는 방법의 수 */
export const COMBINATION_COUNT = 1365;

/** 개찰 분석 API의 응답이다. 금액은 원, 비율은 %, 확률은 0~1이다. */
export type BidAmountPosition = "ELIGIBLE" | "BELOW_MINIMUM" | "ABOVE_PLANNED_PRICE";

export type OpeningCompany = {
  readonly openingRank: number | null;
  readonly companyName: string | null;
  readonly ceoName: string | null;
  readonly bidAmount: number;
  readonly bidRate: number;
  readonly position: BidAmountPosition;
  /** 하한선에 못 미친 업체 중 하한선에 가까운 순서. 1부터 센다. */
  readonly belowMinimumOrder: number | null;
  /** 1,365가지 추첨 중 이 금액이 1순위가 되는 수 */
  readonly combinationCount: number;
  readonly sameAmountCompanyCount: number;
  readonly firstPlaceProbability: number;
  readonly averageMultiple: number;
  readonly resultRemark: string | null;
};

/** 사정률 0.1%p 구간마다 예정가격이 나오는 조합, 투찰한 업체, 1순위가 되는 조합의 수 */
export type OpeningRateZone = { readonly fromRate: number; readonly plannedPriceCombinationCount: number; readonly companyCount: number; readonly firstPlaceCombinationCount: number };

export type OpeningCompetition = {
  readonly baseAmount: number;
  readonly plannedPrice: number;
  readonly plannedPriceRate: number;
  readonly lowerLimitRate: number;
  readonly aValue: number;
  readonly minimumAmount: number;
  readonly minimumAmountBasis: "LOWER_LIMIT" | "PURE_CONSTRUCTION_COST";
  readonly lowerLimitAmount: number;
  readonly constructionCostAmount: number | null;
  readonly companyCount: number;
  readonly belowMinimumCompanyCount: number;
  readonly firstPlace: OpeningCompany | null;
  readonly mostFavorable: OpeningCompany;
  readonly rateZones: readonly OpeningRateZone[];
  readonly companyCountBelowZones: number;
  readonly companyCountAboveZones: number;
};

export type OpeningAnalysisStatus =
  "AVAILABLE" | "RESERVE_PRICE_MISSING" | "PARTICIPANT_MISSING" | "LOWER_LIMIT_MISSING" | "A_VALUE_UNKNOWN" | "RESULT_MISMATCH";

export type OpeningSummary = { readonly status: OpeningAnalysisStatus; readonly competition: OpeningCompetition | null };
