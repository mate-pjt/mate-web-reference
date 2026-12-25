import type { Metadata } from "next";
import { CompanyRankingScreen } from "@/features/bid-analysis/company-ranking-screen";
import { createPublicPageMetadata } from "@/lib/metadata";

export const metadata: Metadata = createPublicPageMetadata({ title: "업체 랭킹", description: "유리한 금액을 꾸준히 넣는 업체와 업체별 투찰 성적을 볼 수 있어요.", path: "/analysis/companies" });

export default function CompanyRankingPage() {
  return <CompanyRankingScreen />;
}
