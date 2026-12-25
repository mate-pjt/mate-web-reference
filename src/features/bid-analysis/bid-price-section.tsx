"use client";

import { useState } from "react";
import { BidDetailCard, BidDetailState } from "@/components/bids/bid-detail-layout";
import { useBidSection } from "@/components/bids/use-bid-section";
import { loadBidPriceConditions } from "@/data/bid-analysis/bid-price-reader";
import { BidPriceCalculator } from "./bid-price-calculator";

const BASE_RATE = 100;

/** 개찰 전 공고에서 투찰가 계산기를 보여 준다. 개찰 결과가 나오면 숨긴다. */
export function BidPriceSection({ bidNoticeId }: { readonly bidNoticeId: number }) {
  const [rate, setRate] = useState(BASE_RATE);
  const conditions = useBidSection(`${bidNoticeId}:price-conditions`, (signal) => loadBidPriceConditions(bidNoticeId, signal));
  return (
    <div className="break-keep group-has-[[data-bid-results=true]]/detail:hidden">
      {conditions.data
        ? <BidPriceCalculator conditions={conditions.data} key={bidNoticeId} onRateChange={setRate} rate={rate} />
        : <BidDetailCard title="투찰가 계산기"><BidDetailState label={conditions.error ? "공고 금액을 불러오지 못했어요." : "공고 금액을 불러오고 있어요."} onRetry={conditions.error ? conditions.retry : undefined} /></BidDetailCard>}
    </div>
  );
}
