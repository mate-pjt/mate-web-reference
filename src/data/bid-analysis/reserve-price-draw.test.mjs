import assert from "node:assert/strict";
import test from "node:test";
import { chancePlannedPriceAtMost, plannedPriceBounds, reservePriceIntervals } from "./reserve-price-draw.ts";

test("예비가격은 교육 자료의 구간표대로 15칸에서 하나씩 나온다", () => {
  const national = reservePriceIntervals(2);
  const local = reservePriceIntervals(3);
  assert.equal(national.length, 15);
  assert.equal(local.length, 15);
  assert.equal(national[8].to.toFixed(3), "100.400");
  assert.deepEqual([local[0].to, local[7].to].map((value) => value.toFixed(4)), ["97.3750", "100.0000"]);
  assert.equal(local[8].to.toFixed(5), "100.42857");
});

test("예정가격이 나올 수 있는 범위는 끝 네 칸의 평균이다", () => {
  assert.deepEqual(Object.values(plannedPriceBounds(2)).map((value) => value.toFixed(4)), ["98.4000", "101.6000"]);
  assert.deepEqual(Object.values(plannedPriceBounds(3)).map((value) => value.toFixed(4)), ["97.5625", "102.3571"]);
});

test("누적 확률은 범위 밖에서 0과 1이고 가운데에서 절반쯤이다", () => {
  assert.equal(chancePlannedPriceAtMost(3, 97.56), 0);
  assert.equal(chancePlannedPriceAtMost(3, 102.36), 1);
  assert.equal(chancePlannedPriceAtMost(2, 100).toFixed(6), "0.500000");
  // 기준값은 agent-briefs/bid-analysis-20261225의 Python 구현이 같은 식으로 낸 값이다.
  assert.equal(chancePlannedPriceAtMost(3, 99.5).toFixed(6), "0.309425");
  assert.equal(chancePlannedPriceAtMost(3, 101).toFixed(6), "0.920440");
});
