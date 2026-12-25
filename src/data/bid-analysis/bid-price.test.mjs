import assert from "node:assert/strict";
import test from "node:test";
import { bidPriceAt, bidPriceFrom, rateOfBidAmount } from "./bid-price.ts";

const rule = (overrides) => ({ baseAmount: 250_326_000, lowerLimitRate: 89.745, aValue: 0, pureConstructionCost: null, ...overrides });

test("교육 자료 예제와 같은 투찰금액이 나온다", () => {
  assert.equal(bidPriceAt(rule(), 100.1234).bidAmount, 224_932_294);
  const withAValue = bidPriceAt(rule({ aValue: 1_000_000 }), 100.1234);
  assert.equal(withAValue.plannedPrice, 250_634_903);
  assert.equal(withAValue.bidAmount, 225_034_844);
  assert.equal(bidPriceAt(rule({ baseAmount: 130_000_000 }), 99.02).bidAmount, 115_525_149);
});

test("교육 자료에 실린 실제 개찰의 하한가와 순공사원가 98%, 사정률이 같다", () => {
  const opening = rule({ baseAmount: 656_260_000, aValue: 42_208_397, pureConstructionCost: 548_051_654 });
  const steps = bidPriceFrom(opening, 654_046_800);
  assert.deepEqual(steps, { plannedPrice: 654_046_800, lowerLimitAmount: 591_302_772, constructionCostAmount: 535_279_314, bidAmount: 591_302_772 });
  assert.equal(rateOfBidAmount(opening, 591_315_402).toFixed(4), "99.6649");
});

test("개찰에서 정해진 예정가격은 0.01원까지 그대로 계산한다", () => {
  assert.equal(bidPriceFrom(rule({ baseAmount: 100_000_000, lowerLimitRate: 90 }), 100_000_008.25).lowerLimitAmount, 90_000_008);
});

test("순공사원가의 98%가 하한가보다 높으면 그 금액으로 투찰한다", () => {
  const steps = bidPriceAt(rule({ baseAmount: 100_000_000, pureConstructionCost: 95_000_000 }), 100);
  assert.equal(steps.lowerLimitAmount, 89_745_000);
  assert.equal(steps.bidAmount, 93_100_000);
  assert.equal(bidPriceAt(rule({ baseAmount: 10_000_000_000, pureConstructionCost: 9_900_000_000 }), 100).constructionCostAmount, null);
});
