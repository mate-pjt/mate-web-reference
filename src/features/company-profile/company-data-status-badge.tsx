import type { CompanyProfileDataStatus } from "@/data/company-profile/api-types";
import { dataStatusBadge } from "@/data/company-profile/data-status";

/** 묶음 제목 옆에 붙는 자료 상태 배지. 회사 인증 배지와 같은 모양을 쓰고, NONE이면 그리지 않는다. */
export function CompanyDataStatusBadge({ status, className = "" }: { readonly status: CompanyProfileDataStatus | null | undefined; readonly className?: string }) {
  const badge = dataStatusBadge(status);
  if (!badge) return null;
  return <span data-data-status={status} className={`shrink-0 rounded-md px-2 py-0.5 text-sm font-semibold leading-5 ${badge.className} ${className}`}>{badge.label}</span>;
}
