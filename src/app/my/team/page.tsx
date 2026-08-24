import type { Metadata } from "next";
import { TeamMembersPreview } from "@/features/team-preview/team-members-preview";
import { TeamPreviewLayout } from "@/features/team-preview/team-preview-layout";
import { noIndexRobots } from "@/lib/metadata";

export const metadata: Metadata = { title: "함께하는 팀원", robots: noIndexRobots };

export default function TeamPage() {
  return (
    <TeamPreviewLayout current="members">
      <TeamMembersPreview />
    </TeamPreviewLayout>
  );
}
