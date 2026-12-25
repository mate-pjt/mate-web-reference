import type { ReservePriceRange } from "./reserve-price-draw";

/** 투찰금액을 계산할 때 공고에서 가져오는 값이다. 공고에 없는 값은 null이고, 계산기에서 직접 넣을 수 있다. */
export type BidPriceConditions = {
  readonly businessType: "CONSTRUCTION" | "SERVICE" | "GOODS";
  readonly baseAmount: number | null;
  readonly estimatedPrice: number | null;
  /** 낙찰하한율(%) */
  readonly lowerLimitRate: number | null;
  /** 국민연금·건강보험처럼 하한율을 곱하지 않는 비용의 합계. 공사에만 있다. */
  readonly aValue: number | null;
  readonly pureConstructionCost: number | null;
  /** 공고가 정한 예비가격 범위의 시작과 끝(기초금액 대비 %). 예: -3, 3. 기초금액이 공개되기 전에는 null이다. */
  readonly reservePriceRangeBeginRate: number | null;
  readonly reservePriceRangeEndRate: number | null;
};

/** 추첨 확률을 정확히 계산할 수 있는 ±2%나 ±3%일 때만 그 범위를 돌려준다. 다른 범위와 모르는 범위는 null이다. */
export function drawRangeOf({ reservePriceRangeBeginRate: begin, reservePriceRangeEndRate: end }: BidPriceConditions): ReservePriceRange | null {
  return (end === 2 || end === 3) && begin === -end ? end : null;
}
