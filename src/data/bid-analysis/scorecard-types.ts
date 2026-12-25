import type { BidAmountPosition } from "./opening-types";

/** 개찰 전 자료로 만든 AI 투찰가를 지난 석 달과 이번 달의 실제 개찰에 넣어 채점한 결과다. */
export type ForecastScorecard = {
  /** 아직 채점한 개찰이 없으면 null이다. */
  readonly summary: ScorecardSummary | null;
  readonly byType: readonly ScorecardByType[];
  /** 오래된 달부터 */
  readonly byMonth: readonly ScorecardByMonth[];
  readonly byWeek: readonly ScorecardByWeek[];
  readonly calibration: readonly ScorecardCalibration[];
  readonly recent: readonly ScorecardOpening[];
};

export type ScorecardSummary = {
  readonly from: string;
  readonly to: string;
  readonly openingCount: number;
  /** 개찰이 끝난 뒤에 예측한 개찰 수. 그 주가 시작하기 전까지의 자료만 썼다. */
  readonly backtestOpeningCount: number;
  /** AI 투찰가의 1순위 확률을 모두 더한 값과, 참여 업체 평균의 같은 값 */
  readonly expectedFirstPlaceCount: number;
  readonly averageFirstPlaceCount: number;
  readonly averageMultiple: number;
  /** 이번 추첨에서 혼자 1순위였을 개찰 수. 유찰된 개찰은 결과 자료에 없어 확률로 센 횟수보다 적게 나오는 편이다. */
  readonly firstPlaceCount: number;
  /** 실제 1순위 업체들이 넣은 금액의 평균 대비 배율. 1순위가 나온 개찰이 없으면 null이다. */
  readonly actualFirstPlaceMultiple: number | null;
  /** 참여 업체 수 예측이 보통 몇 배 빗나갔는지와, 예상 범위에 들어온 비율(0~1) */
  readonly companyCountErrorRatio: number;
  readonly companyCountCoverage: number;
};

export type ScorecardByType = {
  readonly bidType: "CONSTRUCTION" | "SERVICE" | "GOODS";
  readonly openingCount: number;
  readonly averageMultiple: number;
  readonly belowMinimumShare: number;
  readonly topTenShare: number;
};

export type ScorecardByMonth = {
  /** 예: 2026-12 */
  readonly month: string;
  readonly openingCount: number;
  readonly averageMultiple: number;
  /** 1순위가 나온 개찰 가운데 AI 투찰가의 1순위 확률이 실제 1순위 업체의 확률보다 높았던 비율(0~1). 1순위가 나온 개찰이 없으면 null이다. */
  readonly betterThanFirstPlaceShare: number | null;
  readonly belowMinimumShare: number;
  readonly topTenShare: number;
};

export type ScorecardByWeek = { readonly weekStart: string; readonly openingCount: number; readonly averageMultiple: number };
/** 예측한 1순위 확률이 비슷한 공고끼리 묶어, 예측대로 1순위가 나왔는지 본다. */
export type ScorecardCalibration = {
  readonly fromProbability: number;
  readonly toProbability: number | null;
  readonly openingCount: number;
  readonly predictedCount: number;
  /** 개찰이 끝난 뒤 실제 투찰 금액으로 다시 구한 1순위 확률의 합. 예측이 맞았는지는 이 값과 견준다. */
  readonly expectedCount: number;
  readonly actualCount: number;
};

export type ScorecardOpening = {
  readonly bidNoticeId: number;
  readonly openedOn: string;
  readonly noticeName: string;
  readonly companyCount: number;
  readonly forecastRate: number;
  readonly forecastAmount: number;
  readonly plannedPriceRate: number;
  readonly position: BidAmountPosition;
  readonly openingRank: number | null;
  readonly sameAmountCompanyCount: number;
  readonly averageMultiple: number;
};
