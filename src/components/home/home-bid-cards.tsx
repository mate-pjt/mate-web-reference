import Link from "@/components/ui/fixture-link";
import { BidCard } from "@/components/ui/card";
import { presentPublicBidListRow } from "@/components/bids/bid-list-presentation";
import type { PublicBidListRow } from "@/types/bid";

export function HomeBidCards({ bids }: { bids: readonly PublicBidListRow[] }) {
  if (!bids.length) return <p className="py-12 text-center text-grayscale-500">현재 진행 중인 입찰공고가 없어요.</p>;
  return <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">{bids.map(bid => {
    const row = presentPublicBidListRow(bid, "/bids");
    return <Link href={row.detailHref} key={row.rowKey}><BidCard category={row.bidType} categoryTone={bid.bidType === "CONSTRUCTION" ? "primary" : bid.bidType === "SERVICE" ? "success" : "warning"} className="min-h-[304px] h-full max-w-none" closesAt={row.bidCloseAt} contractMethod={row.contractMethod} estimatedPrice={row.estimatedPrice} estimatedPriceUnit="" noticeNumber={row.noticeNumber} organization={row.agency} publishedAt={row.publishedAt} title={row.title} /></Link>;
  })}</div>;
}
