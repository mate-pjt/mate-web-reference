import Link from "@/components/ui/fixture-link";
import { getHomeBids } from "@/data/bids/server";
import { HomeBidCards } from "./home-bid-cards";

export async function LiveHomeBids() {
  const bids = await getHomeBids().catch(() => null);
  if (bids) {
    return <HomeBidCards bids={bids} />;
  } else {
    return <div role="status" className="rounded-xl bg-white p-8 text-center"><p className="text-grayscale-600">입찰공고를 불러오지 못했어요. 잠시 후 다시 확인해 주세요.</p><Link href="/bids" className="mt-4 inline-block text-sm text-primary-400">입찰공고 목록에서 다시 확인 ›</Link></div>;
  }
}
