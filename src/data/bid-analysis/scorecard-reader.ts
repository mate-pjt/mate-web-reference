import { fetchBidApiData } from "@/data/bids/api-client";
import type { ForecastScorecard } from "./scorecard-types";

/** 로그인하지 않아도 볼 수 있다. */
export async function loadForecastScorecard(signal: AbortSignal) {
  return (await fetchBidApiData("/api/v1/bid-notices/forecast-scorecard", { signal })) as ForecastScorecard;
}
