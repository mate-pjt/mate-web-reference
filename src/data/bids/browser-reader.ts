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
  categoryCode?: string,
): Promise<readonly BidIndustryOption[]> {
  const params = new URLSearchParams();
  if (keyword.trim()) params.set("keyword", keyword.trim());
  if (categoryCode) params.set("categoryCode", categoryCode);
  const query = params.size > 0 ? `?${params.toString()}` : "";
  return mapIndustrySearchResponse(
    await fetchBidApiData(`/api/v1/industries${query}`, { signal }),
  );
}

export type BidIndustryCategory = { code: string; name: string; displayMode: "VISIBLE" | "SEARCH_ONLY"; sortOrder: number; industryCount: number };
export async function loadBidIndustryCategories(signal: AbortSignal): Promise<readonly BidIndustryCategory[]> {
  const raw = await fetchBidApiData("/api/v1/industries/categories", { signal }) as { categories?: unknown };
  if (!Array.isArray(raw.categories)) throw new TypeError("Invalid industry categories");
  return raw.categories.map((item: unknown) => {
    if (!item || typeof item !== "object") throw new TypeError("Invalid industry category");
    const c = item as BidIndustryCategory;
    if (typeof c.code !== "string" || typeof c.name !== "string" || !["VISIBLE", "SEARCH_ONLY"].includes(c.displayMode) || !Number.isInteger(c.sortOrder) || !Number.isSafeInteger(c.industryCount)) throw new TypeError("Invalid industry category fields");
    return c;
  }).sort((a, b) => a.sortOrder - b.sortOrder);
}
