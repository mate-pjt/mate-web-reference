import type { Metadata } from "next";

import { CompanyTeamAccess } from "@/features/team-preview/company-team-access";
import { PositionManagementConnected } from "@/features/team-preview/position-management-preview";
import { TeamPreviewLayout } from "@/features/team-preview/team-preview-layout";
import { TeamSectionTabs } from "@/features/team-preview/team-section-tabs";
import { noIndexRobots } from "@/lib/metadata";

export const metadata: Metadata = { title: "회사 직급 관리", robots: noIndexRobots };

export default function PositionsPage() {
  return (
    <TeamPreviewLayout current="positions">
      <TeamSectionTabs current="positions" />
      <CompanyTeamAccess>
        <PositionManagementConnected />
      </CompanyTeamAccess>
    </TeamPreviewLayout>
  );
}
