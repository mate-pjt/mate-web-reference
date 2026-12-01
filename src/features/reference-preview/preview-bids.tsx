"use client";
import { FigmaBidDetail } from "./figma-bid-detail";
export { FigmaBidList as PreviewBids } from "./figma-bid-list";
export function PreviewBidDetail({ id }: { id: number }) {
  return <FigmaBidDetail key={id} frameId={id % 3 === 0 ? "2196:21663" : id % 3 === 2 ? "2196:17153" : "2181:69353"} />;
}
