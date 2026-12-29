import type { PublicBidType } from "@/data/bids/contracts";

/** 예측을 만들 수 없는 이유까지 성공 응답의 status로 구분한다. */
export type BidForecastStatus = "AVAILABLE" | "PREPARING" | "BID_CLOSED" | "BASE_AMOUNT_MISSING" | "RESERVE_PRICE_NOT_USED" | "LOWER_LIMIT_MISSING" | "NOT_ENOUGH_OPENINGS";

export type BidForecastResult = { readonly status: BidForecastStatus; readonly forecast: BidForecast | null };

export type BidForecast = {
  readonly recommended: ForecastBid;
  /** 참여 업체가 1순위를 똑같이 나눠 가진다고 볼 때의 확률(0~1). 평균 대비 배율의 기준이다. */
  readonly averageProbability: number;
  readonly expectedCompanyCount: number;
  /** 실제 참여 수가 열에 여덟 번 들어오는 범위 */
  readonly expectedCompanyCountLow: number;
  readonly expectedCompanyCountHigh: number;
  readonly similarOpeningCount: number;
  readonly learnedFrom: string;
  readonly learnedUntil: string;
  readonly generatedAt: string;
  /** 예정가격이 나올 수 있는 사정률을 0.1%p로 나눈 구간. 낮은 사정률부터다. */
  readonly zones: readonly ForecastZone[];
  /** 같은 범위를 0.05%p로 나눈 칸마다의 1순위 확률. 낮은 사정률부터다. */
  readonly chances: readonly ForecastChance[];
  /** 1순위 확률이 높은 0.1%p 구간 10개. 확률이 높은 순서다. */
  readonly topZones: readonly ForecastTopZone[];
};

export type ForecastBid = {
  readonly rate: number;
  readonly bidAmount: number;
  readonly firstPlaceProbability: number;
  readonly averageMultiple: number;
  readonly belowMinimumProbability: number;
};

export type ForecastZone = { readonly fromRate: number; readonly plannedPriceShare: number; readonly companyShare: number };

export type ForecastChance = { readonly fromRate: number; readonly firstPlaceProbability: number };

export type ForecastTopZone = ForecastBid & { readonly rank: number; readonly fromRate: number; readonly companyShare: number };

export type ForecastSort = "CLOSING_SOON" | "AVERAGE_MULTIPLE" | "FIRST_PLACE_PROBABILITY";

/** 예측이 있는 마감 전 공고 하나 */
export type ForecastListItem = {
  readonly bidNoticeId: number;
  readonly noticeName: string;
  readonly bidType: PublicBidType;
  readonly agencyName: string | null;
  readonly closesAt: string;
  /** 예측을 만든 뒤 조건이 바뀌어 지금은 투찰금액을 계산할 수 없으면 null이다. */
  readonly forecast: ForecastSummary | null;
};

/** 공고 하나를 볼 때와 같은 금액이다. */
export type ForecastSummary = {
  readonly baseAmount: number;
  readonly recommended: ForecastBid;
  readonly expectedCompanyCount: number;
  readonly expectedCompanyCountLow: number;
  readonly expectedCompanyCountHigh: number;
};

/** page는 0부터 센다. */
export type ForecastListPage = { readonly notices: readonly ForecastListItem[]; readonly page: number; readonly size: number; readonly totalElements: number; readonly totalPages: number };

export const CHANCE_WIDTH = 0.05;
// 지난 개찰 18,096건으로 확인했다. 2,679건에 이런 구간이 있었고, 그리로 옮기면 실제 1순위 확률은 낮아지지 않으면서 하한선 미달은 83%에서 6%로 줄었다.
const SAFER_CHANCE_SHARE = 0.85;
const SAFER_MISS_GAP = 0.2;

/** 추천 금액보다 1순위 확률은 조금 낮지만 하한선 미달이 훨씬 적은 구간을 찾는다. 그런 구간이 없으면 null이다. */
export function saferZoneOf({ recommended, topZones }: BidForecast): ForecastTopZone | null {
  const zones = topZones.filter((zone) => zone.firstPlaceProbability >= recommended.firstPlaceProbability * SAFER_CHANCE_SHARE
    && zone.belowMinimumProbability <= recommended.belowMinimumProbability - SAFER_MISS_GAP);
  return zones.length ? zones.reduce((safest, zone) => (zone.belowMinimumProbability < safest.belowMinimumProbability ? zone : safest)) : null;
}

/** 이 사정률이 든 칸의 1순위 확률을 찾는다. 예측 범위 밖이면 null이다. */
export function firstPlaceChanceAt(forecast: BidForecast, rate: number): number | null {
  const index = Math.floor((rate - forecast.chances[0].fromRate) / CHANCE_WIDTH + 1e-6);
  return forecast.chances[index]?.firstPlaceProbability ?? null;
}
