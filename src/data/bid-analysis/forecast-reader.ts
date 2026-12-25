import type { BidForecastResult } from "./forecast-types";
import { fetchMemberAnalysis } from "./member-client";

/** AI 투찰가를 읽는다. 로그인이 필요하고, 만들 수 없는 공고도 성공 응답이며 status에 이유가 담긴다. */
export async function loadBidForecast(accessToken: string, bidNoticeId: number, signal: AbortSignal) {
  return (await fetchMemberAnalysis(accessToken, `/bid-notices/${bidNoticeId}/forecast`, { signal })) as BidForecastResult;
}
