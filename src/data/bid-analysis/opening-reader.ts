import { fetchBidApiData } from "@/data/bids/api-client";
import type { OpeningSummary } from "./opening-types";

/** 회차 전체의 요약. 계산할 수 없는 회차도 성공 응답이며 status에 이유가 담긴다. */
export async function loadOpeningSummary(bidNoticeId: number, bidResultId: number, signal: AbortSignal) {
  return (await fetchBidApiData(`/api/v1/bid-notices/${bidNoticeId}/bid-results/${bidResultId}/analysis`, { signal })) as OpeningSummary;
}
