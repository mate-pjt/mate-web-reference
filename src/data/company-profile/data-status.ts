import type { CompanyProfileDataStatus } from "./api-types.ts";

export type DataStatusBadge = { readonly label: string; readonly className: string };

/** 상태 이름별 화면 문구와 색. NONE은 아무것도 보여 주지 않는다. */
const badges: Record<Exclude<CompanyProfileDataStatus, "NONE">, DataStatusBadge> = {
  COLLECTING: { label: "수집 중", className: "bg-primary-100 text-primary-400" },
  NEW_DATA_PENDING: { label: "새 자료 도착", className: "bg-[#eeffeb] text-[#24c304]" },
  FETCH_FAILED: { label: "조회 실패", className: "bg-danger-surface text-danger" },
  NO_DATA_THIS_YEAR: { label: "올해 자료 없음", className: "bg-grayscale-100 text-grayscale-700" },
};

/** 표시할 배지를 고른다. NONE, 값 없음, 서버가 새로 추가한 모르는 값은 표시하지 않는다. */
export function dataStatusBadge(status: CompanyProfileDataStatus | null | undefined): DataStatusBadge | null {
  if (!status || status === "NONE") return null;
  return Object.hasOwn(badges, status) ? badges[status] : null;
}
