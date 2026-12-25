"use client";

import { useEffect, useState } from "react";
import { BidDetailState } from "@/components/bids/bid-detail-layout";
import { useBidSection } from "@/components/bids/use-bid-section";
import { type BidPriceRule, openedBidAmountAt, pureConstructionCostOf, rateOfBidAmount } from "@/data/bid-analysis/bid-price";
import { loadOpeningAmountOutcome, type OpeningKey } from "@/data/bid-analysis/opening-reader";
import type { BidAmountOutcome, OpeningCompany, OpeningCompetition } from "@/data/bid-analysis/opening-types";
import { formatCount, formatMultiple, formatProbability, formatRate, formatWon } from "./format";

/** 금액이 이만큼 멈춰 있으면 계산한다. 밀대를 끄는 동안 지나는 금액마다 서버에 묻지 않는다. */
const SETTLE_MILLISECONDS = 300;

/** "이 금액을 넣었다면?"에 답한다. 다른 업체의 금액은 그대로 둔다. 우리 회사가 참여했으면 그 금액만 바꾸고, 아니면 한 곳 더 참여했다고 본다. */
export function OpeningAmountPanel({ openingKey, competition, mine }: {
  readonly openingKey: OpeningKey;
  readonly competition: OpeningCompetition;
  readonly mine: OpeningCompany | null;
}) {
  const rule = ruleOf(competition);
  const zones = competition.rateZones;
  // 직접 고르기 전에는 null이다. 우리 회사 결과가 늦게 와도 이미 넣은 금액은 지우지 않고, 처음 보여 줄 금액만 바뀐다.
  const [chosenAmount, setChosenAmount] = useState<number | null>(null);
  const [settledAmount, setSettledAmount] = useState<number | null>(null);
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setSettledAmount(chosenAmount), SETTLE_MILLISECONDS);
    return () => clearTimeout(timer);
  }, [chosenAmount]);
  const initialAmount = mine?.bidAmount ?? competition.mostFavorable.bidAmount;
  const amount = chosenAmount ?? initialAmount;
  const askedAmount = settledAmount ?? initialAmount;
  const rate = rateOfBidAmount(rule, amount);
  const outcome = useBidSection(`${openingKey.bidResultId}:amount:${askedAmount}:${mine?.bidAmount}`, (signal) => loadOpeningAmountOutcome(openingKey, askedAmount, mine?.bidAmount ?? null, signal), askedAmount > 0);
  const choose = (next: number) => { setChosenAmount(next); setText(null); };
  // 실제 사정률은 반올림해 실려 있어 곱해서는 예정가격이 꼭 맞게 나오지 않는다. 그 사정률을 고르면 공개된 하한선을 원 단위로 올려 쓴다.
  const amountAt = (next: number) => next === competition.plannedPriceRate ? Math.ceil(competition.minimumAmount) : openedBidAmountAt(rule, next);
  return (
    <div className="grid gap-6 lg:grid-cols-[420px_1fr]">
      <div>
        <label className="block text-sm font-medium leading-5 text-grayscale-600" htmlFor="opening-amount">투찰금액</label>
        <div className="relative mt-2">
          <input className="h-14 w-full rounded-xl border border-grayscale-200 bg-white pl-4 pr-10 text-xl font-bold leading-7 text-grayscale-800 outline-none focus:border-primary-400" id="opening-amount" inputMode="numeric" onBlur={() => setText(null)} onChange={(event) => { const digits = event.target.value.replace(/\D/g, "").slice(0, 15); setText(digits ? formatCount(Number(digits)) : ""); setChosenAmount(Number(digits)); }} value={text ?? formatCount(amount)} />
          <span className="absolute right-4 top-4 text-base font-semibold leading-6 text-grayscale-600">원</span>
        </div>
        <p className="mt-5 text-sm font-medium leading-5 text-grayscale-600">사정률 {amount > 0 ? formatRate(rate) : "-"}</p>
        {zones.length > 0 ? <RateSlider from={zones[0].fromRate} onChange={(next) => choose(amountAt(next))} rate={rate} to={zones[zones.length - 1].fromRate + 0.1} /> : null}
        <p className="mt-4 text-sm font-medium leading-5 text-grayscale-600">{mine ? "다른 업체 금액은 그대로 두고 우리 회사 금액만 바꿔 계산해요." : "참여업체 금액은 그대로 두고 한 곳이 더 참여했다고 보고 계산해요."}</p>
      </div>
      {!outcome.data ? <BidDetailState label={outcome.error ? "이 금액을 계산하지 못했어요." : amount > 0 ? "다시 계산하고 있어요." : "금액을 입력해 주세요."} onRetry={outcome.error ? outcome.retry : undefined} /> : <Outcome outcome={outcome.data} />}
    </div>
  );
}

function ruleOf({ baseAmount, lowerLimitRate, aValue, plannedPrice, constructionCostAmount }: OpeningCompetition): BidPriceRule {
  return { baseAmount, lowerLimitRate, aValue, pureConstructionCost: constructionCostAmount === null ? null : pureConstructionCostOf(constructionCostAmount, plannedPrice, baseAmount) };
}

/** 예정가격이 나올 수 있던 범위 안에서 금액을 옮긴다. 범위를 벗어난 금액이면 가까운 끝에 멈춰 있다. */
function RateSlider({ from, to, rate, onChange }: { readonly from: number; readonly to: number; readonly rate: number; readonly onChange: (rate: number) => void }) {
  return (
    <>
      <input aria-label="사정률 밀대" className="mt-3 w-full accent-primary-400" max={to} min={from} onChange={(event) => onChange(Number(event.target.value))} step={0.001} type="range" value={Math.min(Math.max(rate, from), to)} />
      <div className="mt-1 flex justify-between text-xs font-medium leading-[17px] text-grayscale-600"><span>{from.toFixed(1)}%</span><span>{to.toFixed(1)}%</span></div>
    </>
  );
}

function Outcome({ outcome }: { readonly outcome: BidAmountOutcome }) {
  // 금액이 같으면 순위도 같고, 1순위가 여럿이면 추첨으로 한 곳을 정한다.
  const isTied = outcome.sameAmountCompanyCount > 1;
  const result = outcome.position === "BELOW_MINIMUM" ? "이번 추첨에서는 하한선 미달이에요." : outcome.position === "ABOVE_PLANNED_PRICE" ? "이번 추첨에서는 예정가격을 넘어요."
    : isTied && outcome.expectedRank === 1 ? `이번에는 금액이 같은 ${formatCount(outcome.sameAmountCompanyCount)}곳이 1순위를 두고 추첨해요.` : `이번 추첨에서는 ${isTied ? "공동 " : ""}${formatCount(outcome.expectedRank ?? 0)}순위예요.`;
  const items = [
    { label: "1순위 조합", value: `${formatCount(outcome.combinationCount)}가지` },
    { label: "1순위 확률", value: formatProbability(outcome.firstPlaceProbability) },
    { label: "평균 대비", value: formatMultiple(outcome.averageMultiple) },
  ];
  return (
    <div className="rounded-xl bg-grayscale-50 p-6">
      <p className="text-lg font-bold leading-[25px] text-grayscale-800">{formatWon(outcome.bidAmount)}을 넣었다면, <span className="text-primary-400">{result}</span></p>
      <dl className="mt-5 grid grid-cols-3 gap-4">
        {items.map((item) => <div key={item.label}><dt className="text-sm font-medium leading-5 text-grayscale-600">{item.label}</dt><dd className="mt-1 text-xl font-bold leading-7 text-grayscale-800">{item.value}</dd></div>)}
      </dl>
      {isTied ? <p className="mt-4 text-sm font-medium leading-5 text-grayscale-600">같은 금액을 낸 업체가 {formatCount(outcome.sameAmountCompanyCount - 1)}곳 있어서 확률을 똑같이 나눴어요. 1원이라도 다르게 넣으면 나누지 않아요.</p> : null}
    </div>
  );
}
