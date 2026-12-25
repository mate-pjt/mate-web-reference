import assert from "node:assert/strict";
import test from "node:test";
import { constructionStandards, requiredBidRate, requiredPriceScore } from "./qualification-score.ts";

test("교육 자료의 별표4와 별표5 예제와 같은 투찰률이 나온다", () => {
  assert.equal(requiredBidRate({ passScore: 95, priceScore: 70, coefficient: 4, baseRate: 90, otherScore: 30 }), 88.745);
  assert.equal(requiredBidRate({ passScore: 95, priceScore: 80, coefficient: 20, baseRate: 90, otherScore: 20 }), 89.745);
});

test("88을 기준으로 삼는 용역·물품 산식에서는 그 공고들에 적히는 하한율이 나온다", () => {
  assert.equal(requiredBidRate({ passScore: 85, priceScore: 60, coefficient: 4, baseRate: 88, otherScore: 40 }), 84.245);
  assert.equal(requiredBidRate({ passScore: 85, priceScore: 60, coefficient: 2, baseRate: 88, otherScore: 40 }), 80.495);
});

test("추정가격별 기준은 가격이 아닌 항목이 만점일 때 공고에 적히는 하한율과 같다", () => {
  const rates = constructionStandards.map((standard) => requiredBidRate({ ...standard, otherScore: 100 - standard.priceScore }));
  assert.deepEqual(rates, [89.745, 89.745, 88.745, 87.495]);
});

test("가격이 아닌 점수를 덜 받으면 더 높게 써야 하고, 가격 만점으로도 모자라면 통과할 수 없다", () => {
  const score = { passScore: 95, priceScore: 80, coefficient: 20, baseRate: 90, otherScore: 18 };
  assert.equal(requiredPriceScore(score), 77);
  assert.equal(requiredBidRate(score), 89.845);
  assert.equal(requiredBidRate({ ...score, otherScore: 14 }), "CANNOT_PASS");
});

test("값을 잘못 넣어 0% 아래나 100% 위의 투찰률이 나오면 그 투찰률을 주지 않는다", () => {
  const score = { passScore: 85, priceScore: 60, coefficient: 4, baseRate: 88, otherScore: 40 };
  assert.equal(requiredBidRate({ ...score, baseRate: 0 }), "INVALID_BASE_RATE");
  assert.equal(requiredBidRate({ ...score, baseRate: 880 }), "INVALID_BASE_RATE");
  assert.equal(requiredBidRate({ ...score, coefficient: 0 }), "INVALID_COEFFICIENT");
  assert.equal(requiredBidRate({ ...score, coefficient: 0.1 }), "NO_LIMIT");
});
