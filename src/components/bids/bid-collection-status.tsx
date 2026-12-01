import type { BidNoticeSectionCollectionStateApiResponse } from "@/data/bids/api-types";
import { formatDateTime } from "./bid-detail-presentation";

export function collectionStatusText(state: Pick<BidNoticeSectionCollectionStateApiResponse, "status" | "freshness">): string | null {
  if (state.status === "FAILED" || state.status === "PARTIALLY_FAILED") return "일부 정보를 수집하지 못했어요. 마지막으로 확인된 정보가 표시될 수 있어요.";
  if (state.freshness === "STALE") return "최신 내용 확인 중이에요. 이전에 수집한 정보를 표시하고 있어요.";
  if (state.status === "PENDING" || state.status === "PROCESSING") return "정보를 수집하고 있어요.";
  if (state.status === "NOT_REQUESTED" || state.freshness === "NO_SUCCESS") return "아직 수집된 정보가 없어요.";
  return null;
}

export function BidCollectionStatus({ state, label, onRetry }: { state: BidNoticeSectionCollectionStateApiResponse; label?: string; onRetry?: () => void }) {
  const message = collectionStatusText(state);
  if (!message) return null;
  return <div role="status" className="mb-3 rounded-lg bg-amber-50 p-3 text-sm text-grayscale-700">{label ? <strong>{label} · </strong> : null}{message}{state.lastSuccessfulAt ? <span className="mt-1 block text-xs">마지막 확인 {formatDateTime(state.lastSuccessfulAt)}</span> : null}{onRetry ? <button className="ml-2 underline" onClick={onRetry}>다시 확인</button> : null}</div>;
}
