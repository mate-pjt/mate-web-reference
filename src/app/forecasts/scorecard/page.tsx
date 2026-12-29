import type { Metadata } from "next";
import { ScorecardScreen } from "@/features/bid-analysis/scorecard-screen";
import { createPublicPageMetadata } from "@/lib/metadata";

export const metadata: Metadata = createPublicPageMetadata({ title: "AI 성적표", description: "개찰 전 자료로 만든 AI 투찰가를 실제 개찰 결과로 채점해 공개해요.", path: "/forecasts/scorecard" });

export default function ScorecardPage() {
  return <ScorecardScreen />;
}
