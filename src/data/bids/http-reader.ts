import "server-only";

import {
  mapIndustrySearchResponse,
  mapPublicBidListResponse,
  mapRegionMetadataResponse,
} from "./api-mapper";
import { fetchBidApiData } from "./api-client";
import type { PublicBidReader } from "./contracts";
import { serializePublicBidListQuery } from "./query";

export const publicBidHttpReader: PublicBidReader = {
  async getBidList(query) {
    const params = serializePublicBidListQuery(query);
    const data = await fetchBidApiData(`/api/v1/bid-notices?${params.toString()}`);
    return mapPublicBidListResponse(data, query.view);
  },

  async getRegions() {
    return mapRegionMetadataResponse(await fetchBidApiData("/api/v1/regions"));
  },

  async getIndustries(keyword) {
    const params = new URLSearchParams();
    if (keyword?.trim()) params.set("keyword", keyword.trim());
    const query = params.size > 0 ? `?${params.toString()}` : "";
    return mapIndustrySearchResponse(
      await fetchBidApiData(`/api/v1/industries${query}`),
    );
  },
};
