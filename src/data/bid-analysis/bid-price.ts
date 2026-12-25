import { chancePlannedPriceAtMost, type ReservePriceRange } from "./reserve-price-draw.ts";

/** 투찰금액 계산에 쓰는 공고의 값이다. 금액은 원, 비율은 %다. */
export type BidPriceRule = {
  readonly baseAmount: number;
  /** 낙찰하한율. 현장에서는 투찰률이라고도 부른다. 예: 89.745 */
  readonly lowerLimitRate: number;
  /** 국민연금·건강보험처럼 하한율을 곱하지 않고 그대로 더하는 공사 비용의 합계. 없으면 0이다. */
  readonly aValue: number;
  /** 기초금액에 든 순공사원가. 예정가격 100억 원 미만 공사가 아니거나 공개되지 않았으면 null이다. */
  readonly pureConstructionCost: number | null;
};

export type BidPriceSteps = {
  /** 사정률로 어림한 예정가격은 원 단위로 올린다. 개찰에서 정해진 예정가격은 0.01원 단위까지 그대로 쓴다. */
  readonly plannedPrice: number;
  /** 예상 예정가격에서의 낙찰하한가. 원 단위로 올린다. */
  readonly lowerLimitAmount: number;
  /** 예정가격에 든 순공사원가의 98%. 규칙이 없으면 null이다. */
  readonly constructionCostAmount: number | null;
  /** 두 금액 중 높은 쪽. 이보다 낮으면 탈락하므로 이 금액으로 투찰한다. */
  readonly bidAmount: number;
};

// 소수를 그대로 곱하면 1원이 어긋날 수 있어 비율을 백만 배 한 정수로 계산한다.
const RATE_SCALE = 1_000_000;
const PERCENT = BigInt(100 * RATE_SCALE);
const CONSTRUCTION_COST_RULE_LIMIT = 10_000_000_000;

const scaled = (rate: number) => BigInt(Math.round(rate * RATE_SCALE));
// 0.01원 단위인 예정가격을 정수로 계산하려고 금액을 100배 한다.
const hundredths = (amount: number) => BigInt(Math.round(amount * 100));
const ceilDivide = (value: bigint, divisor: bigint) => (value + divisor - BigInt(1)) / divisor;
/** 98%를 원 단위로 올려도 투찰금액을 넘지 않는, 원 단위의 가장 큰 순공사원가다. */
const largestCostWithin = (amount: number) => (BigInt(Math.floor(amount)) * BigInt(100)) / BigInt(98);

/** 사정률(%)을 정했을 때 넣어야 하는 금액을 구한다. 사정률은 소수 여섯째 자리까지 쓴다. */
export function bidPriceAt(rule: BidPriceRule, rate: number): BidPriceSteps {
  return bidPriceFrom(rule, Number(ceilDivide(BigInt(Math.round(rule.baseAmount)) * scaled(rate), PERCENT)));
}

/** 예정가격(원)이 정해졌을 때의 낙찰하한가와 순공사원가 98%를 구한다. */
export function bidPriceFrom(rule: BidPriceRule, plannedPrice: number): BidPriceSteps {
  const aboveAValue = hundredths(plannedPrice) - hundredths(rule.aValue);
  const lowerLimitAmount = Number(ceilDivide(aboveAValue * scaled(rule.lowerLimitRate), PERCENT * BigInt(100))) + rule.aValue;
  const constructionCostAmount = plannedPrice < CONSTRUCTION_COST_RULE_LIMIT ? constructionCostAt(rule, plannedPrice) : null;
  return { plannedPrice, lowerLimitAmount, constructionCostAmount, bidAmount: Math.max(lowerLimitAmount, constructionCostAmount ?? 0) };
}

/** 예정가격 100억 원 미만 공사는 순공사원가의 98%보다 낮게 투찰하면 탈락한다. 예정가격에 든 순공사원가와 그 98%를 공식 기준대로 각각 원 단위로 올린다. */
function constructionCostAt(rule: BidPriceRule, plannedPrice: number): number | null {
  if (rule.pureConstructionCost === null) return null;
  const cost = ceilDivide(BigInt(Math.round(rule.pureConstructionCost)) * hundredths(plannedPrice), hundredths(rule.baseAmount));
  return Number(ceilDivide(cost * BigInt(98), BigInt(100)));
}

/**
 * 끝난 개찰에서 사정률(%)이 이 값인 투찰금액을 구한다. rateOfBidAmount로 되돌리면 같은 사정률이 나온다.
 *
 * 순공사원가 기준이 있는 개찰인지는 실제 예정가격으로 이미 정해졌으므로, 고른 사정률의 예정가격이 100억 원을 넘어도 그 기준을 쓴다.
 * 예정가격은 실제 개찰처럼 0.01원 단위로 구한다. 원 단위로 올리면 하한선이 1원 높게 나올 수 있다.
 */
export function openedBidAmountAt(rule: BidPriceRule, rate: number): number {
  const plannedPrice = Number(ceilDivide(hundredths(rule.baseAmount) * scaled(rate), PERCENT)) / 100;
  return Math.max(bidPriceFrom(rule, plannedPrice).lowerLimitAmount, constructionCostAt(rule, plannedPrice) ?? 0);
}

/**
 * 개찰 결과에 실린 순공사원가의 98%에서 기초금액에 든 순공사원가를 되돌려 구한다.
 *
 * 98%는 원 단위로 올린 금액이라 원래 값이 하나로 정해지지 않는다. 그중 가장 큰 값을 쓰면 실제 예정가격에서는 실린 금액이 그대로 나오고, 다른 예정가격에서는 몇 원까지 높을 수 있다.
 */
export function pureConstructionCostOf(constructionCostAmount: number, plannedPrice: number, baseAmount: number): number {
  return Number((largestCostWithin(constructionCostAmount) * hundredths(baseAmount)) / hundredths(plannedPrice));
}

/**
 * 투찰금액이 어떤 사정률을 노린 금액인지 되돌려 구한다. 실제 예정가격의 사정률보다 낮으면 하한선 미달이다.
 *
 * 순공사원가 98%가 낙찰하한가보다 높으면 그 기준으로 되돌린다. 예정가격이 100억 원 이상이면 이 기준이 없으므로 순공사원가를 null로 넘긴다.
 */
export function rateOfBidAmount(rule: BidPriceRule, amount: number): number {
  const plannedPrice = (amount - rule.aValue) / (rule.lowerLimitRate / 100) + rule.aValue;
  const rateAtLowerLimit = (plannedPrice / rule.baseAmount) * 100;
  return rule.pureConstructionCost === null ? rateAtLowerLimit : Math.min(rateAtLowerLimit, (Number(largestCostWithin(amount)) / rule.pureConstructionCost) * 100);
}

/**
 * 이 금액이 하한선 미달이 될 확률(0~1)을 정확히 계산한다.
 *
 * 순공사원가 98% 기준은 예정가격 100억 원 미만에만 있다. 추첨 범위에 100억 원이 들면 예정가격이 낮은 쪽의 하한선이 더 높을 수 있어서, 100억 원 아래와 위에서 안전한 예정가격을 따로 센다.
 */
export function chanceBelowMinimum(rule: BidPriceRule, range: ReservePriceRange, amount: number): number {
  const chanceAtMost = (rate: number) => chancePlannedPriceAtMost(range, rate);
  const limitRate = (CONSTRUCTION_COST_RULE_LIMIT / rule.baseAmount) * 100;
  const safeRate = rateOfBidAmount({ ...rule, pureConstructionCost: null }, amount);
  const safeRateUnderLimit = rateOfBidAmount(rule, amount);
  if (safeRateUnderLimit >= limitRate) return 1 - chanceAtMost(safeRate);
  return 1 - chanceAtMost(safeRateUnderLimit) - Math.max(chanceAtMost(safeRate) - chanceAtMost(limitRate), 0);
}
