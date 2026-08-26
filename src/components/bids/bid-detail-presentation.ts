import type { BidNoticeSectionCollectionStateApiResponse } from "@/data/bids/api-types";
import type {
  BidDetailValueAvailability,
  PublicBidDetailApiResponse,
} from "@/data/bids/detail-api-types";

const numberFormatter = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 4 });

export const bidTypeLabels = {
  CONSTRUCTION: "공사",
  SERVICE: "용역",
  GOODS: "물품",
} as const;

export const bidStatusLabels = {
  NORMAL: "일반",
  MODIFIED: "변경",
  CANCELLED: "취소",
  REBID: "재입찰",
} as const;

export const contractMethodLabels = {
  GENERAL: "일반경쟁",
  LIMITED: "제한경쟁",
  NOMINATION: "지명경쟁",
  PRIVATE: "수의계약",
} as const;

export function buildBidDetailTitle(detail: PublicBidDetailApiResponse): string {
  const context = detail.classificationContext;
  if (context.selectedBidClsfcNo && context.knownClassificationCount >= 2) {
    return `${detail.header.noticeName} [${context.selectedBidClsfcNo}분류]`;
  }
  return detail.header.noticeName;
}

export function formatAmount(value: number | null): string {
  return value === null ? "-" : `${numberFormatter.format(value)}원`;
}

export function presentAmountByAvailability(
  value: number | null,
  availability: BidDetailValueAvailability,
): string {
  if (value !== null) return formatAmount(value);
  if (availability === "SOURCE_NOT_PROVIDED") return "미공개";
  if (availability === "NOT_APPLICABLE") return "해당 없음";
  if (availability === "INCOMPLETE_INPUT" || availability === "INVALID_SOURCE") {
    return "확인 필요";
  }
  return "확인 중";
}

export function formatNumber(value: number | null): string {
  return value === null ? "-" : numberFormatter.format(value);
}

export function formatPercent(value: number | null): string {
  return value === null ? "-" : `${numberFormatter.format(value)}%`;
}

export function formatDate(value: string | null): string {
  return formatDateParts(value, false);
}

export function formatDateTime(value: string | null): string {
  return formatDateParts(value, true);
}

export function presentCollectionState(
  state: BidNoticeSectionCollectionStateApiResponse | null | undefined,
): string {
  if (!state || state.status === "NOT_REQUESTED" || state.status === "PENDING" || state.status === "PROCESSING") {
    return "확인 중";
  }
  if (state.status === "FAILED" || state.status === "PARTIALLY_FAILED") return "확인 필요";
  return state.freshness === "STALE" ? "갱신 중" : "확인 완료";
}

export function appendCollectionState(
  value: string,
  state: BidNoticeSectionCollectionStateApiResponse | null | undefined,
): string {
  if (!state) return value;
  if (state.status === "PENDING" || state.status === "PROCESSING") return `${value} · 갱신 중`;
  if (state.status === "FAILED" || state.status === "PARTIALLY_FAILED") return `${value} · 확인 필요`;
  return value;
}

export function presentBaseAmount(detail: PublicBidDetailApiResponse): string {
  if (detail.amount.basePrice !== null) {
    return appendCollectionState(
      formatAmount(detail.amount.basePrice),
      detail.amount.baseAmountCollectionState,
    );
  }
  const state = detail.amount.baseAmountCollectionState;
  if (state.status === "FAILED" || state.status === "PARTIALLY_FAILED") return "확인 필요";
  if (state.status === "PENDING" || state.status === "PROCESSING" || state.status === "NOT_REQUESTED") {
    return "확인 중";
  }
  if (detail.amount.baseAmountPublicationStatus === "UNCHECKED") return "미공개";
  return detail.amount.baseAmountPublicationStatus === "RECHECK_EXHAUSTED" ? "확인 필요" : "미공개";
}

export function presentBooleanMetadata(
  metadata: { readonly value: boolean | null; readonly availability: string },
  trueLabel: string,
  falseLabel: string,
): string {
  if (metadata.value === true) return trueLabel;
  if (metadata.value === false) return falseLabel;
  return metadata.availability === "NOT_PROVIDED" ? "미제공" : "확인 중";
}

export function presentRegion(detail: PublicBidDetailApiResponse): string {
  const eligibility = detail.eligibility;
  if (eligibility.participationRegionDisplayName) {
    return appendCollectionState(
      eligibility.participationRegionDisplayName,
      eligibility.participationRegionCollectionState,
    );
  }
  if (eligibility.participationRegionStatus === "NO_ROWS") return "지역 제한 없음";
  return presentCollectionState(eligibility.participationRegionCollectionState);
}

export function presentIndustries(detail: PublicBidDetailApiResponse): readonly string[] {
  if (detail.eligibility.industries.length > 0) {
    return detail.eligibility.industries.map((industry) =>
      industry.code ? `${industry.name} (${industry.code})` : industry.name
    );
  }
  if (detail.eligibility.licenseLimitStatus === "NO_ROWS") return ["업종 제한 없음"];
  return [presentCollectionState(detail.eligibility.licenseLimitCollectionState)];
}

export function deadlineCopy(value: string | null): { readonly label: string; readonly value: string } {
  if (!value) return { label: "입찰마감", value: "일정 미제공" };
  const deadline = new Date(value);
  const diff = deadline.getTime() - Date.now();
  if (Number.isNaN(deadline.getTime())) return { label: "입찰마감", value: "일정 미제공" };
  if (diff <= 0) return { label: "입찰마감", value: "마감됨" };
  const days = Math.floor(diff / 86_400_000);
  const hours = Math.floor((diff % 86_400_000) / 3_600_000);
  return { label: "입찰마감", value: `D-${days} · ${hours}시간 남음` };
}

function formatDateParts(value: string | null, withTime: boolean): string {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    ...(withTime ? { hour: "2-digit", minute: "2-digit", hourCycle: "h23" as const } : {}),
  }).formatToParts(date);
  const valueOf = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  const day = `${valueOf("year")}.${valueOf("month")}.${valueOf("day")}`;
  return withTime ? `${day} ${valueOf("hour")}:${valueOf("minute")}` : day;
}
