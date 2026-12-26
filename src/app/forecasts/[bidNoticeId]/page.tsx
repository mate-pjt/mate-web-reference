import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "@/components/ui/fixture-link";
import { BidApiError } from "@/data/bids/api-client";
import { getBidDetail } from "@/data/bids/server";
import { ForecastNoticeScreen } from "@/features/bid-analysis/forecast-notice-screen";
import { noIndexRobots } from "@/lib/metadata";

export const metadata: Metadata = { title: "공고 AI 예측", robots: noIndexRobots };

export default async function ForecastNoticePage({ params }: { readonly params: Promise<{ readonly bidNoticeId: string }> }) {
  const bidNoticeId = Number((await params).bidNoticeId);
  if (!Number.isSafeInteger(bidNoticeId) || bidNoticeId < 1) notFound();
  const detail = await getBidDetail(bidNoticeId).catch((error: unknown) => {
    if (error instanceof BidApiError && error.status === 404) notFound();
    return null;
  });
  if (detail) return <ForecastNoticeScreen detail={detail} />;
  return (
    <div className="min-h-[calc(100dvh-56px)] flex-1 bg-grayscale-50 px-6 py-16">
      <section className="mx-auto flex max-w-[620px] flex-col items-center gap-5 rounded-[20px] bg-white p-8 text-center text-base font-medium leading-[22px] text-grayscale-700">
        <p>공고를 불러오지 못했어요. 잠시 뒤에 다시 시도해 주세요.</p>
        <Link className="inline-flex min-h-10 items-center rounded-lg bg-primary-400 px-5 py-2 text-sm font-medium text-white hover:bg-primary-500" href={`/forecasts/${bidNoticeId}`}>다시 시도</Link>
      </section>
    </div>
  );
}
