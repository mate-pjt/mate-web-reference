import {
  mapIndustrySearchResponse,
  mapPublicBidListResponse,
  mapRegionMetadataResponse,
} from "./api-mapper";
import { fetchBidApiData } from "./api-client";
import type {
  BidIndustryOption,
  BidRegionOption,
  PublicBidListQuery,
  PublicBidListResult,
} from "./contracts";
import { serializePublicBidListQuery } from "./query";

export async function loadPublicBidList(
  query: PublicBidListQuery,
  signal: AbortSignal,
): Promise<PublicBidListResult> {
  const params = serializePublicBidListQuery(query);
  const data = await fetchBidApiData(`/api/v1/bid-notices?${params.toString()}`, {
    signal,
  });
  return mapPublicBidListResponse(data, query.view);
}

export async function loadBidRegions(
  signal: AbortSignal,
): Promise<readonly BidRegionOption[]> {
  return mapRegionMetadataResponse(
    await fetchBidApiData("/api/v1/regions", { signal }),
  );
}

export async function searchBidIndustries(
  keyword: string,
  signal: AbortSignal,
): Promise<readonly BidIndustryOption[]> {
  const params = new URLSearchParams();
  if (keyword.trim()) params.set("keyword", keyword.trim());
  const query = params.size > 0 ? `?${params.toString()}` : "";
  return mapIndustrySearchResponse(
    await fetchBidApiData(`/api/v1/industries${query}`, { signal }),
  );
}
