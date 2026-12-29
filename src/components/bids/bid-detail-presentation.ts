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

export const bidTypeTones = {
  CONSTRUCTION: "bg-primary-100 text-primary-400",
  SERVICE: "bg-[#eeffeb] text-[#24c304]",
  GOODS: "bg-[#fff7ec] text-[#ea570b]",
} as const;

export const bidStatusLabels = {
  NORMAL: "일반",
  MODIFIED: "변경",
  CANCELLED: "취소",
  REBID: "재입찰",
} as const;

export { contractMethodLabels } from "../../data/bids/contract-methods.ts";

export function buildBidDetailTitle(detail: PublicBidDetailApiResponse): string {
  const context = detail.classificationContext;
  if (context.selectedBidClsfcNo && context.knownClassificationCount >= 2) {
    return `${detail.header.noticeName} [${context.selectedBidClsfcNo}분류]`;
  }
  return detail.header.noticeName;
}

/** 공고 제목 아래 배지. 차수를 알 수 없는 정정 공고는 "정정"으로만 표시한다. 서버가 그리는 상세 화면에서 부르므로 "use client" 파일로 옮기면 안 된다. */
export function correctionBadgeLabel(bidNtceOrd: string): string {
  const round = Number(bidNtceOrd);
  return Number.isInteger(round) && round > 0 ? `${round}차 정정` : "정정";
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
  return "-";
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

export function presentBaseAmount(detail: PublicBidDetailApiResponse): string {
  if (detail.amount.basePrice !== null) {
    return formatAmount(detail.amount.basePrice);
  }
  const state = detail.amount.baseAmountCollectionState;
  if (state.status === "FAILED" || state.status === "PARTIALLY_FAILED") return "-";
  if (state.status === "PENDING" || state.status === "PROCESSING" || state.status === "NOT_REQUESTED") {
    return "-";
  }
  if (detail.amount.baseAmountPublicationStatus === "UNCHECKED") return "미공개";
  return "미공개";
}

/** 용역·물품은 공고 상세의 `basePrice`가 늘 비어 있고, 공개된 금액은 분류별 기초금액(`/base-amounts`)에만 있다. */
export function hasClassificationBaseAmount(detail: PublicBidDetailApiResponse): boolean {
  return detail.amount.basePrice === null
    && detail.header.bidType !== "CONSTRUCTION"
    && detail.amount.baseAmountPublicationStatus === "PUBLISHED";
}

export function presentBooleanMetadata(
  metadata: { readonly value: boolean | null; readonly availability: string },
  trueLabel: string,
  falseLabel: string,
): string {
  if (metadata.value === true) return trueLabel;
  if (metadata.value === false) return falseLabel;
  return metadata.availability === "NOT_PROVIDED" ? "미제공" : "-";
}

export function presentRegion(detail: PublicBidDetailApiResponse): string {
  const eligibility = detail.eligibility;
  if (eligibility.participationRegionDisplayName) {
    return eligibility.participationRegionDisplayName;
  }
  if (eligibility.participationRegionStatus === "NO_ROWS") return "지역 제한 없음";
  return "-";
}

export function presentIndustries(detail: PublicBidDetailApiResponse): readonly string[] {
  if (detail.eligibility.industries.length > 0) {
    return detail.eligibility.industries.map((industry) =>
      industry.code ? `${industry.name} (${industry.code})` : industry.name
    );
  }
  if (detail.eligibility.licenseLimitStatus === "NO_ROWS") return ["업종 제한 없음"];
  return ["-"];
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
