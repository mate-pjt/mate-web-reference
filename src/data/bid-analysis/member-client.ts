import { fetchBidApiData } from "@/data/bids/api-client";

/** 로그인해야 볼 수 있는 투찰 분석 API를 부른다. */
export function fetchMemberAnalysis(accessToken: string, path: string, init: RequestInit): Promise<unknown> {
  return fetchBidApiData(`/api/v1/bid-analysis${path}`, { ...init, headers: { ...init.headers, Authorization: `Bearer ${accessToken}` } });
}
