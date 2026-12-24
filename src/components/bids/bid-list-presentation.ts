import { contractMethodLabels } from "../../data/bids/contract-methods.ts";
import type { PublicBidListView } from "@/data/bids/contracts";
import type {
  BidNoticeEnrichmentStatus,
  BidResultStatus,
  PublicBidListRow,
} from "@/types/bid";

export const publicBidViewOptions: readonly {
  readonly label: string;
  readonly value: PublicBidListView;
}[] = [
  { value: "ALL", label: "전체 입찰공고" },
  { value: "CLOSING_SOON", label: "곧 마감되는 입찰공고" },
  { value: "RESULT", label: "개찰 발표 입찰공고" },
];

const bidTypeLabels: Record<PublicBidListRow["bidType"], string> = {
  CONSTRUCTION: "공사",
  SERVICE: "용역",
  GOODS: "물품",
};

const numberFormatter = new Intl.NumberFormat("ko-KR", {
  maximumFractionDigits: 4,
});

export type PresentedPublicBidListRow = {
  readonly rowKey: string;
  readonly detailHref: string;
  readonly noticeNumber: string;
  readonly title: string;
  /** 취소된 공고는 검색했을 때만 목록에 나온다. 참여할 수 있는 공고로 보이지 않게 제목 앞에 표시한다. */
  readonly cancelled: boolean;
  readonly bidType: string;
  readonly region: string;
  readonly agency: string;
  readonly industry: string;
  readonly contractMethod: string;
  readonly publishedAt: string;
  readonly bidCloseAt: string;
  readonly baseAmount: string;
  readonly estimatedPrice: string;
  readonly resultOpenAt: string;
  readonly winnerName: string;
  readonly firstPlaceName: string;
  readonly firstPlaceBidRate: string;
  readonly successfulBidRate: string;
  readonly successfulBidAmount: string;
};

export function presentPublicBidListRow(
  row: PublicBidListRow,
  listHref: string,
): PresentedPublicBidListRow {
  const result = row.resultSummary;
  const resultOpenAt = result?.actualOpenAt ?? result?.plannedOpenAt ?? row.openAt;

  return {
    rowKey: row.rowKey,
    detailHref: buildBidDetailHref(row, listHref),
    noticeNumber: `${row.noticeNumber}-${row.noticeOrder}`,
    title: row.displayTitle,
    cancelled: row.status === "CANCELLED",
    bidType: bidTypeLabels[row.bidType],
    region: presentRegion(row),
    agency: row.noticeAgencyName ?? "-",
    industry: presentIndustry(row),
    contractMethod: row.contractMethod
      ? contractMethodLabels[row.contractMethod]
      : "-",
    publishedAt: formatDate(row.noticePublishedAt),
    bidCloseAt: formatDateTime(row.bidCloseAt),
    baseAmount: presentBaseAmount(row),
    estimatedPrice: formatAmount(row.estimatedPrice),
    resultOpenAt: formatDateTime(resultOpenAt),
    winnerName: result?.winnerName ?? presentResultStatus(result?.status),
    firstPlaceName: result?.openingFirstPlace?.companyName ?? "-",
    firstPlaceBidRate: result?.openingFirstPlace?.bidRate == null ? "-" : `${numberFormatter.format(result.openingFirstPlace.bidRate)}%`,
    successfulBidRate: result?.successfulBidRate === null ||
        result?.successfulBidRate === undefined
      ? "-"
      : `${numberFormatter.format(result.successfulBidRate)}%`,
    successfulBidAmount: formatAmount(result?.successfulBidAmount ?? null),
  };
}

export function publicBidViewCopy(view: PublicBidListView): {
  readonly title: string;
  readonly description: string;
  readonly searchPlaceholder: string;
} {
  if (view === "CLOSING_SOON") {
    return {
      title: "곧 마감되는 입찰공고",
      description: "앞으로 3일 안에 마감되는 공고를 빠르게 확인해 보세요.",
      searchPlaceholder: "공고명, 공고번호, 발주기관으로 찾기",
    };
  }
  if (view === "RESULT") {
    return {
      title: "개찰 발표 입찰공고",
      description: "발표된 개찰·낙찰 결과를 최신 개찰일 순으로 확인해 보세요.",
      searchPlaceholder: "공고명, 공고번호, 업체명으로 찾기",
    };
  }
  return {
    title: "전체 입찰공고",
    description:
      "전국의 모든 입찰공고를 한눈에, 사장님께 꼭 필요한 정보만 골라 정리했어요!",
    searchPlaceholder: "공고명, 공고번호, 발주기관으로 찾기",
  };
}

function buildBidDetailHref(row: PublicBidListRow, listHref: string): string {
  const params = new URLSearchParams({ returnTo: listHref });
  if (row.row.kind === "CLASSIFICATION" && row.row.bidClsfcNo) {
    params.set("bidClsfcNo", row.row.bidClsfcNo);
  }
  return `/bids/${row.id}?${params.toString()}`;
}

function presentRegion(row: PublicBidListRow): string {
  if (row.participationRegionDisplayName) {
    return row.participationRegionDisplayName;
  }
  if (row.participationRegions.length > 0) {
    const first = row.participationRegions[0].name;
    const extra = Math.max(0, row.participationRegionCount - 1);
    return extra > 0 ? `${first} 외 ${extra}개` : first;
  }
  return presentEnrichmentState(
    row.participationRegionStatus,
    "지역 제한 없음",
  );
}

function presentIndustry(row: PublicBidListRow): string {
  if (row.representativeIndustry) {
    const extra = Math.max(0, row.industryCount - 1);
    return extra > 0
      ? `${row.representativeIndustry.name} 외 ${extra}개`
      : row.representativeIndustry.name;
  }
  return presentEnrichmentState(
    row.licenseLimitStatus,
    "업종 제한 없음",
  );
}

function presentEnrichmentState(
  status: BidNoticeEnrichmentStatus | null,
  emptyLabel: string,
): string {
  if (status === "NO_ROWS") return emptyLabel;
  return "-";
}

function presentResultStatus(status?: BidResultStatus): string {
  if (status === "OPENED") return "개찰 완료";
  if (status === "AWARD_PENDING") return "낙찰자 결정 중";
  if (status === "UNSUCCESSFUL") return "유찰";
  if (status === "REBID") return "재입찰";
  return "-";
}

function presentBaseAmount(row: PublicBidListRow): string {
  if (row.row.baseAmount !== null) {
    return formatAmount(row.row.baseAmount);
  }
  const status = row.baseAmountCollectionState?.status;
  if (status === "PENDING" || status === "PROCESSING" || status === "NOT_REQUESTED") {
    return "-";
  }
  if (status === "FAILED" || status === "PARTIALLY_FAILED") return "-";
  if (row.baseAmountPublicationStatus === "UNCHECKED") return "미공개";
  if (row.baseAmountPublicationStatus === "RECHECK_EXHAUSTED") return "미공개";
  return "미공개";
}

function formatAmount(value: number | null): string {
  return value === null ? "-" : `${numberFormatter.format(value)}원`;
}

function formatDate(value: string | null): string {
  return formatDateParts(value, false);
}

function formatDateTime(value: string | null): string {
  return formatDateParts(value, true);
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
    ...(withTime
      ? { hour: "2-digit", minute: "2-digit", hourCycle: "h23" as const }
      : {}),
  }).formatToParts(date);
  const valueOf = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  const day = `${valueOf("year")}.${valueOf("month")}.${valueOf("day")}`;
  return withTime ? `${day} ${valueOf("hour")}:${valueOf("minute")}` : day;
}
