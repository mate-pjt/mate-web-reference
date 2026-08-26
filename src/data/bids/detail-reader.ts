import {
  mapBidAttachmentListResponse,
  mapBidBaseAmountSectionResponse,
  mapBidConstructionCapabilityResponse,
  mapBidPurchaseItemSectionResponse,
  mapBidResultSectionResponse,
  mapPublicBidDetailResponse,
  mapRelatedBidNoticeResponse,
} from "./detail-api-mapper";
import { buildBidApiUrl, fetchBidApiData } from "./api-client";

export async function loadPublicBidDetail(bidNoticeId: number, bidClsfcNo?: string) {
  const query = classificationQuery(bidClsfcNo);
  return mapPublicBidDetailResponse(
    await fetchBidApiData(`/api/v1/bid-notices/${bidNoticeId}${query}`),
  );
}

export async function loadBidAttachments(bidNoticeId: number, signal?: AbortSignal) {
  return mapBidAttachmentListResponse(
    await fetchBidApiData(`/api/v1/bid-notices/${bidNoticeId}/attachments`, { signal }),
  );
}

export async function loadBidBaseAmounts(
  bidNoticeId: number,
  bidClsfcNo?: string,
  signal?: AbortSignal,
) {
  return mapBidBaseAmountSectionResponse(
    await fetchBidApiData(
      `/api/v1/bid-notices/${bidNoticeId}/base-amounts${classificationQuery(bidClsfcNo)}`,
      { signal },
    ),
  );
}

export async function loadBidPurchaseItems(
  bidNoticeId: number,
  bidClsfcNo?: string,
  signal?: AbortSignal,
) {
  const params = new URLSearchParams({ page: "0", size: "100" });
  if (bidClsfcNo) params.set("bidClsfcNo", bidClsfcNo);
  return mapBidPurchaseItemSectionResponse(
    await fetchBidApiData(
      `/api/v1/bid-notices/${bidNoticeId}/purchase-items?${params.toString()}`,
      { signal },
    ),
  );
}

export async function loadBidConstructionCapabilityLimits(
  bidNoticeId: number,
  signal?: AbortSignal,
) {
  return mapBidConstructionCapabilityResponse(
    await fetchBidApiData(
      `/api/v1/bid-notices/${bidNoticeId}/construction-capability-limits`,
      { signal },
    ),
  );
}

export async function loadBidResults(
  bidNoticeId: number,
  bidClsfcNo?: string,
  signal?: AbortSignal,
) {
  return mapBidResultSectionResponse(
    await fetchBidApiData(
      `/api/v1/bid-notices/${bidNoticeId}/bid-results${classificationQuery(bidClsfcNo)}`,
      { signal },
    ),
  );
}

export async function loadRelatedBidNotices(
  bidNoticeId: number,
  bidClsfcNo?: string,
  signal?: AbortSignal,
) {
  const params = new URLSearchParams({ page: "0", size: "3" });
  if (bidClsfcNo) params.set("bidClsfcNo", bidClsfcNo);
  return mapRelatedBidNoticeResponse(
    await fetchBidApiData(
      `/api/v1/bid-notices/${bidNoticeId}/related-notices?${params.toString()}`,
      { signal },
    ),
  );
}

export function bidAttachmentContentUrl(
  bidNoticeId: number,
  attachmentId: number,
  disposition: "inline" | "attachment",
) {
  const params = new URLSearchParams({ disposition });
  return buildBidApiUrl(
    `/api/v1/bid-notices/${bidNoticeId}/attachments/${attachmentId}/content?${params.toString()}`,
  );
}

function classificationQuery(bidClsfcNo?: string): string {
  if (!bidClsfcNo) return "";
  return `?${new URLSearchParams({ bidClsfcNo }).toString()}`;
}
