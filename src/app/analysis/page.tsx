import type { Metadata } from "next";
import { PerformanceScreen } from "@/features/bid-analysis/performance-screen";
import { createPublicPageMetadata } from "@/lib/metadata";

export const metadata: Metadata = createPublicPageMetadata({ title: "우리 회사 투찰 성적", description: "우리 회사가 넣은 금액이 얼마나 유리했는지 개찰 결과로 다시 계산해 보여 드려요.", path: "/analysis" });

export default function PerformancePage() {
  return <PerformanceScreen target={null} />;
}
