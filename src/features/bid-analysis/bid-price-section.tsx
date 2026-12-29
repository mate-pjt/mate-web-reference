"use client";

import { useRef, useState } from "react";
import Link from "@/components/ui/fixture-link";
import { BidDetailCard, BidDetailState } from "@/components/bids/bid-detail-layout";
import { useBidSection } from "@/components/bids/use-bid-section";
import { bidPriceAt } from "@/data/bid-analysis/bid-price";
import { bidPriceRuleOf, type BidPriceConditions } from "@/data/bid-analysis/bid-price-conditions";
import { loadBidPriceConditions } from "@/data/bid-analysis/bid-price-reader";
import { loadBidForecast } from "@/data/bid-analysis/forecast-reader";
import { firstPlaceChanceAt, type BidForecastStatus } from "@/data/bid-analysis/forecast-types";
import { useAuthSession } from "@/features/auth/session/auth-session-provider";
import { BidPriceCalculator } from "./bid-price-calculator";
import { BidForecastContent } from "./forecast-card";
import { useMemberSection } from "./use-member-section";

const BASE_RATE = 100;

const unavailableMessages: Record<Exclude<BidForecastStatus, "AVAILABLE" | "BASE_AMOUNT_MISSING">, string> = {
  PREPARING: "AI 투찰가를 계산하고 있어요. 한 시간 안에 볼 수 있어요.",
  BID_CLOSED: "투찰이 끝난 공고라서 AI 투찰가를 새로 만들지 않아요.",
  RESERVE_PRICE_NOT_USED: "예비가격을 추첨하지 않는 공고라서 AI 투찰가를 만들 수 없어요.",
  LOWER_LIMIT_MISSING: "낙찰하한율이 없는 공고라서 AI 투찰가를 만들 수 없어요.",
  NOT_ENOUGH_OPENINGS: "조건이 비슷한 개찰 결과가 모자라서 AI 투찰가를 만들 수 없어요.",
};

type BidPriceSectionProps = {
  readonly bidNoticeId: number;
  /** 로그인한 뒤 돌아올 화면. 비우면 공고 상세다. */
  readonly returnTo?: string;
};

/** 개찰 전 공고에서 AI 투찰가와 계산기를 함께 보여 준다. 다른 공고로 옮기면 계산기에 적은 값을 버린다. */
export function BidPriceSection(props: BidPriceSectionProps) {
  return <NoticeBidPrice key={props.bidNoticeId} {...props} />;
}

/** 두 카드는 같은 사정률을 쓴다. */
function NoticeBidPrice({ bidNoticeId, returnTo = `/bids/${bidNoticeId}` }: BidPriceSectionProps) {
  const session = useAuthSession();
  // 아직 고르지 않았으면 undefined, 계산기의 사정률 칸을 비웠으면 null이다.
  const [chosenRate, setChosenRate] = useState<number | null>();
  // 계산기에서 고친 조건. 고치지 않았으면 null이다.
  const [edited, setEdited] = useState<BidPriceConditions | null>(null);
  const calculator = useRef<HTMLDivElement>(null);
  const conditions = useBidSection(`${bidNoticeId}:price-conditions`, (signal) => loadBidPriceConditions(bidNoticeId, signal));
  const forecast = useMemberSection(`${bidNoticeId}:forecast`, (accessToken, signal) => loadBidForecast(accessToken, bidNoticeId, signal));
  const detail = forecast.data?.forecast ?? null;
  const rule = conditions.data ? bidPriceRuleOf(conditions.data) : null;
  const retryFailed = () => [forecast, conditions].filter((resource) => resource.error).forEach((resource) => resource.retry());
  // 카드의 금액은 공고의 조건으로 계산한 것이라, 계산기에서 고친 조건도 되돌려야 같은 금액이 나온다.
  const select = (rate: number) => {
    setChosenRate(rate);
    setEdited(null);
    calculator.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  };
  return (
    <div className="space-y-4 break-keep">
      <BidDetailCard title="AI 투찰가">
        {session.status === "unauthenticated" ? <SignInPrompt returnTo={returnTo} />
          : session.status === "error" ? <BidDetailState label="로그인 정보를 확인하지 못했어요." onRetry={() => void session.refreshAuthentication().catch(() => undefined)} />
            : forecast.error || conditions.error ? <BidDetailState label="AI 투찰가를 불러오지 못했어요." onRetry={retryFailed} />
              : !forecast.data || !conditions.data ? <BidDetailState label="AI 투찰가를 불러오고 있어요." />
                : !detail || !rule ? <BidDetailState label={unavailableMessage(forecast.data.status, conditions.data)} />
                  : <BidForecastContent amountAt={(rate) => bidPriceAt(rule, rate).bidAmount} forecast={detail} onSelect={select} />}
      </BidDetailCard>
      <div ref={calculator}>
        {conditions.data
          ? <BidPriceCalculator conditions={conditions.data} firstPlaceChanceAt={detail ? (rate) => firstPlaceChanceAt(detail, rate) : undefined} onRateChange={setChosenRate} onValuesChange={setEdited} rate={chosenRate === undefined ? detail?.recommended.rate ?? BASE_RATE : chosenRate} values={edited ?? conditions.data} />
          : <BidDetailCard title="투찰가 계산기"><BidDetailState label={conditions.error ? "공고 금액을 불러오지 못했어요." : "공고 금액을 불러오고 있어요."} onRetry={conditions.error ? conditions.retry : undefined} /></BidDetailCard>}
      </div>
    </div>
  );
}

/** 금액이 모자라서 만들지 못한 공고는 무엇이 공개되지 않았는지 공고의 조건에서 찾아 적는다. */
function unavailableMessage(status: BidForecastStatus, { businessType, baseAmount, aValue, lowerLimitRate, reservePriceRangeBeginRate, reservePriceRangeEndRate }: BidPriceConditions): string {
  if (status !== "AVAILABLE" && status !== "BASE_AMOUNT_MISSING") return unavailableMessages[status];
  const missing = !baseAmount ? "기초금액이" : businessType === "CONSTRUCTION" && aValue === null ? "A값이" : !lowerLimitRate ? "낙찰하한율이"
    : reservePriceRangeBeginRate === null || reservePriceRangeEndRate === null ? "예비가격 범위가" : "금액 조건이 모두";
  return `${missing} 공개되면 AI 투찰가를 보여드려요.`;
}

function SignInPrompt({ returnTo }: { readonly returnTo: string }) {
  return (
    <div className="flex min-h-24 flex-wrap items-center justify-between gap-4 rounded-xl bg-grayscale-50 p-6">
      <p className="text-base font-medium leading-[22px] text-grayscale-700">로그인하면 1순위 확률이 높으면서 하한선에 덜 미달하는 금액과 그 이유를 볼 수 있어요.</p>
      <Link className="inline-flex min-h-10 items-center rounded-lg bg-primary-400 px-5 py-2 text-sm font-medium text-white hover:bg-primary-500" href={`/auth?returnTo=${encodeURIComponent(returnTo)}`}>로그인하기</Link>
    </div>
  );
}
