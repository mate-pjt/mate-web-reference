import type { BidPriceRule } from "./bid-price";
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

/** 두 조건의 값이 모두 같은지 본다. */
export function isSameConditions(one: BidPriceConditions, other: BidPriceConditions): boolean {
  return (Object.keys(one) as (keyof BidPriceConditions)[]).every((key) => one[key] === other[key]);
}

/** 투찰금액을 계산할 값이 모두 있으면 계산 규칙으로 바꾼다. 공사인데 A값을 모르면 실제 하한선보다 낮은 금액이 나오므로 null이다. */
export function bidPriceRuleOf({ businessType, baseAmount, lowerLimitRate, aValue, pureConstructionCost }: BidPriceConditions): BidPriceRule | null {
  if (!baseAmount || !lowerLimitRate || (businessType === "CONSTRUCTION" && aValue === null)) return null;
  return { baseAmount, lowerLimitRate, aValue: aValue ?? 0, pureConstructionCost };
}
