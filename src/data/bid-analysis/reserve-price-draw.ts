/** 예비가격이 기초금액의 ±몇 %에서 나오는지다. 조달청과 국가기관은 2, 지방자치단체와 교육청은 3이다. */
export type ReservePriceRange = 2 | 3;

export type RateInterval = { readonly from: number; readonly to: number };

const DRAWN_COUNT = 4;
/** 15개 중 4개를 뽑는 조합 수 */
export const COMBINATION_COUNT = 1365;

/**
 * 예비가격 15개가 하나씩 나오는 15개 구간이다.
 *
 * 나라장터는 ±2%면 98~102%를 똑같이 15칸으로, ±3%면 100% 아래를 8칸·위를 7칸으로 나눠 칸마다 하나씩 무작위로 만든다.
 */
export function reservePriceIntervals(range: ReservePriceRange): readonly RateInterval[] {
  const split = (from: number, to: number, count: number) =>
    Array.from({ length: count }, (_, i) => ({ from: from + ((to - from) * i) / count, to: from + ((to - from) * (i + 1)) / count }));
  return range === 2 ? split(98, 102, 15) : [...split(97, 100, 8), ...split(100, 103, 7)];
}

/** 예정가격이 나올 수 있는 가장 낮은 사정률과 가장 높은 사정률이다. 이 밖의 예정가격은 어떤 추첨에서도 나오지 않는다. */
export function plannedPriceBounds(range: ReservePriceRange): RateInterval {
  const intervals = reservePriceIntervals(range);
  const average = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
  return {
    from: average(intervals.slice(0, DRAWN_COUNT).map((interval) => interval.from)),
    to: average(intervals.slice(-DRAWN_COUNT).map((interval) => interval.to)),
  };
}

/**
 * 예정가격의 사정률이 rate 이하로 정해질 확률(0~1)을 정확히 계산한다.
 *
 * 뽑힌 네 칸마다 균등분포 네 개의 합이 되므로, 1,365가지 조합의 누적분포를 평균한다.
 */
export function chancePlannedPriceAtMost(range: ReservePriceRange, rate: number): number {
  if (rate >= plannedPriceBounds(range).to) return 1;
  const intervals = reservePriceIntervals(range);
  const target = rate * DRAWN_COUNT;
  let total = 0;
  forEachCombination(intervals.length, (combination) => {
    const chosen = combination.map((index) => intervals[index]);
    const start = chosen.reduce((sum, interval) => sum + interval.from, 0);
    const widths = chosen.map((interval) => interval.to - interval.from);
    let volume = 0;
    for (let subset = 0; subset < 16; subset += 1) {
      let shift = start;
      let sign = 1;
      for (let bit = 0; bit < DRAWN_COUNT; bit += 1) {
        if (subset & (1 << bit)) {
          shift += widths[bit];
          sign = -sign;
        }
      }
      volume += sign * Math.max(target - shift, 0) ** 4;
    }
    total += volume / (24 * widths[0] * widths[1] * widths[2] * widths[3]);
  });
  return total / COMBINATION_COUNT;
}

/** 0부터 size-1까지에서 4개를 고르는 모든 조합을 차례로 넘긴다. */
export function forEachCombination(size: number, visit: (combination: readonly [number, number, number, number]) => void) {
  for (let a = 0; a < size; a += 1) {
    for (let b = a + 1; b < size; b += 1) {
      for (let c = b + 1; c < size; c += 1) {
        for (let d = c + 1; d < size; d += 1) visit([a, b, c, d]);
      }
    }
  }
}
