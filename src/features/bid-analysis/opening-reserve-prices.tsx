"use client";

import { useState } from "react";
import { BidDetailState } from "@/components/bids/bid-detail-layout";
import { useBidSection } from "@/components/bids/use-bid-section";
import { ActionButton } from "@/components/ui/reference-controls";
import { loadOpeningDrawOutcome, type OpeningKey } from "@/data/bid-analysis/opening-reader";
import type { OpeningCompany, OpeningDraw, OpeningPlannedPrice, OpeningReservePrice } from "@/data/bid-analysis/opening-types";
import { COMBINATION_COUNT } from "@/data/bid-analysis/reserve-price-draw";
import { copulaOf, formatCount, formatPlannedPrice, formatProbability, formatRate, formatRateGap, formatWon } from "./format";

const DRAWN_COUNT = 4;
const COLUMN_LENGTH = 5;

/** 예비가격 15개와 실제로 뽑힌 네 개를 보여 주고, 다른 번호가 뽑혔다면 어떻게 됐을지 직접 뽑아 보게 한다. */
export function OpeningReservePrices({ openingKey, draw, plannedPriceRate, mine }: {
  readonly openingKey: OpeningKey;
  readonly draw: OpeningDraw;
  readonly plannedPriceRate: number;
  readonly mine: OpeningCompany | null;
}) {
  const actual = draw.reservePrices.filter((price) => price.isDrawn).map((price) => price.number);
  const [numbers, setNumbers] = useState<readonly number[]>(actual);
  const chosen = [...numbers].sort((a, b) => a - b);
  const isActual = chosen.join() === actual.join();
  const outcome = useBidSection(`${openingKey.bidResultId}:draw:${chosen.join()}`, (signal) => loadOpeningDrawOutcome(openingKey, chosen, signal), !isActual && chosen.length === DRAWN_COUNT);
  const toggle = (number: number) => setNumbers(numbers.includes(number) ? numbers.filter((value) => value !== number) : [...numbers, number].slice(-DRAWN_COUNT));
  const drawRandomly = () => setNumbers(draw.reservePrices.map(({ number }) => ({ number, order: Math.random() })).sort((a, b) => a.order - b.order).slice(0, DRAWN_COUNT).map(({ number }) => number));
  const columns = [0, 1, 2].map((column) => draw.reservePrices.slice(column * COLUMN_LENGTH, (column + 1) * COLUMN_LENGTH));
  return (
    <div>
      <ActualDraw draw={draw} plannedPriceRate={plannedPriceRate} triedRate={isActual ? null : outcome.data?.rate ?? null} />
      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <p className="text-base font-semibold leading-[22px] text-grayscale-800">번호를 눌러 다른 네 개를 뽑아 보세요</p>
        <div className="flex gap-2">
          {isActual ? null : <ActionButton onClick={() => setNumbers(actual)} tone="secondary">실제 번호로</ActionButton>}
          <ActionButton onClick={drawRandomly} tone="secondary">무작위로 뽑기</ActionButton>
        </div>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        {columns.map((prices) => (
          <div key={prices[0].number}>
            <div aria-hidden className={`${rowGrid} h-10 text-grayscale-600`}><span className="text-center">번호</span><span>예비가격</span><span>사정률</span><span>추첨</span></div>
            {prices.map((price) => <ReservePriceRow isChosen={numbers.includes(price.number)} key={price.number} onToggle={() => toggle(price.number)} price={price} />)}
          </div>
        ))}
      </div>
      <p className="mt-2 text-sm font-medium leading-5 text-grayscale-600">추첨은 투찰한 업체들이 그 번호를 고른 횟수예요. 많이 고른 네 번호가 뽑혀요. 예비가격 15개의 평균은 {formatRate(draw.averageRate)}예요.</p>
      {isActual ? null : (
        <div aria-live="polite" className="mt-4">
          {chosen.length < DRAWN_COUNT ? <BidDetailState label={`번호를 ${DRAWN_COUNT - chosen.length}개 더 골라 주세요.`} />
            : outcome.data ? <TriedDraw mine={mine} numbers={chosen} outcome={outcome.data} />
              : <BidDetailState label={outcome.error ? "이 번호를 계산하지 못했어요." : "다시 뽑고 있어요."} onRetry={outcome.error ? outcome.retry : undefined} />}
        </div>
      )}
    </div>
  );
}

const rowGrid = "grid grid-cols-[32px_1fr_64px_36px] items-center gap-2 whitespace-nowrap px-2 text-right text-sm font-medium leading-5 sm:grid-cols-[48px_1fr_80px_48px]";

function ReservePriceRow({ price, isChosen, onToggle }: { readonly price: OpeningReservePrice; readonly isChosen: boolean; readonly onToggle: () => void }) {
  return (
    <button aria-label={`${price.number}번 ${formatWon(price.price)}, 사정률 ${formatRate(price.rate)}`} aria-pressed={isChosen} className={`${rowGrid} h-12 w-full rounded-lg transition-colors ${isChosen ? "bg-primary-100 font-semibold text-primary-500" : "text-grayscale-700 hover:bg-grayscale-100 even:bg-grayscale-50"}`} onClick={onToggle} type="button">
      <span className="text-center">{price.number}</span>
      <span>{formatWon(price.price)}</span>
      <span>{formatRateGap(price.rate, 3)}</span>
      <span>{price.drawCount === null ? "-" : formatCount(price.drawCount)}</span>
    </button>
  );
}

/** 실제 예정가격이 나올 수 있던 값 중 어디쯤이었는지 막대 위에 찍는다. */
function ActualDraw({ draw, plannedPriceRate, triedRate }: { readonly draw: OpeningDraw; readonly plannedPriceRate: number; readonly triedRate: number | null }) {
  const higherCount = COMBINATION_COUNT - draw.lowerCombinationCount - draw.sameCombinationCount;
  const side = draw.lowerCombinationCount - higherCount;
  const count = Math.max(draw.lowerCombinationCount, higherCount);
  const share = `${formatCount(count)}가지(${formatProbability(count / COMBINATION_COUNT)})`;
  const percentOf = (rate: number) => `${((rate - draw.lowestRate) / (draw.highestRate - draw.lowestRate || 1)) * 100}%`;
  return (
    <div>
      <p className="text-base font-semibold leading-[22px] text-grayscale-800">
        이번 예정가격은 <strong className="font-semibold text-primary-400">{side === 0 ? "한가운데" : side > 0 ? "높은 쪽" : "낮은 쪽"}</strong>
        {side === 0 ? `였어요. 이보다 낮게 나올 추첨과 높게 나올 추첨이 ${share}로 같았어요.` : `이었어요. 이보다 ${side > 0 ? "낮게" : "높게"} 나올 추첨이 ${share}였어요.`}
      </p>
      <div aria-hidden className="relative mb-9 mt-11 h-2 rounded-full bg-grayscale-200 text-sm font-semibold leading-5">
        <span className="absolute inset-y-0 left-0 rounded-full bg-primary-300" style={{ width: percentOf(plannedPriceRate) }} />
        <span className="absolute -top-1 size-4 -translate-x-1/2 rounded-full border-2 border-white bg-primary-400" style={{ left: percentOf(plannedPriceRate) }} />
        <span className="absolute -top-8 -translate-x-1/2 whitespace-nowrap text-primary-500" style={{ left: `clamp(90px, ${percentOf(plannedPriceRate)}, calc(100% - 90px))` }}>예정가격 {plannedPriceRate.toFixed(4)}%</span>
        {triedRate === null ? null : <span className="absolute -top-1 size-4 -translate-x-1/2 rounded-full border-2 border-white bg-grayscale-800" style={{ left: percentOf(triedRate) }} />}
        <span className="absolute left-0 top-4 text-xs font-medium leading-[17px] text-grayscale-600">가장 낮은 추첨 {draw.lowestRate.toFixed(4)}%</span>
        <span className="absolute right-0 top-4 text-xs font-medium leading-[17px] text-grayscale-600">가장 높은 추첨 {draw.highestRate.toFixed(4)}%</span>
      </div>
    </div>
  );
}

function TriedDraw({ numbers, outcome, mine }: { readonly numbers: readonly number[]; readonly outcome: OpeningPlannedPrice; readonly mine: OpeningCompany | null }) {
  const isMine = mine !== null && outcome.firstPlaceAmount === mine.bidAmount;
  const winner = isMine ? "우리 회사" : outcome.firstPlaceCompanyName ?? "업체명 미제공";
  return (
    <div className="rounded-xl bg-grayscale-50 p-6">
      <p className="text-lg font-bold leading-[25px] text-grayscale-800">
        {numbers.join(", ")}번이 뽑혔다면 {outcome.firstPlaceAmount === null ? "1순위가 없었어요."
          : outcome.firstPlaceCompanyCount > 1 ? <>금액이 같은 <span className="text-primary-400">{isMine ? "우리 회사 등 " : ""}{formatCount(outcome.firstPlaceCompanyCount)}곳</span>이 1순위 추첨을 해요.</>
            : <>1순위는 <span className="text-primary-400">{winner}</span>{copulaOf(winner)}.</>}
      </p>
      <dl className="mt-4 grid gap-4 sm:grid-cols-3">
        <Fact label="예정가격" note={`사정률 ${formatRate(outcome.rate)}`} value={formatPlannedPrice(outcome.price)} />
        <Fact label="탈락선" note="이보다 낮으면 탈락해요" value={formatWon(outcome.minimumAmount)} />
        <Fact label="1순위 금액" note={outcome.firstPlaceAmount === null ? "탈락선과 예정가격 사이에 업체가 없어요" : `탈락선보다 ${formatWon(outcome.firstPlaceAmount - Math.ceil(outcome.minimumAmount))} 높아요`} value={outcome.firstPlaceAmount === null ? "-" : formatWon(outcome.firstPlaceAmount)} />
      </dl>
    </div>
  );
}

function Fact({ label, value, note }: { readonly label: string; readonly value: string; readonly note: string }) {
  return <div><dt className="text-sm font-medium leading-5 text-grayscale-600">{label}</dt><dd className="mt-1 text-base font-semibold leading-[22px] text-grayscale-800">{value}</dd><dd className="mt-1 text-sm font-medium leading-5 text-grayscale-600">{note}</dd></div>;
}
