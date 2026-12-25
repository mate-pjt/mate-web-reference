"use client";

import { useRef, useState } from "react";
import Link from "@/components/ui/fixture-link";
import { BidDetailCard, BidDetailState } from "@/components/bids/bid-detail-layout";
import { useBidSection } from "@/components/bids/use-bid-section";
import { bidPriceAt } from "@/data/bid-analysis/bid-price";
import { bidPriceRuleOf } from "@/data/bid-analysis/bid-price-conditions";
import { loadBidPriceConditions } from "@/data/bid-analysis/bid-price-reader";
import { loadBidForecast } from "@/data/bid-analysis/forecast-reader";
import { firstPlaceChanceAt, type BidForecastStatus } from "@/data/bid-analysis/forecast-types";
import { useAuthSession } from "@/features/auth/session/auth-session-provider";
import { BidPriceCalculator } from "./bid-price-calculator";
import { BidForecastContent } from "./forecast-card";
import { useMemberSection } from "./use-member-section";

const BASE_RATE = 100;

const unavailableMessages: Record<Exclude<BidForecastStatus, "AVAILABLE">, string> = {
  PREPARING: "AI 투찰가를 계산하고 있어요. 한 시간 안에 볼 수 있어요.",
  BID_CLOSED: "투찰이 끝난 공고라서 AI 투찰가를 새로 만들지 않아요.",
  BASE_AMOUNT_MISSING: "기초금액이 공개되면 AI 투찰가를 보여드려요.",
  RESERVE_PRICE_NOT_USED: "예비가격을 추첨하지 않는 공고라서 AI 투찰가를 만들 수 없어요.",
  LOWER_LIMIT_MISSING: "낙찰하한율이 없는 공고라서 AI 투찰가를 만들 수 없어요.",
  NOT_ENOUGH_OPENINGS: "조건이 비슷한 개찰 결과가 모자라서 AI 투찰가를 만들 수 없어요.",
};

/** 개찰 전 공고에서 AI 투찰가와 계산기를 함께 보여 준다. 두 카드는 같은 사정률을 쓴다. */
export function BidPriceSection({ bidNoticeId }: { readonly bidNoticeId: number }) {
  const session = useAuthSession();
  // 아직 고르지 않았으면 undefined, 계산기의 사정률 칸을 비웠으면 null이다.
  const [chosenRate, setChosenRate] = useState<number | null>();
  const calculator = useRef<HTMLDivElement>(null);
  const conditions = useBidSection(`${bidNoticeId}:price-conditions`, (signal) => loadBidPriceConditions(bidNoticeId, signal));
  const forecast = useMemberSection(`${bidNoticeId}:forecast`, (accessToken, signal) => loadBidForecast(accessToken, bidNoticeId, signal));
  const detail = forecast.data?.forecast ?? null;
  const rule = conditions.data ? bidPriceRuleOf(conditions.data) : null;
  const retryFailed = () => [forecast, conditions].filter((resource) => resource.error).forEach((resource) => resource.retry());
  const select = (rate: number) => {
    setChosenRate(rate);
    calculator.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  };
  return (
    <div className="space-y-4 break-keep">
      <BidDetailCard title="AI 투찰가">
        {session.status === "unauthenticated" ? <SignInPrompt bidNoticeId={bidNoticeId} />
          : forecast.error || conditions.error ? <BidDetailState label="AI 투찰가를 불러오지 못했어요." onRetry={retryFailed} />
            : !forecast.data || !conditions.data ? <BidDetailState label="AI 투찰가를 불러오고 있어요." />
              : !detail || !rule ? <BidDetailState label={unavailableMessages[forecast.data.status === "AVAILABLE" ? "BASE_AMOUNT_MISSING" : forecast.data.status]} />
                : <BidForecastContent amountAt={(rate) => bidPriceAt(rule, rate).bidAmount} forecast={detail} onSelect={select} />}
      </BidDetailCard>
      <div ref={calculator}>
        {conditions.data
          ? <BidPriceCalculator conditions={conditions.data} firstPlaceChanceAt={detail ? (rate) => firstPlaceChanceAt(detail, rate) : undefined} key={bidNoticeId} onRateChange={setChosenRate} rate={chosenRate === undefined ? detail?.recommended.rate ?? BASE_RATE : chosenRate} />
          : <BidDetailCard title="투찰가 계산기"><BidDetailState label={conditions.error ? "공고 금액을 불러오지 못했어요." : "공고 금액을 불러오고 있어요."} onRetry={conditions.error ? conditions.retry : undefined} /></BidDetailCard>}
      </div>
    </div>
  );
}

function SignInPrompt({ bidNoticeId }: { readonly bidNoticeId: number }) {
  return (
    <div className="flex min-h-24 flex-wrap items-center justify-between gap-4 rounded-xl bg-grayscale-50 p-6">
      <p className="text-base font-medium leading-[22px] text-grayscale-700">로그인하면 1순위 확률이 가장 높은 금액과 그 이유를 볼 수 있어요.</p>
      <Link className="inline-flex min-h-10 items-center rounded-lg bg-primary-400 px-5 py-2 text-sm font-medium text-white hover:bg-primary-500" href={`/auth?returnTo=${encodeURIComponent(`/bids/${bidNoticeId}`)}`}>로그인하기</Link>
    </div>
  );
}
