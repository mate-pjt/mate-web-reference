/** 분석할 개찰이 있는 발주기관이다. */
export type AgencySummary = {
  readonly agencyId: number;
  readonly agencyName: string;
  readonly openingCount: number;
  readonly medianCompanyCount: number;
  /** 예정가격 사정률의 평균(%) */
  readonly averageRate: number;
};

export type AgencyAnalysis = {
  readonly agencyId: number;
  readonly agencyName: string;
  readonly from: string;
  readonly to: string;
  /** 이 기간에 분석할 개찰이 없으면 null이다. */
  readonly summary: AgencyAnalysisSummary | null;
  /** 예정가격이 나올 수 있는 구간만 온다. 예비가격 범위를 아는 개찰이 없으면 비어 있다. */
  readonly zones: readonly AgencyRateZone[];
  readonly history: readonly AgencyOpening[];
  readonly months: readonly AgencyMonth[];
  readonly numbers: readonly AgencyDrawnNumber[];
  readonly regulars: readonly AgencyRegular[];
  readonly gaps: readonly AgencyGap[];
};

export type AgencyAnalysisSummary = {
  readonly openingCount: number;
  readonly medianCompanyCount: number;
  readonly averageRate: number;
  readonly medianRate: number;
  /** 최근 20건의 예정가격 사정률 평균. 20건이 안 되면 null이다. */
  readonly recentAverageRate: number | null;
  /** 가장 많이 쓴 예비가격 범위(±%). 범위를 아는 개찰이 없으면 null이다. */
  readonly reservePriceRange: 2 | 3 | null;
  /** 예정가격이 추첨 확률대로 나왔는지. 업체가 많이 참여한 개찰이 적으면 판단하지 않는다. */
  readonly drawVerdict: "AS_EXPECTED" | "UNUSUAL" | "TOO_FEW";
  /** 참여 가운데 이 기간에 이 기관에 처음 투찰한 업체의 비율(0~1) */
  readonly newcomerShare: number;
  /** 1순위 가운데 두 번 이상 1순위가 된 업체가 가져간 비율(0~1) */
  readonly repeatedWinnerShare: number;
};

export type AgencyRateZone = {
  readonly fromRate: number;
  readonly openingCount: number;
  /** 추첨 확률대로라면 이 구간에 나올 비율(0~1) */
  readonly expectedShare: number;
  /** 모든 투찰 중 이 구간에 넣은 비율(0~1). 다 더해 1이 안 되면 나머지는 예정가격이 나올 수 없는 구간에 넣은 투찰이다. */
  readonly companyShare: number;
};

export type AgencyOpening = {
  readonly bidNoticeId: number;
  readonly openedOn: string;
  readonly noticeName: string;
  readonly plannedPriceRate: number;
  readonly firstPlaceRate: number | null;
  readonly companyCount: number;
};

export type AgencyMonth = { readonly month: string; readonly openingCount: number; readonly averageRate: number; readonly lowestRate: number; readonly highestRate: number; readonly medianCompanyCount: number };
export type AgencyDrawnNumber = { readonly number: number; readonly drawnCount: number };
export type AgencyRegular = { readonly bidderId: number; readonly companyName: string; readonly bidCount: number; readonly firstPlaceCount: number; readonly averageMultiple: number };
/** 참여 업체 수에 따라 1순위가 하한선에 얼마나 붙었는지. 간격은 사정률(%p)이다. */
export type AgencyGap = { readonly fromCompanyCount: number; readonly toCompanyCount: number | null; readonly openingCount: number; readonly medianGap: number };
