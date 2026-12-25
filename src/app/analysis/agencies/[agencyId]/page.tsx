import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AgencyScreen } from "@/features/bid-analysis/agency-screen";
import { noIndexRobots } from "@/lib/metadata";

export const metadata: Metadata = { title: "발주기관 분석", robots: noIndexRobots };

export default async function AgencyPage({ params }: { readonly params: Promise<{ readonly agencyId: string }> }) {
  const agencyId = Number((await params).agencyId);
  if (!Number.isSafeInteger(agencyId) || agencyId < 1) notFound();
  return <AgencyScreen agencyId={agencyId} />;
}
