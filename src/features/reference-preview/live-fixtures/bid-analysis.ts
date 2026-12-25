import { bidPriceAt, bidPriceFrom, rateOfBidAmount, type BidPriceRule } from "@/data/bid-analysis/bid-price";
import type { BidPriceConditions } from "@/data/bid-analysis/bid-price-conditions";
import { everyDrawOutcome, firstPlaceCombinations, openingOutcomeAt, plannedPriceOf } from "./opening-calculation";
import type { BidAmountOutcome, MyCompanyOpening, OpeningCompany, OpeningLadderRow, OpeningPlannedPrice, OpeningSummary } from "@/data/bid-analysis/opening-types";
import { COMBINATION_COUNT, reservePriceIntervals } from "@/data/bid-analysis/reserve-price-draw";
import type { PublicBidDetailApiResponse } from "@/data/bids/detail-api-types";
import { readReferenceBidDetail, readReferenceResult } from "@/data/reference-preview/bids";
import type { LiveFixtureHandler } from "@/data/reference-preview/live-transport";

// 공고 조건만 교육 자료의 공사 예시와 같고, 예비가격과 업체는 모두 지어낸 값이다. A값과 순공사원가가 있어서 공사 공고에만 붙인다.
const analysisRule: BidPriceRule = { baseAmount: 656_260_000, lowerLimitRate: 89.745, aValue: 42_208_397, pureConstructionCost: 548_051_654 };

const isConstruction = (detail: PublicBidDetailApiResponse) => detail.header.bidType === "CONSTRUCTION";

/** 분석 미리보기에서 공고 상세의 금액도 같은 조건으로 맞춘다. */
export function withAnalysisNotice(detail: PublicBidDetailApiResponse): PublicBidDetailApiResponse {
  if (!isConstruction(detail)) return detail;
  return { ...detail, amount: { ...detail.amount, basePrice: analysisRule.baseAmount, estimatedPrice: 596_600_000, budgetAmount: 720_000_000, lowerBoundRate: analysisRule.lowerLimitRate, pureConstructionCost: analysisRule.pureConstructionCost } };
}

const COMPANY_COUNT = 509;
/** 미리보기 계정의 회사도 이 개찰에 참여한 것으로 꾸민다. */
const MY_COMPANY = "(주)파인엠이에스";

const ok = (data: unknown) => Response.json({ isSuccess: true, data });
const round = (value: number, digits: number) => Number(value.toFixed(digits));

/** 같은 씨앗이면 언제나 같은 값이 나오는 난수. 화면을 다시 열어도 자료가 바뀌지 않는다. */
function seededRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

function createOpening(rule: BidPriceRule, seed: number, myRate: number) {
  const random = seededRandom(seed);
  const pick = <T,>(values: readonly T[]) => values[Math.floor(random() * values.length)];
  const normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
  const prices = reservePriceIntervals(3)
    .map(({ from, to }) => Math.round(((from + (to - from) * random()) * rule.baseAmount) / 10_000) * 100)
    .map((price) => ({ price, order: random() })).sort((a, b) => a.order - b.order).map(({ price }) => price);
  const drawCounts = prices.map(() => 52 + Math.floor(random() * 30));
  const drawn = prices.map((_, index) => index).sort((a, b) => drawCounts[b] - drawCounts[a] || a - b).slice(0, 4);
  const plannedPrice = plannedPriceOf(drawn.map((index) => prices[index]));

  const amounts = Array.from({ length: COMPANY_COUNT }, () => bidPriceAt(rule, 99.93 + normal() * (random() < 0.8 ? 0.42 : 1)).lowerLimitAmount);
  const mine = 60;
  amounts[mine] = bidPriceAt(rule, myRate).lowerLimitAmount;
  amounts[211] = amounts[17];
  const outcomes = everyDrawOutcome(rule, prices, amounts);
  const { minimumAmount } = openingOutcomeAt(rule, plannedPrice, amounts);
  const rateOf = (amount: number) => round(rateOfBidAmount(rule, amount), 4);
  const priceRateOf = (price: number) => round((price / rule.baseAmount) * 100, 4);
  const names = "가온 나래 다온 라온 마루 바른 새론 아람 자람 한빛 해솔 누리 도담 미르 보람 소담 온새 이든 우람 초록 푸른 하람 예솔 참빛 늘봄".split(" ")
    .flatMap((first) => "건설 토건 종합건설 이엔씨 산업개발 상하수도 설비 개발 기업 엔지니어링 이앤지 환경건설".split(" ").map((last) => first + last));
  const companies = amounts.map((bidAmount, index): OpeningCompany => {
    const combinationCount = firstPlaceCombinations(outcomes, bidAmount);
    const sameAmountCompanyCount = amounts.filter((amount) => amount === bidAmount).length;
    const firstPlaceProbability = combinationCount / COMBINATION_COUNT / sameAmountCompanyCount;
    const position = bidAmount < minimumAmount ? "BELOW_MINIMUM" : bidAmount > plannedPrice ? "ABOVE_PLANNED_PRICE" : "ELIGIBLE";
    return {
      openingRank: null, belowMinimumOrder: null, bidAmount, bidRate: rateOf(bidAmount), position, combinationCount, sameAmountCompanyCount,
      companyName: index === mine ? MY_COMPANY : `${index % 3 ? "(주)" : ""}${names[(index * 137) % names.length]}${index >= names.length ? " 대전지점" : ""}`,
      ceoName: pick([..."김이박최정강조윤장임"]) + pick([..."다하서지도시예준민유"]) + pick([..."온람윤우연진솔호별결"]),
      firstPlaceProbability: round(firstPlaceProbability, 6), averageMultiple: round(firstPlaceProbability * COMPANY_COUNT, 2),
      resultRemark: { ELIGIBLE: "정상", BELOW_MINIMUM: "낙찰하한선 미달", ABOVE_PLANNED_PRICE: "예가초과" }[position],
    };
  });
  const byRank = [
    ...companies.filter((company) => company.position === "ELIGIBLE").sort((a, b) => a.bidAmount - b.bidAmount).map((company, index) => ({ ...company, openingRank: index + 1 })),
    ...companies.filter((company) => company.position === "ABOVE_PLANNED_PRICE"),
    ...companies.filter((company) => company.position === "BELOW_MINIMUM").sort((a, b) => b.bidAmount - a.bidAmount).map((company, index) => ({ ...company, belowMinimumOrder: index + 1 })),
  ];
  const byProbability = [...byRank].sort((a, b) => b.firstPlaceProbability - a.firstPlaceProbability);

  const zoneOf = (rate: number) => Math.floor(rate * 10 + 1e-6);
  const plannedZones = outcomes.map((outcome) => zoneOf(priceRateOf(outcome.plannedPrice)));
  const [lowestZone, highestZone] = [Math.min(...plannedZones), Math.max(...plannedZones)];
  const steps = bidPriceFrom(rule, plannedPrice);
  const plannedPriceRow = (outcome: (typeof outcomes)[number]): OpeningPlannedPrice => {
    const firstPlaces = byRank.filter((company) => company.bidAmount === outcome.firstPlaceAmount);
    return {
      price: outcome.plannedPrice, rate: priceRateOf(outcome.plannedPrice), combinationCount: outcome.combinationCount, isActual: outcome.plannedPrice === plannedPrice, minimumAmount: outcome.minimumAmount,
      firstPlaceAmount: outcome.firstPlaceAmount, firstPlaceCompanyCount: firstPlaces.length, firstPlaceCompanyName: firstPlaces.length === 1 ? firstPlaces[0].companyName : null,
    };
  };
  const summary: OpeningSummary = {
    status: "AVAILABLE",
    competition: {
      baseAmount: rule.baseAmount, plannedPrice, plannedPriceRate: priceRateOf(plannedPrice), lowerLimitRate: rule.lowerLimitRate, aValue: rule.aValue,
      minimumAmount, minimumAmountBasis: steps.lowerLimitAmount >= minimumAmount ? "LOWER_LIMIT" : "PURE_CONSTRUCTION_COST",
      lowerLimitAmount: steps.lowerLimitAmount, constructionCostAmount: steps.constructionCostAmount,
      companyCount: COMPANY_COUNT, belowMinimumCompanyCount: byRank.filter((company) => company.position === "BELOW_MINIMUM").length,
      firstPlace: byRank[0], mostFavorable: byProbability[0],
      rateZones: Array.from({ length: highestZone - lowestZone + 1 }, (_, index) => {
        const zone = lowestZone + index;
        const combinations = (belongs: (outcome: (typeof outcomes)[number]) => boolean) => outcomes.filter(belongs).reduce((sum, outcome) => sum + outcome.combinationCount, 0);
        return {
          fromRate: zone / 10, companyCount: companies.filter((company) => zoneOf(company.bidRate) === zone).length,
          plannedPriceCombinationCount: combinations((outcome) => zoneOf(priceRateOf(outcome.plannedPrice)) === zone),
          firstPlaceCombinationCount: combinations((outcome) => outcome.firstPlaceAmount !== null && zoneOf(rateOf(outcome.firstPlaceAmount)) === zone),
        };
      }),
      companyCountBelowZones: companies.filter((company) => zoneOf(company.bidRate) < lowestZone).length,
      companyCountAboveZones: companies.filter((company) => zoneOf(company.bidRate) > highestZone).length,
    },
    draw: {
      reservePrices: prices.map((price, index) => ({ number: index + 1, price, rate: priceRateOf(price), isDrawn: drawn.includes(index), drawCount: drawCounts[index] })),
      averageRate: priceRateOf(prices.reduce((sum, price) => sum + price, 0) / prices.length),
      lowerCombinationCount: outcomes.filter((outcome) => outcome.plannedPrice < plannedPrice).reduce((sum, outcome) => sum + outcome.combinationCount, 0),
      sameCombinationCount: outcomes.find((outcome) => outcome.plannedPrice === plannedPrice)?.combinationCount ?? 0,
      lowestRate: priceRateOf(outcomes[0].plannedPrice), highestRate: priceRateOf(outcomes[outcomes.length - 1].plannedPrice),
    },
  };
  const ladder = (fromRate: number): OpeningLadderRow[] => [
    ...outcomes.filter((outcome) => zoneOf(priceRateOf(outcome.plannedPrice)) === zoneOf(fromRate)).map((outcome) => ({ at: outcome.minimumAmount, plannedPrice: plannedPriceRow(outcome), company: null })),
    ...byRank.filter((company) => zoneOf(company.bidRate) === zoneOf(fromRate)).map((company) => ({ at: company.bidAmount, plannedPrice: null, company })),
  ].sort((a, b) => a.at - b.at || Number(a.plannedPrice === null) - Number(b.plannedPrice === null)).map(({ plannedPrice: candidate, company }) => ({ plannedPrice: candidate, company }));
  const amountOutcome = (bidAmount: number, replacedAmount: number): BidAmountOutcome => {
    const replaced = amounts.indexOf(replacedAmount);
    const others = amounts.filter((_, index) => index !== replaced);
    const withMine = [...others, bidAmount];
    const combinationCount = firstPlaceCombinations(everyDrawOutcome(rule, prices, withMine), bidAmount);
    const sameAmountCompanyCount = withMine.filter((amount) => amount === bidAmount).length;
    const probability = combinationCount / COMBINATION_COUNT / sameAmountCompanyCount;
    const position = bidAmount < minimumAmount ? "BELOW_MINIMUM" : bidAmount > plannedPrice ? "ABOVE_PLANNED_PRICE" : "ELIGIBLE";
    return {
      bidAmount, bidRate: rateOf(bidAmount), position, combinationCount, sameAmountCompanyCount, firstPlaceProbability: round(probability, 6),
      expectedRank: position === "ELIGIBLE" ? others.filter((amount) => amount >= minimumAmount && amount < bidAmount).length + 1 : null,
      belowMinimumOrder: position === "BELOW_MINIMUM" ? others.filter((amount) => amount < minimumAmount && amount > bidAmount).length + 1 : null,
      averageMultiple: round(probability * withMine.length, 2),
    };
  };
  const drawOutcome = (numbers: readonly number[]) => {
    const price = plannedPriceOf(numbers.map((number) => prices[number - 1]));
    return outcomes.filter((outcome) => outcome.plannedPrice === price).map(plannedPriceRow)[0];
  };
  return { summary, byRank, byProbability, ladder, amountOutcome, drawOutcome, plannedPrice, mine: byRank.find((company) => company.companyName === MY_COMPANY) ?? null };
}

function pageOf<T>(rows: readonly T[], params: URLSearchParams) {
  const page = Number(params.get("page")) || 0, size = Number(params.get("size")) || 20;
  return { rows: rows.slice(page * size, (page + 1) * size), page, size, totalElements: rows.length, totalPages: Math.ceil(rows.length / size), hasNext: (page + 1) * size < rows.length };
}

const usesAnalysisNotice = (scenario: string, bidNoticeId: number) =>
  (scenario.includes("analysis") || scenario.includes("price")) && isConstruction(readReferenceBidDetail(bidNoticeId));

function priceConditions(scenario: string, bidNoticeId: number): BidPriceConditions {
  const detail = readReferenceBidDetail(bidNoticeId), { amount } = detail;
  const notice = {
    businessType: detail.header.bidType, estimatedPrice: amount.estimatedPrice, baseAmount: amount.basePrice, lowerLimitRate: amount.lowerBoundRate, reservePriceRangeBeginRate: null, reservePriceRangeEndRate: null,
    aValue: isConstruction(detail) ? null : 0, pureConstructionCost: isConstruction(detail) ? amount.pureConstructionCost : null,
  };
  return usesAnalysisNotice(scenario, bidNoticeId) ? { ...notice, ...analysisRule, estimatedPrice: 596_600_000, reservePriceRangeBeginRate: -3, reservePriceRangeEndRate: 3 } : notice;
}

/** 이름에 analysis가 든 상태의 공사 공고만 개찰 결과와 분석을 함께 꾸민다. 다른 개찰은 예비가격이 없는 회차로 답한다. */
export function createBidAnalysisFixtureHandler(scenario: string): LiveFixtureHandler {
  let created: ReturnType<typeof createOpening> | undefined;
  const opening = () => (created ??= createOpening(analysisRule, 17, 99.8735));
  return async (url) => {
    const planned = /^\/api\/v1\/bid-notices\/(\d+)\/bid-price-conditions$/.exec(url.pathname);
    if (planned) return ok(priceConditions(scenario, Number(planned[1])));
    const matched = /^\/api\/v1\/(?:bid-analysis\/)?bid-notices\/(\d+)\/bid-results(?:\/\d+\/(.+))?$/.exec(url.pathname);
    if (!matched) return null;
    const bidNoticeId = Number(matched[1]), suffix = matched[2] ?? "bid-results", params = url.searchParams;
    if (!scenario.includes("analysis") || !isConstruction(readReferenceBidDetail(bidNoticeId))) {
      return suffix === "analysis" ? ok({ status: "RESERVE_PRICE_MISSING", competition: null, draw: null } satisfies OpeningSummary)
        : suffix === "my-company" ? ok({ company: null } satisfies MyCompanyOpening) : null;
    }
    if (suffix === "analysis") return ok(scenario.includes("a-value") ? { status: "A_VALUE_UNKNOWN", competition: null, draw: null } : opening().summary);
    if (suffix === "analysis/companies") {
      const { rows, ...page } = pageOf(params.get("sort") === "PROBABILITY" ? opening().byProbability : opening().byRank, params);
      return ok({ ...page, companies: rows });
    }
    if (suffix === "analysis/ladder") return ok(pageOf(opening().ladder(Number(params.get("fromRate"))), params));
    if (suffix === "analysis/amount-outcome") return ok(opening().amountOutcome(Number(params.get("amount")), Number(params.get("replacedAmount"))));
    if (suffix === "analysis/draw-outcome") return ok(opening().drawOutcome((params.get("numbers") ?? "").split(",").map(Number)));
    if (suffix === "my-company") return ok({ company: scenario.includes("other") ? null : opening().mine } satisfies MyCompanyOpening);
    const participants = opening().byRank.map((company) => ({
      rank: company.openingRank === null ? null : String(company.openingRank), companyName: company.companyName, ceoName: company.ceoName, bidAt: "2026-10-23T09:00:00+09:00",
      bidRate: round((company.bidAmount / opening().plannedPrice) * 100, 3), bidAmount: company.bidAmount, resultRemark: company.resultRemark,
    }));
    if (suffix === "participants") {
      const { rows, ...page } = pageOf(participants, params);
      return ok({ ...page, bidNoticeId, participants: rows });
    }
    const reference = readReferenceResult().result, [first] = participants;
    return suffix !== "bid-results" ? null : ok({
      bidNoticeId, completeness: "RESULTS_AVAILABLE", classificationStates: [], noticeLevelState: { resultStatus: "NOT_PUBLISHED", plannedOpenAt: "2026-10-23T11:00:00+09:00", recheck: null },
      sectionCollectionState: { status: "SUCCEEDED", reasonCode: "COLLECTION_COMPLETED", freshness: "CURRENT", lastAttemptedAt: "2026-10-23T12:00:00+09:00", lastSuccessfulAt: "2026-10-23T12:00:00+09:00", sourceVersionAt: "2026-10-23T12:00:00+09:00" },
      results: [{ ...reference, plannedOpenAt: "2026-10-23T11:00:00+09:00", actualOpenAt: "2026-10-23T11:05:00+09:00", participantCount: participants.length, openingFirstPlace: first, openingFirstPlaceIsWinner: true,
        winner: { ...reference.winner, companyName: first.companyName, ceoName: first.ceoName, successfulBidAmount: first.bidAmount, successfulBidRate: first.bidRate } }],
    });
  };
}
