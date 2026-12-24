import { bidPriceFrom, type BidPriceRule } from "@/data/bid-analysis/bid-price";

/** 예정가격 하나가 뽑혔을 때의 개찰 결과다. */
export type DrawOutcome = {
  readonly plannedPrice: number;
  /** 1,365가지 추첨 중 이 예정가격이 나오는 수 */
  readonly combinationCount: number;
  readonly minimumAmount: number;
  /** 탈락선 이상, 예정가격 이하에서 가장 낮은 금액. 아무도 없으면 null이다. */
  readonly firstPlaceAmount: number | null;
};

/** 뽑힌 예비가격 네 개의 평균을 0.01원 단위로 올린다. */
export function plannedPriceOf(drawnPrices: readonly number[]): number {
  return Math.ceil((drawnPrices.reduce((sum, price) => sum + price, 0) * 100) / drawnPrices.length) / 100;
}

/** 예정가격이 정해졌을 때 1순위가 되는 금액과 탈락선을 구한다. */
export function openingOutcomeAt(rule: BidPriceRule, plannedPrice: number, bidAmounts: readonly number[]) {
  const minimumAmount = bidPriceFrom(rule, plannedPrice).bidAmount;
  const alive = bidAmounts.filter((amount) => amount >= minimumAmount && amount <= plannedPrice);
  return { minimumAmount, firstPlaceAmount: alive.length ? Math.min(...alive) : null };
}

/** 예비가격 15개 중 4개를 뽑는 모든 추첨의 결과를 예정가격이 낮은 순서로 돌려준다. */
export function everyDrawOutcome(rule: BidPriceRule, reservePrices: readonly number[], bidAmounts: readonly number[]): readonly DrawOutcome[] {
  const counts = new Map<number, number>();
  const size = reservePrices.length;
  for (let a = 0; a < size; a += 1) for (let b = a + 1; b < size; b += 1) for (let c = b + 1; c < size; c += 1) for (let d = c + 1; d < size; d += 1) {
    const plannedPrice = plannedPriceOf([a, b, c, d].map((index) => reservePrices[index]));
    counts.set(plannedPrice, (counts.get(plannedPrice) ?? 0) + 1);
  }
  return [...counts].sort(([a], [b]) => a - b)
    .map(([plannedPrice, combinationCount]) => ({ plannedPrice, combinationCount, ...openingOutcomeAt(rule, plannedPrice, bidAmounts) }));
}

/** 이 금액이 1순위가 되는 추첨 수를 센다. */
export function firstPlaceCombinations(outcomes: readonly DrawOutcome[], amount: number): number {
  return outcomes.reduce((sum, outcome) => sum + (outcome.firstPlaceAmount === amount ? outcome.combinationCount : 0), 0);
}
