import type { Metadata } from "next";
import { Suspense } from "react";
import { LiveHomeBids } from "@/components/home/live-home-bids";
import { HomeLanding } from "@/components/home/home-landing";
import { createPublicPageMetadata } from "@/lib/metadata";
export const metadata: Metadata = createPublicPageMetadata({
  title: "새로운 입찰의 시작",
  description:
    "Mate가 회사에 맞는 입찰공고를 찾아 분석하고 실시간 알림으로 알려드립니다.",
  path: "/",
});

export default function HomePage() {
  return <HomeLanding bids={<Suspense fallback={<p role="status" className="py-12 text-center text-grayscale-500">입찰공고를 불러오고 있어요.</p>}><LiveHomeBids /></Suspense>} />;
}
