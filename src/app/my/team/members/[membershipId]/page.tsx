import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { MemberPermissionPreviewConnected } from "@/features/team-preview/member-permission-preview";
import { CompanyTeamAccess } from "@/features/team-preview/company-team-access";
import { noIndexRobots } from "@/lib/metadata";

export const metadata: Metadata = { title: "팀원 정보 편집", robots: noIndexRobots };

export default async function TeamMemberPage({
  params,
}: {
  readonly params: Promise<{ readonly membershipId: string }>;
}) {
  const { membershipId } = await params;
  const parsedMembershipId = Number(membershipId);
  if (!Number.isSafeInteger(parsedMembershipId) || parsedMembershipId <= 0) notFound();

  return (
    <CompanyTeamAccess returnTo={`/my/team/members/${parsedMembershipId}`}>
      <MemberPermissionPreviewConnected memberId={parsedMembershipId} fullPage />
    </CompanyTeamAccess>
  );
}
