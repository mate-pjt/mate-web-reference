"use client";

import { BidDetailCard, BidDetailState } from "@/components/bids/bid-detail-layout";
import { bidTypeLabels } from "@/components/bids/bid-detail-presentation";
import { useBidSection } from "@/components/bids/use-bid-section";
import Link from "@/components/ui/fixture-link";
import { loadForecastScorecard } from "@/data/bid-analysis/scorecard-reader";
import type { PublicBidType } from "@/data/bids/contracts";
import { formatCount, formatMultiple, formatProbability } from "./format";

/** 같은 업무의 공고에서 AI 투찰가가 어땠는지 성적표에서 뽑아 보여 준다. */
export function TypeRecordCard({ bidType }: { readonly bidType: PublicBidType }) {
  const { data, error, retry } = useBidSection("forecast-scorecard", loadForecastScorecard);
  const record = data?.byType.find((row) => row.bidType === bidType);
  return (
    <BidDetailCard title={`${bidTypeLabels[bidType]} 공고의 AI 성적`}>
      {record ? <>
        <dl className="space-y-3">
          {[
            { label: "평균 대비", value: formatMultiple(record.averageMultiple) },
            { label: "하한선 미달", value: formatProbability(record.belowMinimumShare) },
            { label: "10위 안", value: formatProbability(record.topTenShare) },
          ].map(({ label, value }) => (
            <div className="flex items-center justify-between gap-3" key={label}>
              <dt className="text-sm font-medium leading-5 text-grayscale-600">{label}</dt>
              <dd className="text-base font-bold leading-[22px] text-grayscale-800">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-sm font-medium leading-5 text-grayscale-600">최근 {bidTypeLabels[bidType]} 개찰 {formatCount(record.openingCount)}건에 AI 투찰가를 넣어 본 결과예요.</p>
        <Link className="mt-4 inline-block text-sm font-semibold leading-5 text-primary-500" href="/forecasts/scorecard">AI 성적표 보기</Link>
      </> : <BidDetailState label={error ? "성적을 불러오지 못했어요." : data ? "아직 채점한 개찰이 없어요." : "성적을 불러오고 있어요."} onRetry={error ? retry : undefined} />}
    </BidDetailCard>
  );
}
