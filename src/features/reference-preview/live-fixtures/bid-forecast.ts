import { bidPriceAt, chanceBelowMinimum, type BidPriceRule } from "@/data/bid-analysis/bid-price";
import { CHANCE_WIDTH, type BidForecast, type ForecastBid } from "@/data/bid-analysis/forecast-types";
import { chancePlannedPriceAtMost, plannedPriceBounds, type ReservePriceRange } from "@/data/bid-analysis/reserve-price-draw";
import { worldRuleOf, type WorldNotice } from "./analysis-world";

const ZONE_WIDTH = 0.1;
const FIRST_RATE = 97;
const EXPECTED_COMPANY_COUNT = 450;
const AVERAGE_PROBABILITY = 0.002963;

// 97%부터 0.05%p 칸마다의 1순위 확률과 0.1%p 구간마다의 업체 비율(백만분율). 같은 조건의 공사를 예측 모델로 계산한 모양이다.
const chanceShape = [0, 0, 0, 0, 0, 1, 2, 7, 17, 38, 77, 142, 246, 397, 603, 867, 1186, 1549, 1940, 2342, 2731, 3090, 3405, 3669, 3880, 4041, 4154, 4222, 4249, 4238, 4197, 4134, 4059, 3982, 3910, 3850, 3806, 3779, 3767, 3764, 3759, 3744, 3712, 3663, 3598, 3524, 3446, 3370, 3299, 3237, 3184, 3145, 3122, 3118, 3136, 3176, 3236, 3308, 3378, 3435, 3470, 3481, 3476, 3463, 3454, 3455, 3471, 3500, 3541, 3590, 3644, 3700, 3757, 3813, 3869, 3925, 3980, 4034, 4083, 4126, 4161, 4190, 4215, 4238, 4262, 4289, 4315, 4340, 4358, 4364, 4354, 4323, 4267, 4185, 4076, 3944, 3794, 3633, 3469, 3309, 3156, 3008, 2864, 2720, 2574, 2423, 2270, 2115, 1963, 1819, 1687, 1574, 1481, 1407, 1349, 1305, 1271, 1244, 1223, 1208];
const companyShape = [1733, 69, 77, 56, 43, 64, 60, 96, 152, 463, 1048, 2152, 3477, 4539, 6182, 8935, 11383, 14896, 19194, 21926, 23616, 27970, 33604, 39119, 43213, 48193, 51915, 57107, 57853, 49162, 46446, 53842, 52566, 50471, 43349, 39621, 33076, 28236, 23719, 19343, 15299, 13902, 10653, 8544, 6266, 5046, 3745, 3511, 2992, 2291, 1004, 1120, 853, 604, 485, 299, 234, 189, 191, 3807];

const round = (value: number, digits: number) => Number(value.toFixed(digits));

const zoneShares = new Map<string, number>();
/** 예정가격이 fromRate부터 0.1%p 구간에서 나올 확률. 모든 추첨 조합을 훑어 구하느라 오래 걸려서 한 번만 계산한다. */
export function zoneShare(range: ReservePriceRange, fromRate: number): number {
  const key = `${range}:${fromRate}`;
  const known = zoneShares.get(key) ?? round(chancePlannedPriceAtMost(range, fromRate + ZONE_WIDTH) - chancePlannedPriceAtMost(range, fromRate), 6);
  zoneShares.set(key, known);
  return known;
}

/**
 * 합성 공고의 AI 투찰가. 화면이 실제 응답과 같은 계산 관계를 갖도록 금액과 미달 가능성은 여기서 다시 구한다.
 * 참여 업체가 적으면 1순위 확률은 그만큼 높다. contrast가 크면 좋은 금액과 나쁜 금액의 차이가 벌어지고, shift만큼 좋은 금액의 사정률이 옮겨 간다.
 */
export function createForecastFixture(rule: BidPriceRule, range: ReservePriceRange, { companyCount, contrast, shift }: Pick<WorldNotice, "companyCount" | "contrast" | "shift"> = { companyCount: EXPECTED_COMPANY_COUNT, contrast: 1, shift: 0 }): BidForecast {
  const bounds = plannedPriceBounds(range);
  const companyRatio = companyCount / EXPECTED_COMPANY_COUNT, averageProbability = round(AVERAGE_PROBABILITY / companyRatio, 6);
  const inRange = (width: number) => (_: number, index: number) => FIRST_RATE + (index + 1) * width > bounds.from && FIRST_RATE + index * width < bounds.to;
  const chances = chanceShape.map((_, index) => ({ fromRate: round(FIRST_RATE + index * CHANCE_WIDTH, 2), firstPlaceProbability: round(averageProbability * ((chanceShape[index - shift] ?? 0) / 1_000_000 / AVERAGE_PROBABILITY) ** contrast, 6) })).filter((_, index) => inRange(CHANCE_WIDTH)(0, index));
  const zones = companyShape.map((value, index) => {
    const fromRate = round(FIRST_RATE + index * ZONE_WIDTH, 1);
    return { fromRate, plannedPriceShare: zoneShare(range, fromRate), companyShare: value / 1_000_000 };
  }).filter((_, index) => inRange(ZONE_WIDTH)(0, index));
  const bidAt = (rate: number, firstPlaceProbability: number): ForecastBid => {
    const { bidAmount } = bidPriceAt(rule, rate);
    return { rate, bidAmount, firstPlaceProbability: round(firstPlaceProbability, 6), averageMultiple: round(firstPlaceProbability / averageProbability, 2), belowMinimumProbability: round(chanceBelowMinimum(rule, range, bidAmount), 6) };
  };
  const best = [...chances].sort((a, b) => b.firstPlaceProbability - a.firstPlaceProbability)[0];
  const topZones = zones.map((zone) => {
    const cells = chances.filter((cell) => cell.fromRate > zone.fromRate - 0.01 && cell.fromRate < zone.fromRate + ZONE_WIDTH - 0.01);
    const top = [...cells].sort((a, b) => b.firstPlaceProbability - a.firstPlaceProbability)[0];
    return { ...bidAt(round(top.fromRate + CHANCE_WIDTH / 2, 4), cells.reduce((sum, cell) => sum + cell.firstPlaceProbability, 0) / cells.length), fromRate: zone.fromRate, companyShare: zone.companyShare };
  }).sort((a, b) => b.firstPlaceProbability - a.firstPlaceProbability).slice(0, 10).map((zone, index) => ({ ...zone, rank: index + 1 }));
  return {
    recommended: bidAt(round(best.fromRate + CHANCE_WIDTH / 2, 4), best.firstPlaceProbability), averageProbability,
    expectedCompanyCount: companyCount, expectedCompanyCountLow: Math.round(174 * companyRatio), expectedCompanyCountHigh: Math.round(1_164 * companyRatio),
    similarOpeningCount: 9_016, learnedFrom: "2026-10-13", learnedUntil: "2026-12-02", generatedAt: "2026-12-03T09:00:00+09:00",
    zones, chances, topZones,
  };
}

const noticeForecasts = new Map<WorldNotice, BidForecast>();
/** 마감 전 공고의 AI 투찰가. 목록과 공고 화면이 같은 값을 쓴다. */
export function forecastOfNotice(notice: WorldNotice): BidForecast {
  const known = noticeForecasts.get(notice) ?? createForecastFixture(worldRuleOf(notice), notice.agency.range, notice);
  noticeForecasts.set(notice, known);
  return known;
}
