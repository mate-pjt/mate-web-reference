import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { CompanyTeamAccess } from "@/features/team-preview/company-team-access";
import { MemberPermissionPreviewConnected } from "@/features/team-preview/member-permission-preview";
import { previewMembers } from "@/features/team-preview/preview-contract";
import { TeamPreviewLayout } from "@/features/team-preview/team-preview-layout";
import { noIndexRobots } from "@/lib/metadata";

export const metadata: Metadata = { title: "팀원 정보 편집", robots: noIndexRobots };

export default async function TeamMemberPage({
  params,
}: {
  readonly params: Promise<{ readonly membershipId: string }>;
}) {
  const { membershipId } = await params;
  if (!previewMembers.some((member) => member.id === membershipId)) notFound();

  return (
    <TeamPreviewLayout current="members">
      <CompanyTeamAccess>
        <MemberPermissionPreviewConnected memberId={membershipId} />
      </CompanyTeamAccess>
    </TeamPreviewLayout>
  );
}
