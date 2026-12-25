import assert from "node:assert/strict";
import test from "node:test";
import { bidPriceAt, bidPriceFrom, chanceBelowMinimum, openedBidAmountAt, pureConstructionCostOf, rateOfBidAmount } from "./bid-price.ts";
import { chancePlannedPriceAtMost } from "./reserve-price-draw.ts";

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
  const costBound = rule({ baseAmount: 100_000_000, pureConstructionCost: 95_000_000 });
  const steps = bidPriceAt(costBound, 100);
  assert.equal(steps.lowerLimitAmount, 89_745_000);
  assert.equal(steps.bidAmount, 93_100_000);
  // 그 금액을 사정률로 되돌리면 하한율로 계산한 103.7%가 아니라 다시 100%다.
  assert.equal(rateOfBidAmount(costBound, steps.bidAmount).toFixed(4), "100.0000");
  assert.equal(bidPriceAt(rule({ baseAmount: 10_000_000_000, pureConstructionCost: 9_900_000_000 }), 100).constructionCostAmount, null);
});

test("끝난 개찰의 순공사원가를 되돌려도 실제 예정가격에서는 공개된 98%와 1원도 다르지 않다", () => {
  assert.equal(pureConstructionCostOf(93_100_030, 100_000_000, 100_000_000), 95_000_030);
  for (const plannedPrice of [100_000_000, 99_123_456.75, 101_000_000.5]) {
    for (let cost = 95_000_000; cost < 95_000_200; cost += 1) {
      const published = bidPriceFrom(rule({ baseAmount: 100_000_000, pureConstructionCost: cost }), plannedPrice).constructionCostAmount;
      const restored = pureConstructionCostOf(published, plannedPrice, 100_000_000);
      assert.equal(bidPriceFrom(rule({ baseAmount: 100_000_000, pureConstructionCost: restored }), plannedPrice).constructionCostAmount, published);
      assert.ok(restored >= cost && restored - cost <= 3, `${cost} → ${restored}`);
    }
  }
});

test("끝난 개찰은 실제 예정가격이 100억 원 미만이면 100억 원이 넘는 사정률에도 순공사원가 기준을 쓴다", () => {
  const opening = rule({ baseAmount: 10_000_000_000, lowerLimitRate: 90, pureConstructionCost: 9_500_000_000 });
  assert.equal(openedBidAmountAt(opening, 100), 9_310_000_000);
  for (const rate of [98.5, 99.999, 100, 101.5]) assert.equal(rateOfBidAmount(opening, openedBidAmountAt(opening, rate)).toFixed(4), rate.toFixed(4));
});

test("끝난 개찰은 예정가격의 0.01원 단위까지 살려, 실제 사정률에서 공개된 탈락선과 1원도 다르지 않다", () => {
  const opening = rule({ baseAmount: 100_005_000, lowerLimitRate: 90, pureConstructionCost: 95_000_000 });
  assert.equal(bidPriceFrom(opening, 99_994_999.5).bidAmount, 93_090_690);
  assert.equal(openedBidAmountAt(opening, 99.99), 93_090_690);
});

test("탈락선에 1원 모자란 금액의 사정률은 예정가격보다 높지 않다", () => {
  const opening = rule({ baseAmount: 11_000_000, lowerLimitRate: 90, pureConstructionCost: 10_450_000 });
  assert.equal(bidPriceFrom(opening, 10_999_994).bidAmount, 10_240_996);
  // 98%를 올린 것까지 되돌리지 않으면 예정가격의 99.9999%보다 높은 100.0000%가 된다.
  assert.equal(rateOfBidAmount(opening, 10_240_995).toFixed(4), "99.9999");
});

test("하한선 미달 확률은 100억 원 아래와 위의 하한선을 따로 견줘 구한다", () => {
  const ordinary = rule({ aValue: 1_000_000 });
  assert.equal(chanceBelowMinimum(ordinary, 3, bidPriceAt(ordinary, 99.5).bidAmount).toFixed(6), (1 - chancePlannedPriceAtMost(3, 99.5)).toFixed(6));
  // 예정가격이 100억 원보다 낮으면 순공사원가 98%(예정가격의 93.1%)가, 100억 원부터는 예정가격의 90%가 하한선이다.
  const acrossLimit = rule({ baseAmount: 10_000_000_000, lowerLimitRate: 90, pureConstructionCost: 9_500_000_000 });
  assert.equal(chanceBelowMinimum(acrossLimit, 2, bidPriceAt(acrossLimit, 100).bidAmount), 1);
  // 99.5%를 노린 금액은 예정가격이 100억 원을 넘으면 늘 안전해서, 99.5~100% 사이로 정해질 때만 미달이다.
  assert.equal(chanceBelowMinimum(acrossLimit, 2, bidPriceAt(acrossLimit, 99.5).bidAmount).toFixed(6), (0.5 - chancePlannedPriceAtMost(2, 99.5)).toFixed(6));
});
