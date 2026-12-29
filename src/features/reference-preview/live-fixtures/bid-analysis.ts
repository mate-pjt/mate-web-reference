import { bidPriceAt, bidPriceFrom, rateOfBidAmount, type BidPriceRule } from "@/data/bid-analysis/bid-price";
import { bidPriceRuleOf, drawRangeOf, type BidPriceConditions } from "@/data/bid-analysis/bid-price-conditions";
import type { BidForecastResult } from "@/data/bid-analysis/forecast-types";
import type { BidNoticeAnalysis, OpeningPosition } from "@/data/bid-analysis/notice-analysis";
import { createForecastFixture, forecastOfNotice } from "./bid-forecast";
import { everyDrawOutcome, firstPlaceCombinations, openingOutcomeAt, plannedPriceOf } from "./opening-calculation";
import type { BidAmountOutcome, MyCompanyOpening, OpeningCompany, OpeningLadderRow, OpeningPlannedPrice, OpeningSummary } from "@/data/bid-analysis/opening-types";
import { COMBINATION_COUNT, reservePriceIntervals } from "@/data/bid-analysis/reserve-price-draw";
import type { PublicBidDetailApiResponse } from "@/data/bids/detail-api-types";
import { readReferenceBidDetail, readReferenceResult } from "@/data/reference-preview/bids";
import type { LiveFixtureHandler } from "@/data/reference-preview/live-transport";
import { findWorldNotice, findWorldOpening, readAnalysisWorld, worldRuleOf, type WorldNotice, type WorldOpening } from "./analysis-world";

// 공고 조건만 교육 자료의 공사 예시와 같고, 예비가격과 업체는 모두 지어낸 값이다. A값과 순공사원가가 있어서 공사 공고에만 붙인다.
const analysisRule: BidPriceRule = { baseAmount: 656_260_000, lowerLimitRate: 89.745, aValue: 42_208_397, pureConstructionCost: 548_051_654 };

const isConstruction = (detail: PublicBidDetailApiResponse) => detail.header.bidType === "CONSTRUCTION";

/** 투찰 분석과 AI 예측 메뉴의 표에서 누른 공고. 그 공고의 이름, 기관, 금액, 날짜로 답한다. 예시 공고면 undefined다. */
export function readMenuNotice(bidNoticeId: number): PublicBidDetailApiResponse | undefined {
  const opening = findWorldOpening(bidNoticeId), notice: WorldOpening | WorldNotice | undefined = opening ?? findWorldNotice(bidNoticeId);
  if (!notice) return undefined;
  const example = readReferenceBidDetail(), { agencyName: name, bidType } = notice.agency, { baseAmount, lowerLimitRate } = worldRuleOf(notice);
  const closesAt = "closesAt" in notice ? notice.closesAt : `${notice.openedOn}T10:00:00+09:00`, closingHour = Number(closesAt.slice(11, 13));
  const daysBefore = (days: number, hour: number) => `${new Date(Date.parse(closesAt.slice(0, 10)) - days * 86_400_000).toISOString().slice(0, 10)}T${String(hour).padStart(2, "0")}:00:00+09:00`;
  return {
    ...example, id: bidNoticeId, sourceKey: { bidNtceNo: `R26BK${String(bidNoticeId).padStart(8, "0")}`, bidNtceOrd: "000" },
    header: { ...example.header, noticeName: notice.noticeName, bidType, status: "NORMAL", noticeChangedAt: null, changeReason: null, referenceNumber: null },
    amount: { ...example.amount, basePrice: baseAmount, estimatedPrice: Math.round(baseAmount / 1.1), budgetAmount: baseAmount, lowerBoundRate: lowerLimitRate, pureConstructionCost: null },
    agencies: { ...example.agencies, noticeAgency: { ...example.agencies.noticeAgency, name }, demandAgency: { ...example.agencies.demandAgency, name } },
    schedule: { noticePublishedAt: daysBefore(opening ? 7 : 14, 9), bidQualificationRegistrationDeadlineAt: daysBefore(1, 18), bidBeginAt: daysBefore(3, 10), bidCloseAt: closesAt, openAt: daysBefore(0, closingHour + 1) },
  };
}

/** 분석 미리보기에서 공고 상세의 금액도 같은 조건으로 맞춘다. */
export function withAnalysisNotice(detail: PublicBidDetailApiResponse): PublicBidDetailApiResponse {
  if (!isConstruction(detail)) return detail;
  return { ...detail, amount: { ...detail.amount, basePrice: analysisRule.baseAmount, estimatedPrice: 596_600_000, budgetAmount: 720_000_000, lowerBoundRate: analysisRule.lowerLimitRate, pureConstructionCost: analysisRule.pureConstructionCost } };
}

const COMPANY_COUNT = 509;
/** 참여 업체를 대신하지 않고 한 곳이 더 들어온다고 볼 때 넘기는 값 */
const NOT_A_BID = -1;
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

/** 투찰 성적 미리보기에도 있는 업체만 그 성적으로 이어 준다. */
const bidderIdOf = (name: string) => readAnalysisWorld().bidders.find(({ companyName }) => companyName.endsWith(name.replace("(주)", "")))?.bidderId ?? null;

type OpeningSource = { readonly rule: BidPriceRule; readonly random: () => number; readonly prices: readonly number[]; readonly drawCounts: readonly number[]; readonly amounts: readonly number[]; readonly companyOf: (index: number) => { readonly bidderId: number | null; readonly companyName: string } };

/** 교육 자료와 같은 조건의 공사에 많은 업체가 참여한 개찰 */
function exampleOpening(): OpeningSource {
  const rule = analysisRule, random = seededRandom(17);
  const normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
  const prices = reservePriceIntervals(3)
    .map(({ from, to }) => Math.round(((from + (to - from) * random()) * rule.baseAmount) / 10_000) * 100)
    .map((price) => ({ price, order: random() })).sort((a, b) => a.order - b.order).map(({ price }) => price);
  const drawCounts = prices.map(() => 52 + Math.floor(random() * 30));
  const amounts = Array.from({ length: COMPANY_COUNT }, () => bidPriceAt(rule, 99.93 + normal() * (random() < 0.8 ? 0.42 : 1)).lowerLimitAmount);
  const mine = 60;
  amounts[mine] = bidPriceAt(rule, 99.8735).lowerLimitAmount;
  amounts[211] = amounts[17];
  const names = "가온 나래 다온 라온 마루 바른 새론 아람 자람 한빛 해솔 누리 도담 미르 보람 소담 온새 이든 우람 초록 푸른 하람 예솔 참빛 늘봄".split(" ")
    .flatMap((first) => "건설 토건 종합건설 이엔씨 산업개발 상하수도 설비 개발 기업 엔지니어링 이앤지 환경건설".split(" ").map((last) => first + last));
  const nameOf = (index: number) => (index === mine ? MY_COMPANY : `${index % 3 ? "(주)" : ""}${names[(index * 137) % names.length]}${index >= names.length ? " 대전지점" : ""}`);
  return { rule, random, prices, drawCounts, amounts, companyOf: (index) => ({ bidderId: bidderIdOf(nameOf(index)), companyName: nameOf(index) }) };
}

/** 투찰 분석 메뉴에 나온 개찰. 표에서 본 업체와 금액이 공고 상세에서도 그대로 나온다. */
function menuOpening(opening: WorldOpening): OpeningSource {
  const rule = worldRuleOf(opening), random = seededRandom(opening.bidNoticeId), usualCount = Math.ceil((opening.bids.length * 2) / opening.reserveRates.length);
  return {
    rule, random, prices: opening.reserveRates.map((rate) => Math.round((rate / 100) * rule.baseAmount)),
    drawCounts: opening.reserveRates.map((_, index) => (opening.drawnNumbers.includes(index + 1) ? usualCount + 1 + Math.floor(random() * 3) : Math.floor(random() * (usualCount + 1)))),
    amounts: opening.bids.map(({ rate }) => bidPriceAt(rule, rate).bidAmount), companyOf: (index) => opening.bids[index].bidder,
  };
}

function createOpening({ rule, random, prices, drawCounts, amounts, companyOf }: OpeningSource) {
  const pick = <T,>(values: readonly T[]) => values[Math.floor(random() * values.length)];
  const drawn = prices.map((_, index) => index).sort((a, b) => drawCounts[b] - drawCounts[a] || a - b).slice(0, 4);
  const plannedPrice = plannedPriceOf(drawn.map((index) => prices[index]));
  const outcomes = everyDrawOutcome(rule, prices, amounts);
  const { minimumAmount } = openingOutcomeAt(rule, plannedPrice, amounts);
  const rateOf = (amount: number) => round(rateOfBidAmount(rule, amount), 4);
  const priceRateOf = (price: number) => round((price / rule.baseAmount) * 100, 4);
  const companies = amounts.map((bidAmount, index): OpeningCompany => {
    const combinationCount = firstPlaceCombinations(outcomes, bidAmount);
    const sameAmountCompanyCount = amounts.filter((amount) => amount === bidAmount).length;
    const firstPlaceProbability = combinationCount / COMBINATION_COUNT / sameAmountCompanyCount;
    const position = bidAmount < minimumAmount ? "BELOW_MINIMUM" : bidAmount > plannedPrice ? "ABOVE_PLANNED_PRICE" : "ELIGIBLE";
    const { bidderId, companyName } = companyOf(index);
    return {
      openingRank: null, bidderId, belowMinimumOrder: null, bidAmount, bidRate: rateOf(bidAmount), position, combinationCount, sameAmountCompanyCount, companyName,
      ceoName: pick([..."김이박최정강조윤장임"]) + pick([..."다하서지도시예준민유"]) + pick([..."온람윤우연진솔호별결"]),
      firstPlaceProbability: round(firstPlaceProbability, 6), averageMultiple: round(firstPlaceProbability * amounts.length, 2),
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
      companyCount: amounts.length, belowMinimumCompanyCount: byRank.filter((company) => company.position === "BELOW_MINIMUM").length,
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

/** 참고 화면에 없는 예비가격 범위는 ±3%로 꾸미고, 공사의 A값은 모르는 것으로 둔다. */
function priceConditions(scenario: string, bidNoticeId: number): BidPriceConditions {
  const upcoming = findWorldNotice(bidNoticeId);
  if (upcoming) {
    const { bidType, range } = upcoming.agency;
    return { ...worldRuleOf(upcoming), businessType: bidType, estimatedPrice: Math.round(upcoming.baseAmount / 1.1), reservePriceRangeBeginRate: -range, reservePriceRangeEndRate: range };
  }
  const detail = readReferenceBidDetail(bidNoticeId), { amount } = detail;
  const notice = {
    businessType: detail.header.bidType, estimatedPrice: amount.estimatedPrice, baseAmount: amount.basePrice, lowerLimitRate: amount.lowerBoundRate, reservePriceRangeBeginRate: -3, reservePriceRangeEndRate: 3,
    aValue: isConstruction(detail) ? null : 0, pureConstructionCost: isConstruction(detail) ? amount.pureConstructionCost : null,
  };
  return usesAnalysisNotice(scenario, bidNoticeId) ? { ...notice, ...analysisRule, estimatedPrice: 596_600_000 } : notice;
}

function forecastResult(scenario: string, bidNoticeId: number): BidForecastResult {
  if (scenario.includes("preparing")) return { status: "PREPARING", forecast: null };
  const upcoming = findWorldNotice(bidNoticeId);
  if (upcoming) return { status: "AVAILABLE", forecast: forecastOfNotice(upcoming) };
  const conditions = priceConditions(scenario, bidNoticeId), rule = bidPriceRuleOf(conditions), range = drawRangeOf(conditions);
  return rule && range ? { status: "AVAILABLE", forecast: createForecastFixture(rule, range) } : { status: "BASE_AMOUNT_MISSING", forecast: null };
}

const positionOf = ({ position, openingRank, belowMinimumOrder, sameAmountCompanyCount }: OpeningPosition): OpeningPosition => ({ position, openingRank, belowMinimumOrder, sameAmountCompanyCount });

/** 투찰 분석 메뉴의 공고와, 이름에 analysis가 든 상태의 공사 예시 공고만 개찰 결과와 분석을 함께 꾸민다. 다른 개찰은 예비가격이 없는 회차로 답한다. */
export function createBidAnalysisFixtureHandler(scenario: string): LiveFixtureHandler {
  const created = new Map<number, ReturnType<typeof createOpening>>();
  const hasOpening = (bidNoticeId: number) => Boolean(findWorldOpening(bidNoticeId)) || (scenario.includes("analysis") && !findWorldNotice(bidNoticeId) && isConstruction(readReferenceBidDetail(bidNoticeId)));
  const openingOf = (bidNoticeId: number) => {
    const menuNotice = findWorldOpening(bidNoticeId), key = menuNotice ? bidNoticeId : 0, known = created.get(key) ?? createOpening(menuNotice ? menuOpening(menuNotice) : exampleOpening());
    created.set(key, known);
    return known;
  };
  const mineOf = (bidNoticeId: number) => (scenario.includes("other") ? null : openingOf(bidNoticeId).mine);
  /** AI 투찰가를 그 개찰에 넣어 본 결과. 예측이 없던 개찰은 null이다. */
  const forecastOutcomeOf = (bidNoticeId: number) => {
    const menuNotice = findWorldOpening(bidNoticeId), forecast = menuNotice ? menuNotice.forecast && bidPriceAt(worldRuleOf(menuNotice), menuNotice.forecast.rate) : createForecastFixture(analysisRule, 3).recommended;
    return forecast && openingOf(bidNoticeId).amountOutcome(forecast.bidAmount, NOT_A_BID);
  };
  /** 목록과 알림 카드에 붙는 값. AI 투찰가와 개찰 결과가 공고 상세와 같다. */
  const noticeAnalysis = (bidNoticeId: number): BidNoticeAnalysis => {
    const { forecast } = forecastResult(scenario, bidNoticeId), isOpened = hasOpening(bidNoticeId), mine = isOpened ? mineOf(bidNoticeId) : null, outcome = isOpened ? forecastOutcomeOf(bidNoticeId) : null;
    return { bidNoticeId, forecast: forecast && { bidAmount: forecast.recommended.bidAmount, result: outcome && positionOf({ ...outcome, openingRank: outcome.expectedRank }) }, myCompanyResult: mine && positionOf(mine) };
  };
  return async (url) => {
    if (url.pathname === "/api/v1/bid-analysis/bid-notices") return ok((url.searchParams.get("ids") ?? "").split(",").map((id) => noticeAnalysis(Number(id))));
    const planned = /^\/api\/v1\/(?:bid-analysis\/)?bid-notices\/(\d+)\/(bid-price-conditions|forecast)$/.exec(url.pathname);
    if (planned) return ok(planned[2] === "forecast" ? forecastResult(scenario, Number(planned[1])) : priceConditions(scenario, Number(planned[1])));
    const matched = /^\/api\/v1\/(?:bid-analysis\/)?bid-notices\/(\d+)\/bid-results(?:\/\d+\/(.+))?$/.exec(url.pathname);
    if (!matched) return null;
    const bidNoticeId = Number(matched[1]), suffix = matched[2] ?? "bid-results", params = url.searchParams, menuNotice = findWorldOpening(bidNoticeId);
    const opening = () => openingOf(bidNoticeId);
    if (!hasOpening(bidNoticeId)) {
      return suffix === "analysis" ? ok({ status: "RESERVE_PRICE_MISSING", competition: null, draw: null } satisfies OpeningSummary)
        : suffix === "my-company" ? ok({ company: null } satisfies MyCompanyOpening) : null;
    }
    if (suffix === "analysis/forecast") return ok({ forecast: forecastOutcomeOf(bidNoticeId) });
    if (suffix === "analysis") return ok(scenario.includes("a-value") ? { status: "A_VALUE_UNKNOWN", competition: null, draw: null } : opening().summary);
    if (suffix === "analysis/companies") {
      const { rows, ...page } = pageOf(params.get("sort") === "PROBABILITY" ? opening().byProbability : opening().byRank, params);
      return ok({ ...page, companies: rows });
    }
    if (suffix === "analysis/ladder") return ok(pageOf(opening().ladder(Number(params.get("fromRate"))), params));
    if (suffix === "analysis/amount-outcome") return ok(opening().amountOutcome(Number(params.get("amount")), Number(params.get("replacedAmount"))));
    if (suffix === "analysis/draw-outcome") return ok(opening().drawOutcome((params.get("numbers") ?? "").split(",").map(Number)));
    if (suffix === "my-company") return ok({ company: mineOf(bidNoticeId) } satisfies MyCompanyOpening);
    const openedOn = menuNotice?.openedOn ?? "2026-10-23";
    const participants = opening().byRank.map((company) => ({
      rank: company.openingRank === null ? null : String(company.openingRank), companyName: company.companyName, ceoName: company.ceoName, bidAt: `${openedOn}T09:00:00+09:00`,
      bidRate: round((company.bidAmount / opening().plannedPrice) * 100, 3), bidAmount: company.bidAmount, resultRemark: company.resultRemark,
    }));
    if (suffix === "participants") {
      const { rows, ...page } = pageOf(participants, params);
      return ok({ ...page, bidNoticeId, participants: rows });
    }
    const reference = readReferenceResult().result, [first] = participants;
    return suffix !== "bid-results" ? null : ok({
      bidNoticeId, completeness: "RESULTS_AVAILABLE", classificationStates: [], noticeLevelState: { resultStatus: "NOT_PUBLISHED", plannedOpenAt: `${openedOn}T11:00:00+09:00`, recheck: null },
      sectionCollectionState: { status: "SUCCEEDED", reasonCode: "COLLECTION_COMPLETED", freshness: "CURRENT", lastAttemptedAt: `${openedOn}T12:00:00+09:00`, lastSuccessfulAt: `${openedOn}T12:00:00+09:00`, sourceVersionAt: `${openedOn}T12:00:00+09:00` },
      results: [{ ...reference, plannedOpenAt: `${openedOn}T11:00:00+09:00`, actualOpenAt: `${openedOn}T11:05:00+09:00`, participantCount: participants.length, openingFirstPlace: first, openingFirstPlaceIsWinner: true,
        winner: { ...reference.winner, companyName: first.companyName, ceoName: first.ceoName, successfulBidAmount: first.bidAmount, successfulBidRate: first.bidRate } }],
    });
  };
}
