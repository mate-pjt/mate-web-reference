import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MembershipChangeAccess } from "@/features/team-preview/membership-change-requests";
import { noIndexRobots } from "@/lib/metadata";
export const metadata: Metadata = { title: "구성원 변경 요청 상세", robots: noIndexRobots };
export default async function MembershipChangeRequestPage({ params }: { readonly params: Promise<{ readonly requestId: string }> }) {
  const { requestId } = await params;
  const id = Number(requestId);
  if (!Number.isSafeInteger(id) || id <= 0) notFound();
  return <MembershipChangeAccess requestId={id} />;
}
