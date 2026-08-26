import type { Metadata } from "next";

import { CompanyTeamAccess } from "@/features/team-preview/company-team-access";
import { TeamMembershipRequestListConnected } from "@/features/team-preview/team-membership-request-list";
import { TeamPreviewLayout } from "@/features/team-preview/team-preview-layout";
import { TeamSectionTabs } from "@/features/team-preview/team-section-tabs";
import { noIndexRobots } from "@/lib/metadata";

export const metadata: Metadata = { title: "소속 신청", robots: noIndexRobots };

export default function TeamMembershipRequestsPage() {
  return (
    <TeamPreviewLayout current="requests">
      <TeamSectionTabs current="requests" />
      <CompanyTeamAccess>
        <TeamMembershipRequestListConnected />
      </CompanyTeamAccess>
    </TeamPreviewLayout>
  );
}
