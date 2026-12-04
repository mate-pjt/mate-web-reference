import Link from "@/components/ui/fixture-link";
import { HomeLanding } from "@/components/home/home-landing";
import { HomeHero } from "@/components/home/home-hero";
import { PageTopButton } from "@/components/ui/figma-page";
import { BidCard } from "@/components/ui/card";
export function FigmaHome({ frameId = "2016:57355" }: { frameId?: string }) {
  if (frameId === "2045:59107") return <div data-figma-screen={frameId}><HomeHero preview /><PageTopButton /></div>;
  return <HomeLanding preview frameId={frameId} bids={<div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 9 }, (_, i) => <Link href={`/preview/bids/${i + 1}`} key={i}><BidCard className="h-[304px]" category={["공사", "용역", "물품"][i % 3]} categoryTone={(["primary", "success", "warning"] as const)[i % 3]} publishedAt="2026.05.26" title="함양 구남정사 보수공사" noticeNumber="R26BK01532990" organization="경상남도 함양군" contractMethod="제한경쟁" closesAt="2026.05.26" estimatedPrice="28,250,000" /></Link>)}</div>} />;
}
