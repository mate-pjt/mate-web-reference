import { fetchBidApiData } from "@/data/bids/api-client";
import type { BidPriceConditions } from "./bid-price-conditions";

/** 계산기에 채울 공고의 금액 조건을 읽는다. 로그인하지 않아도 볼 수 있다. */
export async function loadBidPriceConditions(bidNoticeId: number, signal: AbortSignal) {
  return (await fetchBidApiData(`/api/v1/bid-notices/${bidNoticeId}/bid-price-conditions`, { signal })) as BidPriceConditions;
}
