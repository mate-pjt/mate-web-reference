"use client";

import { useState, type ReactNode } from "react";
import { DownArrowIcon, InfoIcon } from "@/components/icons";
import { BidDetailCard } from "@/components/bids/bid-detail-layout";
import { bidPriceAt, chanceBelowMinimum, type BidPriceRule, type BidPriceSteps } from "@/data/bid-analysis/bid-price";
import { bidPriceRuleOf, drawRangeOf, isSameConditions, type BidPriceConditions } from "@/data/bid-analysis/bid-price-conditions";
import { plannedPriceBounds, type ReservePriceRange } from "@/data/bid-analysis/reserve-price-draw";
import { BidPriceTermsDialog } from "./bid-price-terms-dialog";
import { CopyAmountButton } from "./copy-amount-button";
import { formatCount, formatProbability, formatRate, formatWon } from "./format";
import { NumberField, SegmentedChoice } from "./number-field";
import { QualificationPanel } from "./qualification-panel";

/** 기초금액부터 순공사원가까지 실무 순서대로 넣으면 투찰금액과 대입한 식을 함께 보여 준다. */
export function BidPriceCalculator({ conditions, values, onValuesChange, rate, onRateChange, firstPlaceChanceAt }: {
  /** 공고의 조건 */
  readonly conditions: BidPriceConditions;
  /** 칸에 적힌 조건. 공고의 조건에서 시작한다. */
  readonly values: BidPriceConditions;
  readonly onValuesChange: (values: BidPriceConditions) => void;
  /** 100% 기준 사정률. 칸을 비우면 null이다. */
  readonly rate: number | null;
  readonly onRateChange: (rate: number | null) => void;
  /** AI 예측이 있을 때 이 사정률의 1순위 확률(0~1). 공고의 조건으로 계산할 때만 쓴다. */
  readonly firstPlaceChanceAt?: (rate: number) => number | null;
}) {
  const range = drawRangeOf(values);
  const changed = !isSameConditions(values, conditions);
  const [fromZero, setFromZero] = useState(false);
  const [showsScore, setShowsScore] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const isConstruction = conditions.businessType === "CONSTRUCTION";
  const change = <Key extends keyof BidPriceConditions>(key: Key) => (value: BidPriceConditions[Key]) => onValuesChange({ ...values, [key]: value });
  // 확률을 계산할 수 없는 범위면 공고의 범위를, 그것도 모르면 가장 흔한 ±3%를 밀대의 폭으로 쓴다.
  const { reservePriceRangeBeginRate: begin, reservePriceRangeEndRate: end } = conditions;
  const bounds = range === null ? { from: 100 + (begin ?? -3), to: 100 + (end ?? 3) } : plannedPriceBounds(range);
  // 공사인데 A값을 모르면 실제 하한선보다 낮은 금액이 나온다. A값이 없는 공사는 사용자가 0을 적는다.
  const needsAValue = isConstruction && values.aValue === null;
  const rule = bidPriceRuleOf(values);
  const usableRate = rate !== null && rate > 0 ? rate : null;
  const missing = [!values.baseAmount && "기초금액", usableRate === null && "사정률", !values.lowerLimitRate && "투찰률", needsAValue && "A값"].filter(Boolean);
  return (
    <BidDetailCard title={(
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
        투찰가 계산기
        <button className="flex items-center gap-1 text-sm font-medium leading-5 text-grayscale-600" onClick={() => setTermsOpen(true)} type="button">
          <InfoIcon aria-hidden className="size-4" />용어 설명
        </button>
      </span>
    )}>
      {termsOpen ? <BidPriceTermsDialog onClose={() => setTermsOpen(false)} /> : null}
      <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
        <NumberField label="기초금액" onChange={change("baseAmount")} unit="원" value={values.baseAmount} />
        <NumberField
          aside={<SegmentedChoice label="사정률 적는 방식" onChange={(value) => setFromZero(value === "zero")} options={[{ value: "hundred", label: "100% 기준" }, { value: "zero", label: "0% 기준" }]} size="inline" value={fromZero ? "zero" : "hundred"} />}
          decimals={4}
          label="사정률"
          onChange={(value) => onRateChange(value === null ? null : value + (fromZero ? 100 : 0))}
          signed={fromZero}
          unit="%"
          value={rate === null ? null : Number((fromZero ? rate - 100 : rate).toFixed(4))}
        />
        <NumberField
          aside={<button aria-expanded={showsScore} className="flex items-center gap-0.5 text-sm font-semibold leading-5 text-primary-500" onClick={() => setShowsScore(!showsScore)} type="button">점수로 계산<DownArrowIcon aria-hidden className={`size-4 ${showsScore ? "rotate-180" : ""}`} /></button>}
          decimals={5}
          label="투찰률 (낙찰하한율)"
          onChange={change("lowerLimitRate")}
          unit="%"
          value={values.lowerLimitRate}
        />
        {isConstruction ? <NumberField label="A값" onChange={change("aValue")} placeholder="공고문에서 확인" unit="원" value={values.aValue} /> : null}
        {isConstruction ? <NumberField label="순공사원가" onChange={change("pureConstructionCost")} placeholder="없으면 비워 두세요" unit="원" value={values.pureConstructionCost} /> : null}
        <div>
          <p className="mb-2 h-6 text-sm font-medium leading-6 text-grayscale-600">예비가격 범위</p>
          <SegmentedChoice<ReservePriceRange> label="예비가격 범위" onChange={(chosen) => onValuesChange({ ...values, reservePriceRangeBeginRate: -chosen, reservePriceRangeEndRate: chosen })} options={[{ value: 2, label: "±2%" }, { value: 3, label: "±3%" }]} value={range} />
        </div>
      </div>
      {showsScore ? <QualificationPanel estimatedPrice={conditions.estimatedPrice} isConstruction={isConstruction} onApply={(lowerLimitRate) => { change("lowerLimitRate")(lowerLimitRate); setShowsScore(false); }} /> : null}
      <div className="mt-6">
        <input aria-label="사정률 밀대" className="block w-full accent-primary-400" max={bounds.to} min={bounds.from} onChange={(event) => onRateChange(Number(event.target.value))} step={0.001} type="range" value={rate ?? 100} />
        <div className="mt-1 flex justify-between text-xs font-medium leading-[17px] text-grayscale-600">
          <span>{bounds.from.toFixed(2)}%</span>
          {range === null ? null : <span>예정가격이 나올 수 있는 범위</span>}
          <span>{bounds.to.toFixed(2)}%</span>
        </div>
      </div>
      {rule && usableRate !== null ? (
        <CalculatedBid rate={usableRate} rule={rule}>
          {range !== null ? <Chances firstPlaceChance={changed ? null : firstPlaceChanceAt?.(usableRate) ?? null} range={range} rate={usableRate} rule={rule} />
            : begin !== null && end !== null ? <Note>이 공고의 예비가격은 기초금액의 {100 + begin}~{100 + end}%에서 나와요. 하한선 미달 가능성은 ±2%와 ±3%일 때만 계산할 수 있어요.</Note>
              : <Note>예비가격 범위를 고르면 하한선 미달 가능성을 알려드려요.</Note>}
          {changed && firstPlaceChanceAt ? <p className="mt-2 text-sm font-medium leading-5 text-grayscale-600">공고와 다른 조건을 넣어서 예상 1순위 확률은 알 수 없어요.</p> : null}
        </CalculatedBid>
      ) : (
        <div className="mt-6 rounded-xl bg-grayscale-50 p-6 text-center font-medium text-grayscale-600">
          <p className="text-base leading-[22px]">{missing.join(", ")}을 넣으면 투찰금액을 계산해 드려요.</p>
          {needsAValue ? <p className="mt-1 text-sm leading-5">공고문에 A값이 없으면 0을 넣어 주세요. A값을 모르고 계산하면 하한선보다 낮은 금액이 나와요.</p> : null}
        </div>
      )}
    </BidDetailCard>
  );
}

function CalculatedBid({ rule, rate, children }: { readonly rule: BidPriceRule; readonly rate: number; readonly children: ReactNode }) {
  const steps = bidPriceAt(rule, rate);
  return (
    <div className="mt-6 grid gap-6 rounded-xl bg-grayscale-50 p-6 md:grid-cols-[260px_1fr]">
      <div>
        <p className="text-sm font-medium leading-5 text-grayscale-600">투찰금액</p>
        <p aria-live="polite" className="mt-1 text-2xl font-bold leading-[34px] text-primary-400">{formatWon(steps.bidAmount)}</p>
        <p className="mt-1 text-sm font-medium leading-5 text-grayscale-600">사정률 {formatRate(rate)}</p>
        <div className="mt-4"><CopyAmountButton amount={steps.bidAmount} /></div>
      </div>
      <div>
        <CalculationSteps rate={rate} rule={rule} steps={steps} />
        {children}
      </div>
    </div>
  );
}

/** 교육 자료와 같은 순서로, 넣은 값을 대입한 식과 답을 한 줄씩 보여 준다. */
function CalculationSteps({ rule, rate, steps }: { readonly rule: BidPriceRule; readonly rate: number; readonly steps: BidPriceSteps }) {
  const { aValue, lowerLimitRate, baseAmount } = rule;
  const planned = formatCount(steps.plannedPrice);
  const costApplies = steps.constructionCostAmount !== null && steps.constructionCostAmount > steps.lowerLimitAmount;
  return (
    <dl className="space-y-4">
      <Step formula={`${formatCount(baseAmount)} × ${rate.toFixed(4)}%`} label="예상 예정가격" value={formatWon(steps.plannedPrice)} />
      <Step formula={aValue ? `(${planned} − ${formatCount(aValue)}) × ${lowerLimitRate}% + ${formatCount(aValue)}` : `${planned} × ${lowerLimitRate}%`} label="낙찰하한가" value={formatWon(steps.lowerLimitAmount)} />
      {steps.constructionCostAmount === null || rule.pureConstructionCost === null ? null : (
        <Step formula={costApplies ? "하한가보다 높아서 이 금액으로 올렸어요" : "하한가보다 낮아서 그대로 둬요"} label="순공사원가의 98%" value={formatWon(steps.constructionCostAmount)} />
      )}
    </dl>
  );
}

function Step({ label, formula, value }: { readonly label: string; readonly formula: string; readonly value: string }) {
  return (
    <div className="grid grid-cols-[1fr_auto] gap-x-4">
      <dt className="text-sm font-medium leading-5 text-grayscale-600">{label}</dt>
      <dd className="text-right text-base font-semibold leading-[22px] text-grayscale-800">{value}</dd>
      <dd className="col-span-2 mt-0.5 text-sm font-medium leading-5 text-grayscale-600">{formula}</dd>
    </div>
  );
}

/** 예정가격 추첨의 정확한 확률로 이 금액이 얼마나 위험한지 알려 준다. AI 예측이 있으면 1순위 확률도 함께 보여 준다. */
function Chances({ rule, range, rate, firstPlaceChance }: { readonly rule: BidPriceRule; readonly range: ReservePriceRange; readonly rate: number; readonly firstPlaceChance: number | null }) {
  const bounds = plannedPriceBounds(range);
  const missChance = chanceBelowMinimum(rule, range, bidPriceAt(rule, rate).bidAmount);
  if (rate < bounds.from && missChance === 1) return <Note tone="warning">예정가격이 {bounds.from.toFixed(4)}%보다 낮게 나올 수 없어서, 이 금액은 반드시 하한선 미달이에요.</Note>;
  if (rate > bounds.to && missChance === 0) return <Note tone="warning">예정가격이 {bounds.to.toFixed(4)}%보다 높게 나올 수 없어요. 더 낮게 써도 하한선 미달이 되지 않아요.</Note>;
  const items = [{ label: "하한선 미달 가능성", chance: missChance }, ...(firstPlaceChance === null ? [] : [{ label: "예상 1순위 확률", chance: firstPlaceChance }])];
  // 100억 원 앞뒤의 공사는 나올 수 없는 사정률을 노린 금액이어도 순공사원가 기준 때문에 미달이 될 수도, 안 될 수도 있다.
  return (
    <>
      {rate < bounds.from || rate > bounds.to ? <Note tone="warning">예정가격은 {bounds.from.toFixed(4)}~{bounds.to.toFixed(4)}% 사이에서만 나와요. 이 사정률은 나올 수 없어요.</Note> : null}
      <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-3 border-t border-grayscale-200 pt-4">
        {items.map((item) => (
          <div className="flex items-baseline gap-2" key={item.label}>
            <dt className="text-sm font-medium leading-5 text-grayscale-600">{item.label}</dt>
            <dd className="text-base font-semibold leading-[22px] text-grayscale-800">{formatProbability(item.chance)}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

function Note({ children, tone = "plain" }: { readonly children: ReactNode; readonly tone?: "plain" | "warning" }) {
  return <p className={`mt-4 border-t border-grayscale-200 pt-4 text-sm font-medium leading-5 ${tone === "warning" ? "text-danger" : "text-grayscale-600"}`}>{children}</p>;
}
