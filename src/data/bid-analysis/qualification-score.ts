/** 적격심사 기준서에서 읽는 값이다. */
export type QualificationScore = {
  /** 낙찰되려면 넘어야 하는 종합 점수. 공사는 보통 95점이다. */
  readonly passScore: number;
  /** 입찰가격 평가 배점. 예: 별표4는 70점 */
  readonly priceScore: number;
  /** 가격 산식에서 기준 비율과의 차이에 곱하는 수. 예: 별표4는 4 */
  readonly coefficient: number;
  /** 가격 산식이 투찰률과 견주는 비율(%). 공사는 90이고, 용역과 물품에는 88을 쓰는 기준도 많다. */
  readonly baseRate: number;
  /** 수행능력처럼 가격이 아닌 항목에서 받을 점수 */
  readonly otherScore: number;
};

export type QualificationStandard = Omit<QualificationScore, "otherScore"> & {
  readonly key: string;
  readonly label: string;
  /** 이 기준을 쓰는 추정가격의 위쪽 끝(원). 이 금액부터는 다음 기준이다. */
  readonly below: number;
};

/** 조달청 시설공사 적격심사 세부기준의 추정가격별 가격 배점과 계수다. 전기·통신처럼 다른 별표를 쓰는 공사는 직접 입력한다. */
export const constructionStandards: readonly QualificationStandard[] = [
  { key: "under-300m", label: "3억 원 미만", passScore: 95, priceScore: 90, coefficient: 20, baseRate: 90, below: 300_000_000 },
  { key: "300m-1b", label: "3억~10억 원", passScore: 95, priceScore: 80, coefficient: 20, baseRate: 90, below: 1_000_000_000 },
  { key: "1b-5b", label: "10억~50억 원", passScore: 95, priceScore: 70, coefficient: 4, baseRate: 90, below: 5_000_000_000 },
  { key: "5b-10b", label: "50억~100억 원", passScore: 95, priceScore: 50, coefficient: 2, baseRate: 90, below: 10_000_000_000 },
];

/** 가격에서 꼭 받아야 하는 점수다. 다른 항목 점수로 이미 통과하면 0이다. */
export function requiredPriceScore({ passScore, otherScore }: QualificationScore): number {
  return Math.max(passScore - otherScore, 0);
}

/** 투찰률을 구할 수 없는 이유다. 뒤의 둘은 값은 맞지만 통과에 필요한 가장 낮은 투찰률이 없는 경우다. */
export type BidRateProblem = "INVALID_COEFFICIENT" | "INVALID_BASE_RATE" | "CANNOT_PASS" | "NO_LIMIT";

/**
 * 가격이 아닌 점수를 알 때 통과에 필요한 가장 낮은 투찰률(%)을 구한다. 구할 수 없으면 그 이유를 돌려준다.
 *
 * 산식은 `배점 − 계수 × |기준 비율 − 투찰률|`이고, 투찰률은 소수점 다섯째 자리에서 반올림하므로 0.005%p만큼 더 낮아도 통과한다.
 */
export function requiredBidRate(score: QualificationScore): number | BidRateProblem {
  if (score.coefficient <= 0) return "INVALID_COEFFICIENT";
  if (score.baseRate <= 0 || score.baseRate > 100) return "INVALID_BASE_RATE";
  const allowedLoss = score.priceScore - requiredPriceScore(score);
  if (allowedLoss < 0) return "CANNOT_PASS";
  const rate = Math.round((score.baseRate - allowedLoss / score.coefficient - 0.005) * 100_000) / 100_000;
  return rate > 0 ? rate : "NO_LIMIT";
}
