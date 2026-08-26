import type { Metadata } from "next";
import { CompanyTeamAccess } from "@/features/team-preview/company-team-access";
import { TeamInvitationManagerConnected } from "@/features/team-preview/team-invitation-manager";
import { TeamMembersConnected } from "@/features/team-preview/team-members-preview";
import { TeamPreviewLayout } from "@/features/team-preview/team-preview-layout";
import { TeamSectionTabs } from "@/features/team-preview/team-section-tabs";
import { noIndexRobots } from "@/lib/metadata";

export const metadata: Metadata = { title: "함께하는 팀원", robots: noIndexRobots };

export default function TeamPage() {
  return (
    <TeamPreviewLayout current="members">
      <TeamSectionTabs current="members" />
      <CompanyTeamAccess>
        <TeamMembersConnected />
        <TeamInvitationManagerConnected />
      </CompanyTeamAccess>
    </TeamPreviewLayout>
  );
}
