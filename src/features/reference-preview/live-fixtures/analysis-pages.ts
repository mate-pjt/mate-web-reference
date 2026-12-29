import type { AgencyAnalysis, AgencySummary } from "@/data/bid-analysis/agency-types";
import { bidPriceAt } from "@/data/bid-analysis/bid-price";
import type { ForecastListItem, ForecastListPage } from "@/data/bid-analysis/forecast-types";
import type { BidderRanking, BidPerformance, PerformanceOpening, RankedBidder } from "@/data/bid-analysis/performance-types";
import type { ForecastScorecard } from "@/data/bid-analysis/scorecard-types";
import type { PersonalBidNoticeFilterSnapshot } from "@/data/bids/contracts";
import { serializePublicBidListQuery } from "@/data/bids/query";
import type { LiveFixtureHandler } from "@/data/reference-preview/live-transport";
import { buildPublicBidListQuery, readPublicBidListUrlState } from "@/features/bids/personal-filter-state";
import { readMenuNotice } from "./bid-analysis";
import { forecastOfNotice, zoneShare } from "./bid-forecast";
import { filterBidRows } from "./bids";
import { businessNumberOf, FORECAST_STARTED_ON, mondayOf, MY_BIDDER_ID, readAnalysisWorld, worldRuleOf, type WorldAgency, type WorldBid, type WorldNotice, type WorldOpening, type WorldResult } from "./analysis-world";

const MINIMUM_RANKED_BIDS = 25;
const ENOUGH_OPENINGS = 20;

type Scored = { readonly opening: WorldOpening; readonly bid: WorldResult };
type Entry = Scored & { readonly bid: WorldBid };
const ok = (data: unknown) => Response.json({ isSuccess: true, data });
const round = (value: number, digits = 4) => Number(value.toFixed(digits));
const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);
const average = (values: readonly number[]) => sum(values) / Math.max(values.length, 1);
const median = (values: readonly number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;
/** 1순위를 겨룬 수. AI 투찰가는 참여 업체에 한 곳을 더 넣고 채점한다. */
const competitorsOf = ({ opening, bid }: Scored) => opening.bids.length + ("bidder" in bid ? 0 : 1);
const expectedCount = (entries: readonly Scored[]) => sum(entries.map(({ bid }) => bid.probability));
const averageCount = (entries: readonly Scored[]) => sum(entries.map((entry) => 1 / competitorsOf(entry)));
const multipleOf = (entries: readonly Scored[]) => round(expectedCount(entries) / Math.max(averageCount(entries), 1e-9), 2);
const amountAt = (opening: WorldOpening, rate: number) => bidPriceAt(worldRuleOf(opening), rate).bidAmount;
const isWinner = ({ openingRank }: WorldResult) => openingRank === 1;
const isFirst = ({ bid }: Scored) => isWinner(bid);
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
  const forecasts = entries.flatMap(({ opening }) => (opening.forecast ? [{ opening, bid: opening.forecast }] : []));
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
      forecast: forecasts.length ? { openingCount: forecasts.length, expectedFirstPlaceCount: round(expectedCount(forecasts)), averageMultiple: multipleOf(forecasts), bidderExpectedFirstPlaceCount: round(expectedCount(entries.filter(({ opening }) => opening.forecast))) } : null,
    },
    rateZones: zonesOf(entries.map(({ opening }) => opening), rates).map((fromRate) => ({ fromRate, plannedPriceShare: expectedShare(entries.map(({ opening }) => opening), fromRate), bidShare: rates.filter((rate) => inZone(rate, fromRate)).length / Math.max(rates.length, 1) })),
    rateBands: entries.length === 0 ? [] : ([[null, 99], [99, 100], [100, 101], [101, null]] as const).map(([fromRate, toRate]) => {
      const isIn = (rate: number) => (fromRate === null || rate >= fromRate) && (toRate === null || rate < toRate);
      const inBand = entries.filter(({ bid }) => isIn(bid.rate));
      return { fromRate, toRate, bidCount: inBand.length, companyShare: everyRate.filter(isIn).length / everyRate.length, averageMultiple: inBand.length ? multipleOf(inBand) : null, belowMinimumCount: inBand.filter(({ bid }) => bid.position === "BELOW_MINIMUM").length };
    }),
    history: entries.slice(-100).map(({ opening, bid }) => ({ bidNoticeId: opening.bidNoticeId, openedOn: opening.openedOn, noticeName: opening.noticeName, plannedPriceRate: round(opening.plannedPriceRate), bidRate: round(bid.rate), position: bid.position, openingRank: bid.openingRank, forecast: forecastOf(opening) })),
    // 횟수가 같으면 최근에 투찰한 기관이 먼저다.
    agencies: [...groupBy([...entries].reverse(), ({ opening }) => opening.agency)].sort(([, a], [, b]) => b.length - a.length).slice(0, 5).map(([agency, group]) => ({ agencyId: agency.agencyId, agencyName: agency.agencyName, bidCount: group.length, firstPlaceCount: group.filter(isFirst).length, averageMultiple: multipleOf(group) })),
    rivals: [...met].sort(([rivalA, a], [rivalB, b]) => b.length - a.length || rivalA.bidderId - rivalB.bidderId).slice(0, 5).map(([rival, group]) => ({ bidderId: rival.bidderId, companyName: rival.companyName, metCount: group.length, aheadCount: group.filter(({ bid, other }) => isAhead(bid, other)).length })),
  };
}

const forecastOf = ({ forecast }: WorldOpening) => forecast && { rate: round(forecast.rate), position: forecast.position, openingRank: forecast.openingRank, sameAmountCompanyCount: 1 };

const openingRow = ({ opening, bid }: Entry): PerformanceOpening => ({
  bidNoticeId: opening.bidNoticeId, openedOn: opening.openedOn, noticeName: opening.noticeName, agencyName: opening.agency.agencyName, companyCount: opening.bids.length,
  plannedPriceRate: round(opening.plannedPriceRate), bidRate: round(bid.rate), bidAmount: amountAt(opening, bid.rate), position: bid.position, openingRank: bid.openingRank, belowMinimumOrder: bid.belowMinimumOrder,
  firstPlaceProbability: round(bid.probability, 6), averageMultiple: round(bid.probability * opening.bids.length, 2),
  forecast: forecastOf(opening),
});

function rankingOf(openings: readonly WorldOpening[]): BidderRanking {
  const bidders = readAnalysisWorld().bidders.map((bidder) => ({ bidder, entries: entriesOf(openings, bidder.bidderId) })).filter(({ entries }) => entries.length >= MINIMUM_RANKED_BIDS)
    .sort((a, b) => expectedCount(b.entries) / averageCount(b.entries) - expectedCount(a.entries) / averageCount(a.entries)).slice(0, 100)
    .map(({ bidder, entries }, index): RankedBidder => ({
      rank: index + 1, bidderId: bidder.bidderId, companyName: bidder.companyName, mainRegion: bidder.mainRegion, bidCount: entries.length, averageMultiple: multipleOf(entries),
      expectedFirstPlaceCount: round(expectedCount(entries)), averageFirstPlaceCount: round(averageCount(entries)), firstPlaceCount: entries.filter(isFirst).length,
    }));
  return { ...periodOf(openings), minimumBidCount: MINIMUM_RANKED_BIDS, bidders };
}

function agencySummaries(openings: readonly WorldOpening[]): AgencySummary[] {
  return [...groupBy(openings, ({ agency }) => agency)].map(([agency, group]) => ({
    agencyId: agency.agencyId, agencyName: agency.agencyName, openingCount: group.length, medianCompanyCount: median(group.map(({ bids }) => bids.length)), averageRate: round(average(group.map(({ plannedPriceRate }) => plannedPriceRate))),
  })).sort((a, b) => b.openingCount - a.openingCount || a.agencyId - b.agencyId);
}

function agencyAnalysisOf(openings: readonly WorldOpening[], { agencyId, agencyName }: WorldAgency): AgencyAnalysis {
  const group = openings.filter(({ agency }) => agency.agencyId === agencyId);
  const [found] = agencySummaries(group);
  if (!found) return { agencyId, agencyName, ...periodOf(openings), summary: null, zones: [], history: [], months: [], numbers: [], regulars: [], gaps: [] };
  const rates = group.map(({ plannedPriceRate }) => plannedPriceRate);
  const bids = group.flatMap((opening) => opening.bids.map((bid) => ({ opening, bid })));
  const byBidder = [...groupBy(bids, ({ bid }) => bid.bidder)];
  const winners = byBidder.map(([, entries]) => entries.filter(isFirst).length);
  const gapsIn = (from: number, to: number | null) => group.filter((opening) => opening.bids.length >= from && (to === null || opening.bids.length <= to)).flatMap((opening) => opening.bids.filter(({ openingRank }) => openingRank === 1).map(({ rate }) => rate - opening.plannedPriceRate));
  return {
    agencyId, agencyName, ...periodOf(group),
    summary: {
      openingCount: found.openingCount, medianCompanyCount: found.medianCompanyCount, averageRate: found.averageRate, medianRate: round(median(rates)),
      recentAverageRate: rates.length < ENOUGH_OPENINGS ? null : round(average(rates.slice(-ENOUGH_OPENINGS))), reservePriceRange: group[0].agency.range,
      drawVerdict: group.filter((opening) => opening.bids.length > ENOUGH_OPENINGS).length < ENOUGH_OPENINGS ? "TOO_FEW" : "AS_EXPECTED",
      newcomerShare: round(byBidder.length / bids.length), repeatedWinnerShare: round(sum(winners.filter((count) => count >= 2)) / Math.max(sum(winners), 1)),
    },
    zones: zonesOf(group).map((fromRate) => ({ fromRate, openingCount: rates.filter((rate) => inZone(rate, fromRate)).length, expectedShare: zoneShare(group[0].agency.range, fromRate), companyShare: bids.filter(({ bid }) => inZone(bid.rate, fromRate)).length / bids.length })),
    history: group.slice(-100).map((opening) => ({ bidNoticeId: opening.bidNoticeId, openedOn: opening.openedOn, noticeName: opening.noticeName, plannedPriceRate: round(opening.plannedPriceRate), firstPlaceRate: round(opening.bids.find(({ openingRank }) => openingRank === 1)?.rate ?? 0) || null, companyCount: opening.bids.length })),
    months: [...groupBy(group, ({ openedOn }) => openedOn.slice(0, 7))].map(([month, items]) => {
      const values = items.map(({ plannedPriceRate }) => plannedPriceRate);
      return { month, openingCount: items.length, averageRate: round(average(values)), lowestRate: round(Math.min(...values)), highestRate: round(Math.max(...values)), medianCompanyCount: median(items.map((item) => item.bids.length)) };
    }),
    numbers: Array.from({ length: 15 }, (_, index) => ({ number: index + 1, drawnCount: group.filter(({ drawnNumbers }) => drawnNumbers.includes(index + 1)).length })),
    regulars: byBidder.sort(([bidderA, a], [bidderB, b]) => b.length - a.length || bidderA.bidderId - bidderB.bidderId).slice(0, 10).map(([bidder, entries]) => ({ bidderId: bidder.bidderId, companyName: bidder.companyName, bidCount: entries.length, firstPlaceCount: entries.filter(isFirst).length, averageMultiple: multipleOf(entries) })),
    gaps: ([[1, 50], [51, 100], [101, 200], [201, null]] as const).map(([fromCompanyCount, toCompanyCount]) => ({ fromCompanyCount, toCompanyCount, openingCount: gapsIn(fromCompanyCount, toCompanyCount).length, medianGap: round(median(gapsIn(fromCompanyCount, toCompanyCount))) })).filter(({ openingCount }) => openingCount > 0),
  };
}

function scorecardOf(openings: readonly WorldOpening[]): ForecastScorecard {
  const entries = openings.flatMap((opening) => (opening.forecast ? [{ opening, bid: opening.forecast, predicted: opening.forecast.predictedProbability }] : []));
  const winners = entries.flatMap(({ opening }) => opening.bids.filter(isWinner).map((bid) => ({ opening, bid })));
  const scoreOf = (group: readonly Scored[]) => ({
    openingCount: group.length, averageMultiple: multipleOf(group),
    belowMinimumShare: group.filter(({ bid }) => bid.position === "BELOW_MINIMUM").length / group.length, topTenShare: group.filter(({ bid }) => bid.openingRank !== null && bid.openingRank <= 10).length / group.length,
  });
  const betterShareOf = (group: readonly Scored[]) => {
    const won = group.flatMap(({ opening, bid }) => opening.bids.filter(isWinner).map((winner) => bid.probability > winner.probability));
    return won.length ? won.filter(Boolean).length / won.length : null;
  };
  return {
    summary: {
      ...periodOf(entries.map(({ opening }) => opening)), openingCount: entries.length, backtestOpeningCount: entries.filter(({ opening }) => opening.openedOn < FORECAST_STARTED_ON).length,
      expectedFirstPlaceCount: round(expectedCount(entries)), averageFirstPlaceCount: round(averageCount(entries)), averageMultiple: multipleOf(entries), firstPlaceCount: entries.filter(isFirst).length,
      actualFirstPlaceMultiple: multipleOf(winners), companyCountErrorRatio: 1.7, companyCountCoverage: 0.85,
    },
    byType: [...groupBy(entries, ({ opening }) => opening.agency.bidType)].map(([bidType, group]) => ({
      bidType, ...scoreOf(group),
    })).sort((a, b) => b.openingCount - a.openingCount),
    byMonth: [...groupBy(entries, ({ opening }) => opening.openedOn.slice(0, 7))].map(([month, group]) => ({ month, ...scoreOf(group), betterThanFirstPlaceShare: betterShareOf(group) })),
    byWeek: [...groupBy(entries, ({ opening }) => mondayOf(opening.openedOn))].map(([weekStart, group]) => ({ weekStart, openingCount: group.length, averageMultiple: multipleOf(group) })),
    calibration: ([[0, 0.01], [0.01, 0.03], [0.03, 0.06], [0.06, null]] as const).map(([fromProbability, toProbability]) => {
      const group = entries.filter(({ predicted }) => predicted >= fromProbability && (toProbability === null || predicted < toProbability));
      return { fromProbability, toProbability, openingCount: group.length, predictedCount: round(sum(group.map(({ predicted }) => predicted))), expectedCount: round(expectedCount(group)), actualCount: group.filter(isFirst).length };
    }).filter(({ openingCount }) => openingCount > 0),
    recent: entries.slice(-10).reverse().map(({ opening, bid }) => ({ bidNoticeId: opening.bidNoticeId, openedOn: opening.openedOn, noticeName: opening.noticeName, companyCount: opening.bids.length, forecastRate: round(bid.rate), forecastAmount: amountAt(opening, bid.rate), plannedPriceRate: round(opening.plannedPriceRate), position: bid.position, openingRank: bid.openingRank, sameAmountCompanyCount: 1, averageMultiple: round(bid.probability * competitorsOf({ opening, bid }), 2) })),
  };
}

/** 공고 상세에 보이는 값을 공고 목록의 이름으로 옮긴다. */
function listRowOf(notice: WorldNotice) {
  const { sourceKey, header, amount, procedure, agencies, eligibility, schedule } = readMenuNotice(notice.bidNoticeId)!;
  return {
    ...sourceKey, ...schedule, notice, noticeName: header.noticeName, bidType: header.bidType, contractMethod: procedure.contractMethod, basePrice: amount.basePrice, estimatedPrice: amount.estimatedPrice,
    noticeAgencyName: agencies.noticeAgency.name, demandAgencyName: agencies.demandAgency.name, representativeIndustry: eligibility.industries[0] ?? null,
    participationRegionDisplayName: eligibility.participationRegionDisplayName, participationRegionCount: eligibility.participationRegions.length, resultSummary: null,
  };
}

/** 아직 마감하지 않은 공고의 AI 투찰가를 서버처럼 고르고 세운다. 검색어와 맞춤 조건은 공고 목록과 같은 방법으로 견준다. analysis-empty 화면에서는 아직 예측이 하나도 없다. */
function forecastListOf(params: URLSearchParams, scenario: string, saved: PersonalBidNoticeFilterSnapshot | null): ForecastListPage {
  const bidType = params.get("bidType"), sort = params.get("sort"), page = Number(params.get("page")), size = Number(params.get("size"));
  const conditions = serializePublicBidListQuery(buildPublicBidListQuery(readPublicBidListUrlState(new URLSearchParams({ keyword: params.get("keyword") ?? "" })), saved));
  const open = scenario === "analysis-empty" ? [] : readAnalysisWorld().notices.filter(({ closesAt }) => Date.parse(closesAt) > Date.now());
  const found = filterBidRows(open.map(listRowOf), conditions).filter((row) => !bidType || row.bidType === bidType).map(({ notice }) => ({ notice, forecast: forecastOfNotice(notice) }));
  if (sort === "AVERAGE_MULTIPLE" || sort === "FIRST_PLACE_PROBABILITY") {
    const key = sort === "AVERAGE_MULTIPLE" ? "averageMultiple" : "firstPlaceProbability";
    found.sort((a, b) => b.forecast.recommended[key] - a.forecast.recommended[key]);
  }
  const notices = found.slice(page * size, (page + 1) * size).map(({ notice, forecast }): ForecastListItem => {
    const { bidNoticeId, noticeName, closesAt, baseAmount, agency: { agencyName, bidType: noticeBidType } } = notice;
    const { recommended, expectedCompanyCount, expectedCompanyCountLow, expectedCompanyCountHigh } = forecast;
    return { bidNoticeId, noticeName, bidType: noticeBidType, agencyName, closesAt, forecast: { baseAmount, recommended, expectedCompanyCount, expectedCompanyCountLow, expectedCompanyCountHigh } };
  });
  return { notices, page, size, totalElements: found.length, totalPages: Math.ceil(found.length / size) };
}

/** 투찰 분석과 AI 예측 메뉴의 응답을 가상의 개찰 세계에서 센다. analysis-empty 화면에서는 우리 회사가 아직 한 번도 투찰하지 않았다. */
export const createAnalysisPagesFixtureHandler = (scenario: string, hasCompany: () => boolean, readPersonalFilter: () => Promise<PersonalBidNoticeFilterSnapshot>): LiveFixtureHandler => async (url, init) => {
  if (url.pathname === "/api/v1/bid-notices/forecast-scorecard") return ok(scorecardOf(readAnalysisWorld().openings));
  if (!url.pathname.startsWith("/api/v1/bid-analysis/")) return null;
  const path = url.pathname, params = url.searchParams, openings = openingsOf(params);
  if (path === "/api/v1/bid-analysis/forecasts") return ok(forecastListOf(params, scenario, params.get("matchedOnly") === "true" ? await readPersonalFilter() : null));
  const bidder = /^\/api\/v1\/bid-analysis\/(?:my-company|bidders\/(\d+))\/(performance|openings)$/.exec(path);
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
  if (path === "/api/v1/bid-analysis/bidder-rankings") return ok(rankingOf(openings));
  if (path === "/api/v1/bid-analysis/bidder-searches") {
    const { keyword } = JSON.parse(String(init.body)) as { keyword: string };
    // 서버처럼 숫자 열 자리면 사업자번호로, 아니면 이름으로 찾고 투찰은 최근 1년을 센다.
    const businessNumber = keyword.replaceAll("-", ""), isNumber = /^\d{10}$/.test(businessNumber), lastYear = openingsOf(new URLSearchParams({ months: "12" }));
    return ok(readAnalysisWorld().bidders.filter((found) => (isNumber ? businessNumberOf(found) === businessNumber : found.companyName.includes(keyword))).slice(0, 10)
      .map(({ bidderId, companyName, mainRegion }) => ({ bidderId, companyName, mainRegion, bidCount: entriesOf(lastYear, bidderId).length })));
  }
  const agency = /^\/api\/v1\/bid-analysis\/agencies(?:\/(\d+))?$/.exec(path);
  if (agency?.[1]) {
    const chosen = readAnalysisWorld().agencies.find(({ agencyId }) => agencyId === Number(agency[1]));
    return chosen ? ok(agencyAnalysisOf(openings, chosen)) : Response.json({ isSuccess: false }, { status: 404 });
  }
  if (agency) return ok(agencySummaries(openings).filter(({ agencyName }) => agencyName.includes(params.get("keyword") ?? "")));
  return null;
};
