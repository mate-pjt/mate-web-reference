"use client";

import { useRouter } from "next/navigation";

import { TabMenu } from "@/components/ui/tab-menu";
import { useCompanyTeamSession } from "@/features/team-preview/company-team-access";

export type TeamSection = "members" | "requests" | "positions" | "changes";

const routes: Readonly<Record<TeamSection, string>> = {
  members: "/my/team",
  requests: "/my/team/requests",
  positions: "/my/team/positions",
  changes: "/my/team/change-requests",
};

const items = [
  { value: "members", label: "팀원", permission: "COMPANY_MEMBER_LIST_VIEW" },
  { value: "requests", label: "소속 신청", permission: "COMPANY_MEMBERSHIP_REQUEST_REVIEW" },
  { value: "positions", label: "직급 관리", permission: "COMPANY_POSITION_MANAGE" },
];

export function TeamSectionTabs({ current }: { readonly current: TeamSection }) {
  const router = useRouter();
  const { hasPermission } = useCompanyTeamSession();
  const visibleItems = [...items.filter((item) => hasPermission(item.permission)), { value: "changes", label: "변경 요청" }];
  return (
    <TabMenu
      ariaLabel="팀 관리 메뉴"
      className="mb-8 w-full"
      items={visibleItems}
      onValueChange={(value) => router.push(routes[value as TeamSection])}
      value={current}
    />
  );
}
