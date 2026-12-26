import type { BidForecastResult, ForecastListPage, ForecastSort } from "./forecast-types";
import { fetchMemberAnalysis } from "./member-client";
import type { AnalysisBidType } from "./performance-types";

export type ForecastListQuery = {
  readonly bidType: AnalysisBidType;
  /** 비어 있으면 모든 공고에서 찾는다. */
  readonly keyword: string;
  /** 계정의 맞춤 조건에 맞는 공고만 고른다. */
  readonly matchedOnly: boolean;
  readonly sort: ForecastSort;
  /** 0부터 센다. */
  readonly page: number;
};

const LIST_PAGE_SIZE = 20;

/** AI 투찰가를 읽는다. 로그인이 필요하고, 만들 수 없는 공고도 성공 응답이며 status에 이유가 담긴다. */
export async function loadBidForecast(accessToken: string, bidNoticeId: number, signal: AbortSignal) {
  return (await fetchMemberAnalysis(accessToken, `/bid-notices/${bidNoticeId}/forecast`, { signal })) as BidForecastResult;
}

/** 마감 전 공고의 AI 투찰가를 모아 읽는다. 예측을 만들 수 없는 공고는 담기지 않는다. */
export async function loadForecasts(accessToken: string, { bidType, keyword, matchedOnly, sort, page }: ForecastListQuery, signal: AbortSignal) {
  const params = new URLSearchParams({ matchedOnly: String(matchedOnly), sort, page: String(page), size: String(LIST_PAGE_SIZE) });
  if (bidType !== "ALL") params.set("bidType", bidType);
  if (keyword) params.set("keyword", keyword);
  return (await fetchMemberAnalysis(accessToken, `/forecasts?${params}`, { signal })) as ForecastListPage;
}
