import type { BidPriceRule } from "@/data/bid-analysis/bid-price";
import type { BidAmountPosition } from "@/data/bid-analysis/opening-types";
import { COMBINATION_COUNT, forEachCombination, plannedPriceBounds, reservePriceIntervals, type ReservePriceRange } from "@/data/bid-analysis/reserve-price-draw";

type BidType = "CONSTRUCTION" | "SERVICE" | "GOODS";
export type WorldBidder = { readonly bidderId: number; readonly companyName: string; readonly mainRegion: string; readonly usualRate: number; readonly spread: number; readonly activity: number };
export type WorldAgency = { readonly agencyId: number; readonly agencyName: string; readonly bidType: BidType; readonly range: ReservePriceRange; readonly usualCompanyCount: number };
/** 어느 개찰에 금액 하나를 넣었을 때의 결과 */
export type WorldResult = { readonly rate: number; readonly position: BidAmountPosition; readonly openingRank: number | null; readonly belowMinimumOrder: number | null; readonly probability: number };
export type WorldBid = WorldResult & { readonly bidder: WorldBidder };
export type WorldOpening = {
  readonly bidNoticeId: number; readonly openedOn: string; readonly noticeName: string; readonly agency: WorldAgency; readonly baseAmount: number;
  readonly plannedPriceRate: number; readonly bids: readonly WorldBid[];
  /** 예비가격 15개의 사정률. 번호 순서대로고, drawnNumbers의 네 번호가 뽑혔다. */
  readonly reserveRates: readonly number[]; readonly drawnNumbers: readonly number[];
  /** 업체가 아니라 AI 투찰가를 한 곳 더 넣어 본 결과다. 지난 개찰만 보고 예측한 1순위 확률을 함께 둔다. */
  readonly forecast: (WorldResult & { readonly predictedProbability: number }) | null;
};

/** 아직 투찰을 마감하지 않은 공고. AI 예측 화면에 나온다. */
export type WorldNotice = {
  readonly bidNoticeId: number; readonly closesAt: string; readonly noticeName: string; readonly agency: WorldAgency; readonly baseAmount: number;
  /** 예측을 공고마다 다르게 꾸미는 값. 예상 참여 업체 수, 금액에 따라 1순위 확률이 갈리는 정도, 좋은 금액이 옮겨 간 칸 수다. */
  readonly companyCount: number; readonly contrast: number; readonly shift: number;
  /** 맞춤 조건에 맞는다고 정해 둔 공고 */
  readonly isMatched: boolean;
};

export const MY_BIDDER_ID = 1;
/** 업체를 찾을 때 쓰는 가상의 사업자번호. 우리 회사는 회사 화면의 번호이고, 나머지는 실제 번호와 겹치지 않게 000으로 시작한다. 서버처럼 응답에는 담지 않는다. */
export const businessNumberOf = ({ bidderId }: WorldBidder) => (bidderId === MY_BIDDER_ID ? "3058178663" : String(bidderId).padStart(10, "0"));
/** 가상 공고의 투찰 조건. A값과 순공사원가 규칙이 없는 공고로 꾸민다. */
export const worldRuleOf = ({ baseAmount }: Pick<WorldOpening, "baseAmount">): BidPriceRule => ({ baseAmount, lowerLimitRate: 89.745, aValue: 0, pureConstructionCost: null });
/** 이날부터는 개찰 전에 예측했고, 그 전 개찰은 개찰이 끝난 뒤에 예측했다고 본다. */
export const FORECAST_STARTED_ON = "2026-11-23";
export const mondayOf = (day: string) => {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
};
/** 어느 미리보기에서 열어도 같은 공고가 나오게, 피그마 목록의 공고 2,719건 뒤에서 번호를 시작한다. */
const FIRST_NOTICE_ID = 10_000;
const OPENING_COUNT = 220;
/** 조회 기간을 바꾸면 결과도 달라지게, 열두 달을 골라야 보이는 개찰을 몇 건 더 둔다. */
const OLDER_OPENING_COUNT = 30;
const FIRST_UPCOMING_ID = 20_000;
const UPCOMING_COUNT = 26;
const CLOSING_HOURS = [10, 11, 14, 17];
const CANDIDATE_STEP = 0.05;
const LEARNING_OPENINGS = 12;
/** 평소와 달리 멀리 벗어난 금액을 넣는 비율과 그 폭(%p). 실제 개찰에도 이런 투찰이 섞여 있다. */
const FAR_BIDS = { share: 0.1, spread: 1.2 };

const firstNames = "가온 나래 다온 라온 마루 바른 새론 아람 자람 한빛 해솔 누리 도담 미르 보람 소담 온새 이든 우람 초록 푸른 하람 예솔 참빛 늘봄".split(" ");
const lastNames = "건설 토건 종합건설 이엔씨 산업개발 상하수도 설비 개발 기업 엔지니어링 이앤지 환경건설".split(" ");
const regions = "대전광역시 충청남도 충청북도 세종특별자치시 경상남도 전북특별자치도 경기도 서울특별시".split(" ");
const agencies: readonly WorldAgency[] = ([
  ["한빛시", "CONSTRUCTION", 3, 130], ["가람군", "CONSTRUCTION", 3, 95], ["새솔시 상수도사업본부", "CONSTRUCTION", 3, 70], ["누리도 교육청", "CONSTRUCTION", 3, 110],
  ["가온국토관리소", "CONSTRUCTION", 2, 150], ["새솔대학교", "SERVICE", 2, 40], ["한빛시 시설관리공단", "SERVICE", 3, 32], ["누리산림관리소", "SERVICE", 2, 26],
  ["가람군 보건소", "GOODS", 3, 14], ["누리도 소방본부", "GOODS", 3, 18],
] as const).map(([agencyName, bidType, range, usualCompanyCount], index) => ({ agencyId: index + 1, agencyName, bidType, range, usualCompanyCount }));
const works: Record<BidType, readonly string[]> = {
  CONSTRUCTION: ["하수관로 정비공사", "도로 보수공사", "체육관 환경개선공사", "배수지 방수공사", "교실 바닥 교체공사", "소하천 정비공사"],
  SERVICE: ["청사 청소용역", "시설물 정밀점검 용역", "조경 유지관리 용역", "설계용역"],
  GOODS: ["관급자재 구매", "비상용품 구매", "차량 부품 구매"],
};

/** 가상의 업체와 기관이 겨룬 개찰을 만든다. 분석 화면의 모든 숫자를 이 한 세계에서 세어 서로 어긋나지 않게 한다. */
function createWorld() {
  let state = 212;
  const random = () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
  const normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
  const pick = <T,>(values: readonly T[]) => values[Math.floor(random() * values.length)];
  const bidders: WorldBidder[] = Array.from({ length: firstNames.length * lastNames.length }, (_, index) => ({
    bidderId: index + 1,
    companyName: index + 1 === MY_BIDDER_ID ? "(주)파인엠이에스" : `${index % 3 ? "(주)" : ""}${firstNames[index % firstNames.length]}${lastNames[(index * 7) % lastNames.length]}`,
    mainRegion: index + 1 === MY_BIDDER_ID ? "대전광역시" : pick(regions),
    usualRate: 99.92 + normal() * 0.35, spread: 0.2 + random() * 0.5, activity: index + 1 === MY_BIDDER_ID ? 0.35 : random() ** 3 + 0.05,
  }));
  const openings: WorldOpening[] = [];
  const candidateChances = new Map<WorldOpening, readonly number[]>();
  for (let index = 0; index < OPENING_COUNT + OLDER_OPENING_COUNT; index += 1) {
    const agency = agencies[Math.floor(random() ** 1.5 * agencies.length)];
    const reserveRates = reservePriceIntervals(agency.range).map(({ from, to }) => from + (to - from) * random()).map((rate) => ({ rate, order: random() })).sort((a, b) => a.order - b.order).map(({ rate }) => rate);
    const drawnNumbers = reserveRates.map((_, number) => ({ number: number + 1, order: random() })).sort((a, b) => a.order - b.order).slice(0, 4).map(({ number }) => number);
    const averageOf = (rates: readonly number[]) => rates.reduce((sum, rate) => sum + rate, 0) / rates.length;
    const plannedPriceRate = averageOf(drawnNumbers.map((number) => reserveRates[number - 1]));
    const plannedRates: number[] = [];
    forEachCombination(reserveRates.length, (combination) => plannedRates.push(averageOf(combination.map((position) => reserveRates[position]))));
    plannedRates.sort((a, b) => a - b);
    const wanted = Math.max(Math.round(agency.usualCompanyCount * Math.exp(normal() * 0.45)), 3);
    const rates = bidders.map((bidder) => ({ bidder, order: random() / bidder.activity })).sort((a, b) => a.order - b.order).slice(0, wanted)
      .map(({ bidder }) => ({ bidder, rate: bidder.usualRate + normal() * (random() < FAR_BIDS.share ? FAR_BIDS.spread : bidder.spread) })).sort((a, b) => a.rate - b.rate);
    const evaluate = (rate: number, others: readonly number[]) => {
      const below = others[lowerBound(others, rate) - 1] ?? -Infinity;
      return (lowerBound(plannedRates, rate) - lowerBound(plannedRates, below)) / COMBINATION_COUNT;
    };
    const sorted = rates.map(({ rate }) => rate);
    const missed = lowerBound(sorted, plannedPriceRate);
    const resultAt = (rate: number): WorldResult => {
      const eligible = rate >= plannedPriceRate;
      const place = lowerBound(sorted, rate);
      return { rate, probability: evaluate(rate, sorted), position: eligible ? "ELIGIBLE" : "BELOW_MINIMUM", openingRank: eligible ? place - missed + 1 : null, belowMinimumOrder: eligible ? null : Math.max(missed - place, 1) };
    };
    const bids = rates.map(({ bidder, rate }) => ({ bidder, ...resultAt(rate) }));
    const bounds = plannedPriceBounds(agency.range);
    const candidates = Array.from({ length: Math.floor((bounds.to - bounds.from) / CANDIDATE_STEP) }, (_, step) => bounds.from + (step + 0.5) * CANDIDATE_STEP);
    const day = new Date(index < OPENING_COUNT ? Date.UTC(2026, 9, 19 + Math.floor((index / OPENING_COUNT) * 47)) : Date.UTC(2026, 1, 2 + index - OPENING_COUNT));
    // 토요일과 일요일의 개찰은 다음 월요일로 옮긴다.
    if (day.getUTCDay() % 6 === 0) day.setUTCDate(day.getUTCDate() + (day.getUTCDay() ? 2 : 1));
    const openedOn = day.toISOString().slice(0, 10);
    // 서버처럼, 개찰이 끝난 뒤에 예측할 때는 그 주가 시작하기 전까지 열린 개찰만 배운다.
    const learnedUntil = openedOn < FORECAST_STARTED_ON ? mondayOf(openedOn) : openedOn;
    const past = openings.filter((opening) => opening.openedOn < learnedUntil && opening.agency.bidType === agency.bidType && opening.agency.range === agency.range);
    const scores = candidates.map((_, step) => past.reduce((sum, opening) => sum + (candidateChances.get(opening)?.[step] ?? 0), 0));
    const bestScore = Math.max(...scores);
    const forecastRate = index >= OPENING_COUNT || past.length < LEARNING_OPENINGS ? null : candidates[scores.indexOf(bestScore)];
    const opening: WorldOpening = {
      bidNoticeId: FIRST_NOTICE_ID + index, openedOn, agency, plannedPriceRate, reserveRates, drawnNumbers, bids,
      noticeName: `2026년 ${agency.agencyName} ${pick(works[agency.bidType])}`, baseAmount: Math.round(Math.exp(17.5 + random() * 3) / 10_000) * 10_000,
      forecast: forecastRate === null ? null : { ...resultAt(forecastRate), predictedProbability: bestScore / past.length },
    };
    candidateChances.set(opening, candidates.map((rate) => evaluate(rate, sorted)));
    openings.push(opening);
  }
  // 내일부터 하루에 세 건씩 낮 시간에 마감한다.
  const today = new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10);
  const notices = Array.from({ length: UPCOMING_COUNT }, (_, index): WorldNotice => {
    const agency = pick(agencies), day = new Date(Date.parse(today) + (1 + Math.floor(index / 3)) * 86_400_000).toISOString().slice(0, 10);
    return {
      bidNoticeId: FIRST_UPCOMING_ID + index, closesAt: `${day}T${CLOSING_HOURS[index % CLOSING_HOURS.length]}:00:00+09:00`, agency, isMatched: index % 4 === 1,
      noticeName: `${day.slice(0, 4)}년 ${agency.agencyName} ${pick(firstNames)}지구 ${pick(works[agency.bidType])}`, baseAmount: Math.round(Math.exp(17.5 + random() * 3) / 10_000) * 10_000,
      companyCount: Math.max(Math.round(agency.usualCompanyCount * Math.exp(normal() * 0.35)), 3), contrast: 0.7 + random() * 1.1, shift: (agency.range === 2 ? -13 : -4) + Math.round((random() - 0.5) * 12),
    };
  }).sort((a, b) => a.closesAt.localeCompare(b.closesAt));
  return { bidders, agencies, openings: openings.sort((a, b) => a.openedOn.localeCompare(b.openedOn)), notices };
}

/** 정렬된 값에서 target 이상이 처음 나오는 자리 */
function lowerBound(sorted: readonly number[], target: number): number {
  let low = 0;
  let high = sorted.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (sorted[middle] < target) low = middle + 1;
    else high = middle;
  }
  return low;
}

let world: ReturnType<typeof createWorld> | undefined;
export const readAnalysisWorld = () => (world ??= createWorld());
/** 투찰 분석 메뉴에 나온 공고면 그 개찰을, 다른 미리보기의 공고면 undefined를 돌려준다. */
export const findWorldOpening = (bidNoticeId: number) => (bidNoticeId < FIRST_NOTICE_ID ? undefined : readAnalysisWorld().openings.find((opening) => opening.bidNoticeId === bidNoticeId));
/** AI 예측 목록에 나온 공고면 그 공고를, 다른 미리보기의 공고면 undefined를 돌려준다. */
export const findWorldNotice = (bidNoticeId: number) => (bidNoticeId < FIRST_UPCOMING_ID ? undefined : readAnalysisWorld().notices.find((notice) => notice.bidNoticeId === bidNoticeId));
