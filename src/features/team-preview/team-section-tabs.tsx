"use client";

import { useRouter } from "next/navigation";

import { TabMenu } from "@/components/ui/tab-menu";

export type TeamSection = "members" | "requests" | "positions";

const routes: Readonly<Record<TeamSection, string>> = {
  members: "/my/team",
  requests: "/my/team/requests",
  positions: "/my/team/positions",
};

const items = [
  { value: "members", label: "팀원" },
  { value: "requests", label: "소속 신청" },
  { value: "positions", label: "직급 관리" },
];

export function TeamSectionTabs({ current }: { readonly current: TeamSection }) {
  const router = useRouter();
  return (
    <TabMenu
      ariaLabel="팀 관리 메뉴"
      className="mb-8 w-[360px]"
      items={items}
      onValueChange={(value) => router.push(routes[value as TeamSection])}
      value={current}
    />
  );
}
