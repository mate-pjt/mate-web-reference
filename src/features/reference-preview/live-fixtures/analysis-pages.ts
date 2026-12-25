import { bidPriceAt } from "@/data/bid-analysis/bid-price";
import type { BidPerformance, PerformanceOpening } from "@/data/bid-analysis/performance-types";
import { chancePlannedPriceAtMost } from "@/data/bid-analysis/reserve-price-draw";
import type { LiveFixtureHandler } from "@/data/reference-preview/live-transport";
import { MY_BIDDER_ID, readAnalysisWorld, worldRuleOf, type WorldBid, type WorldOpening } from "./analysis-world";

type Entry = { readonly opening: WorldOpening; readonly bid: WorldBid };
const ok = (data: unknown) => Response.json({ isSuccess: true, data });
const round = (value: number, digits = 4) => Number(value.toFixed(digits));
const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);
const average = (values: readonly number[]) => sum(values) / Math.max(values.length, 1);
const median = (values: readonly number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;
const expectedCount = (entries: readonly Entry[]) => sum(entries.map(({ bid }) => bid.probability));
const averageCount = (entries: readonly Entry[]) => sum(entries.map(({ opening }) => 1 / opening.bids.length));
const multipleOf = (entries: readonly Entry[]) => round(expectedCount(entries) / Math.max(averageCount(entries), 1e-9), 2);
const amountAt = (opening: WorldOpening, rate: number) => bidPriceAt(worldRuleOf(opening), rate).bidAmount;
const isFirst = ({ bid }: Entry) => bid.openingRank === 1;
const groupBy = <T, K>(values: readonly T[], keyOf: (value: T) => K) => values.reduce((groups, value) => groups.set(keyOf(value), [...(groups.get(keyOf(value)) ?? []), value]), new Map<K, T[]>());

const openingsOf = (params: URLSearchParams) => {
  const bidType = params.get("bidType"), months = Number(params.get("months")) || 3;
  // 서버는 몇 달 전 같은 날부터 센다. 미리보기의 오늘은 마지막 개찰 다음 날이다.
  const openedFrom = new Date(Date.UTC(2026, 11 - months, 5)).toISOString().slice(0, 10);
  return readAnalysisWorld().openings.filter((opening) => opening.openedOn >= openedFrom && (!bidType || bidType === "ALL" || opening.agency.bidType === bidType));
};
const entriesOf = (openings: readonly WorldOpening[], bidderId: number): Entry[] => openings.flatMap((opening) => {
  const bid = opening.bids.find((candidate) => candidate.bidder.bidderId === bidderId);
  return bid ? [{ opening, bid }] : [];
});
const periodOf = (openings: readonly WorldOpening[]) => ({ from: openings[0]?.openedOn ?? "2026-10-19", to: openings.at(-1)?.openedOn ?? "2026-12-04" });
const expectedShare = (openings: readonly WorldOpening[], fromRate: number) => average(openings.map(({ agency }) => zoneShare(agency.range, fromRate)));
const zoneShares = new Map<string, number>();
function zoneShare(range: 2 | 3, fromRate: number) {
  const key = `${range}:${fromRate}`;
  const known = zoneShares.get(key) ?? round(chancePlannedPriceAtMost(range, fromRate + 0.1) - chancePlannedPriceAtMost(range, fromRate), 6);
  zoneShares.set(key, known);
  return known;
}
const inZone = (rate: number, fromRate: number) => rate >= fromRate && rate < fromRate + 0.1;
const everyZone = Array.from({ length: 60 }, (_, index) => round(97 + index * 0.1, 1));
/** 서버처럼 예정가격이 나올 수 있는 구간과 rates가 든 구간을 모두 담아 끊기지 않게 잇는다. */
const zonesOf = (openings: readonly WorldOpening[], rates: readonly number[] = []) => {
  const used = everyZone.filter((fromRate) => openings.some(({ agency }) => zoneShare(agency.range, fromRate) > 0) || rates.some((rate) => inZone(rate, fromRate)));
  return everyZone.filter((fromRate) => fromRate >= used[0] && fromRate <= used[used.length - 1]);
};

function performanceOf(openings: readonly WorldOpening[], bidderId: number): BidPerformance {
  const entries = entriesOf(openings, bidderId);
  const rates = entries.map(({ bid }) => bid.rate);
  const everyRate = entries.flatMap(({ opening }) => opening.bids.map(({ rate }) => rate));
  const { companyName, mainRegion } = readAnalysisWorld().bidders[bidderId - 1];
  const met = groupBy(entries.flatMap(({ opening, bid }) => opening.bids.filter((other) => other !== bid).map((other) => ({ other, bid }))), ({ other }) => other.bidder);
  // 하한선을 넘긴 쪽이 먼저고, 둘 다 넘겼으면 낮은 쪽, 둘 다 미달이면 하한선에 가까운 쪽이 앞선다.
  const isAhead = (bid: WorldBid, other: WorldBid) => bid.position !== other.position ? bid.position === "ELIGIBLE" : bid.position === "ELIGIBLE" ? bid.rate < other.rate : bid.rate > other.rate;
  return {
    bidder: { companyName, mainRegion }, ...periodOf(openings),
    summary: entries.length === 0 ? null : {
      openingCount: entries.length, excludedOpeningCount: bidderId === MY_BIDDER_ID ? 3 : 0, firstPlaceCount: entries.filter(isFirst).length,
      expectedFirstPlaceCount: round(expectedCount(entries)), averageFirstPlaceCount: round(averageCount(entries)),
      averageMultiple: multipleOf(entries), belowMinimumCount: entries.filter(({ bid }) => bid.position === "BELOW_MINIMUM").length, medianCompanyCount: median(entries.map(({ opening }) => opening.bids.length)),
    },
    rateZones: zonesOf(entries.map(({ opening }) => opening), rates).map((fromRate) => ({ fromRate, plannedPriceShare: expectedShare(entries.map(({ opening }) => opening), fromRate), bidShare: rates.filter((rate) => inZone(rate, fromRate)).length / Math.max(rates.length, 1) })),
    rateBands: entries.length === 0 ? [] : ([[null, 99], [99, 100], [100, 101], [101, null]] as const).map(([fromRate, toRate]) => {
      const isIn = (rate: number) => (fromRate === null || rate >= fromRate) && (toRate === null || rate < toRate);
      const inBand = entries.filter(({ bid }) => isIn(bid.rate));
      return { fromRate, toRate, bidCount: inBand.length, companyShare: everyRate.filter(isIn).length / everyRate.length, averageMultiple: inBand.length ? multipleOf(inBand) : null, belowMinimumCount: inBand.filter(({ bid }) => bid.position === "BELOW_MINIMUM").length };
    }),
    history: entries.slice(-100).map(({ opening, bid }) => ({ bidNoticeId: opening.bidNoticeId, openedOn: opening.openedOn, noticeName: opening.noticeName, plannedPriceRate: round(opening.plannedPriceRate), bidRate: round(bid.rate), position: bid.position, openingRank: bid.openingRank })),
    // 횟수가 같으면 최근에 투찰한 기관이 먼저다.
    agencies: [...groupBy([...entries].reverse(), ({ opening }) => opening.agency)].sort(([, a], [, b]) => b.length - a.length).slice(0, 5).map(([agency, group]) => ({ agencyId: agency.agencyId, agencyName: agency.agencyName, bidCount: group.length, firstPlaceCount: group.filter(isFirst).length, averageMultiple: multipleOf(group) })),
    rivals: [...met].sort(([rivalA, a], [rivalB, b]) => b.length - a.length || rivalA.bidderId - rivalB.bidderId).slice(0, 5).map(([rival, group]) => ({ bidderId: rival.bidderId, companyName: rival.companyName, metCount: group.length, aheadCount: group.filter(({ bid, other }) => isAhead(bid, other)).length })),
  };
}

const openingRow = ({ opening, bid }: Entry): PerformanceOpening => ({
  bidNoticeId: opening.bidNoticeId, openedOn: opening.openedOn, noticeName: opening.noticeName, agencyName: opening.agency.agencyName, companyCount: opening.bids.length,
  plannedPriceRate: round(opening.plannedPriceRate), bidRate: round(bid.rate), bidAmount: amountAt(opening, bid.rate), position: bid.position, openingRank: bid.openingRank, belowMinimumOrder: bid.belowMinimumOrder,
  firstPlaceProbability: round(bid.probability, 6), averageMultiple: round(bid.probability * opening.bids.length, 2),
});

/** 투찰 분석 메뉴의 응답을 가상의 개찰 세계에서 센다. analysis-empty 화면에서는 우리 회사가 아직 한 번도 투찰하지 않았다. */
export const createAnalysisPagesFixtureHandler = (scenario: string, hasCompany: () => boolean): LiveFixtureHandler => async (url) => {
  if (!url.pathname.startsWith("/api/v1/bid-analysis/")) return null;
  const params = url.searchParams, openings = openingsOf(params);
  const bidder = /^\/api\/v1\/bid-analysis\/(?:my-company|bidders\/(\d+))\/(performance|openings)$/.exec(url.pathname);
  if (bidder) {
    const bidderId = bidder[1] ? Number(bidder[1]) : MY_BIDDER_ID;
    if (bidder[2] === "performance") {
      const performance = performanceOf(!bidder[1] && scenario === "analysis-empty" ? [] : openings, bidderId);
      return ok(bidder[1] || hasCompany() ? performance : { ...performance, bidder: null });
    }
    const entries = entriesOf(openings, bidderId).filter((entry) => params.get("firstPlaceOnly") !== "true" || isFirst(entry)).reverse();
    const page = Number(params.get("page")), size = Number(params.get("size"));
    return ok({ page, size, totalElements: entries.length, totalPages: Math.ceil(entries.length / size), openings: entries.slice(page * size, (page + 1) * size).map(openingRow) });
  }
  return null;
};
