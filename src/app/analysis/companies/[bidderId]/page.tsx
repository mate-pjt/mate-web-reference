import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PerformanceScreen } from "@/features/bid-analysis/performance-screen";
import { noIndexRobots } from "@/lib/metadata";

export const metadata: Metadata = { title: "업체 투찰 성적", robots: noIndexRobots };

export default async function CompanyPerformancePage({ params }: { readonly params: Promise<{ readonly bidderId: string }> }) {
  const bidderId = Number((await params).bidderId);
  if (!Number.isSafeInteger(bidderId) || bidderId < 1) notFound();
  return <PerformanceScreen target={bidderId} />;
}
