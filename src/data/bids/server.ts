import "server-only";

import { mockBidReader } from "./mock-reader";
import { publicBidHttpReader } from "./http-reader";
import { loadPublicBidDetail } from "./detail-reader";
import type { BidListQuery, BidReader, PublicBidListQuery } from "./contracts";

const bidReader: BidReader = mockBidReader;

export async function getHomeBids() {
  const result = await publicBidHttpReader.getBidList({ view: "ALL", sort: "noticePublishedAt,desc", bidTypes: [], regionCodes: [], industryCodes: [], contractMethods: [], regionOnly: false, jointContract: "ALL", page: 1, size: 10 });
  return result.items.slice(0, 9);
}

/** Step 2·3에서 새 목록 UI가 교체되기 전까지 기존 화면을 유지하는 조회다. */
export function getLegacyBidList(query: BidListQuery) {
  return bidReader.getBidList(query);
}

export function getBidDetail(bidId: number, bidClsfcNo?: string) {
  return loadPublicBidDetail(bidId, bidClsfcNo);
}

export function getBidFilterOptions() {
  return bidReader.getFilterOptions();
}

/** 새 분류 행 목록 계약의 실제 Backend 조회 진입점이다. */
export function getBidList(query: PublicBidListQuery) {
  return publicBidHttpReader.getBidList(query);
}

export function getBidRegions() {
  return publicBidHttpReader.getRegions();
}

export function getBidIndustries(keyword?: string) {
  return publicBidHttpReader.getIndustries(keyword);
}
