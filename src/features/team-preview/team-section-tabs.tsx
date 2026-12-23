"use client";
import { useEffect, useState } from "react";
import { CompanyTeamApiError, getCompanyMembers, getMembershipChangeRequests } from "@/data/company-team/client";
import Link from "@/components/ui/fixture-link";
import Image from "@/components/ui/figma-image";
import { FigmaPageHeading } from "@/components/ui/figma-page";
import { useCompanyTeamSession } from "@/features/team-preview/company-team-access";
export type TeamSection = "members" | "requests" | "positions" | "changes";
const items = [
  { value: "members", label: "팀원", href: "/my/team", icon: "/icon/figma/society.png", permission: "COMPANY_MEMBER_LIST_VIEW" },
  { value: "requests", label: "팀원 신청", href: "/my/team/requests", icon: "/icon/figma/team-person.png", permission: "COMPANY_MEMBERSHIP_REQUEST_REVIEW" },
  { value: "positions", label: "직급 관리", href: "/my/team/positions", icon: "/icon/24dp/career.svg", permission: "COMPANY_POSITION_MANAGE" },
];
export function TeamSectionTabs({ current }: { readonly current: TeamSection }) {
  const { hasPermission, accountId, companyId, accessToken, memberCountRevision } = useCompanyTeamSession();
  const canViewMembers = hasPermission("COMPANY_MEMBER_LIST_VIEW");
  const scope = `${accountId}:${companyId}:${accessToken}:${memberCountRevision}`;
  const [memberCount, setMemberCount] = useState<{ scope: string; total: number } | null>(null);
  useEffect(() => {
    if (!canViewMembers) return;
    let active = true;
    void getCompanyMembers(accessToken, companyId, 0, 1).then(page => {
      if (active) setMemberCount({ scope, total: page.totalElements });
    }).catch(() => { if (active) setMemberCount(null); });
    return () => { active = false; };
  }, [accessToken, companyId, scope, canViewMembers]);
  // 팀원 수만 다시 셀 때 링크가 깜빡이지 않도록 갱신 번호는 넣지 않는다.
  const requestScope = `${accountId}:${companyId}:${accessToken}`;
  const [changeRequestScope, setChangeRequestScope] = useState("");
  useEffect(() => {
    let active = true;
    void Promise.allSettled([
      getMembershipChangeRequests(accessToken, { size: 1 }),
      getMembershipChangeRequests(accessToken, { companyId, size: 1 }),
    ]).then(results => {
      // 권한이 없어 볼 수 없는 목록은 없는 것으로 보고, 확인하지 못했을 때는 요청을 놓치지 않게 링크를 남긴다.
      const found = results.some(result => result.status === "fulfilled"
        ? result.value.totalElements > 0
        : !(result.reason instanceof CompanyTeamApiError && result.reason.status === 403));
      if (active) setChangeRequestScope(found ? requestScope : "");
    });
    return () => { active = false; };
  }, [accessToken, companyId, requestScope]);
  const total = canViewMembers && memberCount?.scope === scope ? memberCount.total : null;
  return <><FigmaPageHeading title="우리 팀원을 한곳에서 관리해요!" description="팀원의 역활을 확인하고 정보를 편집할 수 있어요." /><nav aria-label="팀 관리 메뉴" className="mb-6 mt-8 flex flex-wrap items-center gap-2">{items.filter(item => hasPermission(item.permission) || (item.value === "requests" && hasPermission("COMPANY_MEMBER_LIST_VIEW"))).map(item => <Link key={item.value} href={item.href} aria-current={current === item.value ? "page" : undefined} className={`flex h-[45px] items-center gap-2 rounded-xl px-[18px] text-lg font-bold leading-[25px] ${current === item.value ? item.value === "members" ? "bg-grayscale-900 text-white" : "bg-grayscale-800 text-white" : "bg-grayscale-50 text-grayscale-800"}`}><Image src={item.icon} width={24} height={24} alt="" />{item.label}{item.value === "members" && total !== null ? ` ${total}` : ""}</Link>)}{changeRequestScope === requestScope && <Link href="/my/team/change-requests" aria-current={current === "changes" ? "page" : undefined} className="ml-auto text-sm font-semibold text-grayscale-600 underline">변경 요청</Link>}</nav></>;
}
