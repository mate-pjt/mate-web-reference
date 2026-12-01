import type { Metadata } from "next";

import { TeamJoinRequests } from "@/features/team-preview/team-join-requests";
import { TeamPreviewLayout } from "@/features/team-preview/team-preview-layout";
import { TeamSectionTabs } from "@/features/team-preview/team-section-tabs";
import { noIndexRobots } from "@/lib/metadata";

export const metadata: Metadata = { title: "소속 신청", robots: noIndexRobots };

export default function TeamMembershipRequestsPage() {
  return (
    <TeamPreviewLayout current="requests">
      <TeamSectionTabs current="requests" />
      <TeamJoinRequests />
    </TeamPreviewLayout>
  );
}
