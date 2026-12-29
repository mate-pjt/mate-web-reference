import type { Metadata } from "next";
import { Suspense } from "react";
import { ForecastListScreen } from "@/features/bid-analysis/forecast-list-screen";
import { createPublicPageMetadata } from "@/lib/metadata";

export const metadata: Metadata = createPublicPageMetadata({ title: "AI 예측", description: "마감 전 공고마다 1순위 확률이 높으면서 하한선에 덜 미달하는 금액을 알려드려요.", path: "/forecasts" });

export default function ForecastListPage() {
  return <Suspense fallback={<div className="min-h-[calc(100dvh-56px)] flex-1 bg-grayscale-50" />}><ForecastListScreen /></Suspense>;
}
