import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { CompanyTeamAccess } from "@/features/team-preview/company-team-access";
import { MemberPermissionPreviewConnected } from "@/features/team-preview/member-permission-preview";
import { TeamPreviewLayout } from "@/features/team-preview/team-preview-layout";
import { TeamSectionTabs } from "@/features/team-preview/team-section-tabs";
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
    <TeamPreviewLayout current="members">
      <TeamSectionTabs current="members" />
      <Link className="mb-6 inline-flex items-center gap-1 type-body-8 text-grayscale-500 hover:text-grayscale-700" href="/my/team">
        ← 팀원 목록으로
      </Link>
      <CompanyTeamAccess>
        <MemberPermissionPreviewConnected memberId={parsedMembershipId} />
      </CompanyTeamAccess>
    </TeamPreviewLayout>
  );
}
