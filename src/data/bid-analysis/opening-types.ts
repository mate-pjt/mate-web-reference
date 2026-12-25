/** 개찰 분석 API의 응답이다. 금액은 원, 비율은 %, 확률은 0~1이다. */
export type BidAmountPosition = "ELIGIBLE" | "BELOW_MINIMUM" | "ABOVE_PLANNED_PRICE";

export type OpeningCompany = {
  readonly openingRank: number | null;
  /** 투찰 성적을 볼 때 쓰는 업체 ID. 아직 성적을 모으지 않은 업체면 null이다. */
  readonly bidderId: number | null;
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

export type OpeningReservePrice = {
  readonly number: number;
  readonly price: number;
  readonly rate: number;
  readonly isDrawn: boolean;
  /** 투찰한 업체들이 이 번호를 고른 횟수 */
  readonly drawCount: number | null;
};

export type OpeningDraw = {
  readonly reservePrices: readonly OpeningReservePrice[];
  readonly averageRate: number;
  /** 실제보다 낮은 예정가격이 나오는 조합 수와 똑같은 예정가격이 나오는 조합 수 */
  readonly lowerCombinationCount: number;
  readonly sameCombinationCount: number;
  readonly lowestRate: number;
  readonly highestRate: number;
};

export type OpeningAnalysisStatus =
  "AVAILABLE" | "RESERVE_PRICE_MISSING" | "PARTICIPANT_MISSING" | "LOWER_LIMIT_MISSING" | "A_VALUE_UNKNOWN" | "RESULT_MISMATCH";

export type OpeningSummary = {
  readonly status: OpeningAnalysisStatus;
  readonly competition: OpeningCompetition | null;
  readonly draw: OpeningDraw | null;
};

/** 추첨으로 나올 수 있는 예정가격 하나와, 그 가격이 뽑혔을 때의 탈락선과 1순위 */
export type OpeningPlannedPrice = {
  readonly price: number;
  readonly rate: number;
  readonly combinationCount: number;
  readonly isActual: boolean;
  readonly minimumAmount: number;
  readonly firstPlaceAmount: number | null;
  /** 1순위 금액을 낸 업체 수. 2 이상이면 추첨으로 한 곳을 고르므로 업체명이 없다. */
  readonly firstPlaceCompanyCount: number;
  readonly firstPlaceCompanyName: string | null;
};

/** 사정률 구간 하나를 낮은 금액부터 늘어놓은 줄. 예정가격 후보와 업체 중 하나만 있다. */
export type OpeningLadderRow = { readonly plannedPrice: OpeningPlannedPrice | null; readonly company: OpeningCompany | null };

/** 회사가 없거나 이 개찰에서 가격으로 겨루지 않았으면 company가 null이다. */
export type MyCompanyOpening = { readonly company: OpeningCompany | null };

export type BidAmountOutcome = {
  readonly bidAmount: number;
  readonly bidRate: number;
  readonly position: BidAmountPosition;
  readonly expectedRank: number | null;
  readonly belowMinimumOrder: number | null;
  readonly combinationCount: number;
  readonly sameAmountCompanyCount: number;
  readonly firstPlaceProbability: number;
  readonly averageMultiple: number;
};
