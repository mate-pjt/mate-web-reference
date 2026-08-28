import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { TeamMembershipRequestReviewConnected } from "@/features/team-preview/team-membership-request-review";
import { TeamPreviewLayout } from "@/features/team-preview/team-preview-layout";
import { TeamSectionTabs } from "@/features/team-preview/team-section-tabs";
import { noIndexRobots } from "@/lib/metadata";

export const metadata: Metadata = { title: "소속 신청 검토", robots: noIndexRobots };

export default async function TeamMembershipRequestReviewPage({
  params,
}: {
  readonly params: Promise<{ readonly requestId: string }>;
}) {
  const { requestId: rawRequestId } = await params;
  const requestId = Number(rawRequestId);
  if (!Number.isSafeInteger(requestId) || requestId <= 0) notFound();

  return (
    <TeamPreviewLayout current="requests" returnTo={`/my/team/requests/${requestId}`}>
      <TeamSectionTabs current="requests" />
      <TeamMembershipRequestReviewConnected requestId={requestId} />
    </TeamPreviewLayout>
  );
}
