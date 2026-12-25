"use client";

import type { ReactNode } from "react";
import { formatRate } from "./format";
import { useHoveredIndex } from "./use-hovered-index";

const LINE_STEP = 1;
/** 예정가격은 기초금액의 ±3% 안에서만 나온다. 금액을 잘못 넣은 투찰이 섞여도 축이 늘어나지 않게, 이보다 먼 점은 끝에 붙여 그린다. */
const FARTHEST = { lowest: 96, highest: 104 };
const inView = (rate: number) => Math.min(Math.max(rate, FARTHEST.lowest), FARTHEST.highest);
/** 설명 상자(18rem)를 점 바로 옆에 둔다. 휴대폰처럼 상자가 다 들어가지 않으면 카드 끝에 맞춘다. 3.5rem은 눈금 글자 자리다. */
const besidePoint = (share: number, axis = "0px") => `clamp(0px, ${axis} + (100% - 3.5rem) * ${share} + 14px, 100% - 18rem)`;

export type RateHistoryPoint = {
  readonly date: string;
  readonly title: string;
  readonly plannedPriceRate: number;
  /** 견줄 사정률. 업체 성적에서는 우리 투찰, 기관 분석에서는 1순위 금액이다. */
  readonly comparedRate: number | null;
  readonly highlighted: boolean;
  readonly result: string;
};

/** 개찰마다 예정가격과 견줄 금액의 사정률을 점으로 찍고 선으로 잇는다. 두 점이 가까울수록 1순위에 가깝다. */
export function RateHistoryChart({ points, comparedLabel, highlightedLabel, band, averageOf, alsoInScale = [] }: {
  readonly points: readonly RateHistoryPoint[];
  readonly comparedLabel: string;
  /** 비우면 강조한 점을 따로 두지 않는다. */
  readonly highlightedLabel?: string;
  /** 추첨 확률로 예정가격의 절반이 들어오는 범위 */
  readonly band?: { readonly from: number; readonly to: number; readonly label: string };
  /** 예정가격의 이동 평균을 낼 개찰 수. 비우면 평균선을 긋지 않는다. */
  readonly averageOf?: number;
  /** 눈금을 정할 때 함께 볼 사정률. 견줄 금액을 바꿔 보는 화면에서 예정가격의 점이 움직이지 않게 한다. */
  readonly alsoInScale?: readonly number[];
}) {
  const { index, handlers } = useHoveredIndex(points.length);
  const rates = [...points.flatMap((point) => [point.plannedPriceRate, point.comparedRate ?? point.plannedPriceRate]), ...(band ? [band.from, band.to] : []), ...alsoInScale].map(inView);
  const lowest = Math.floor(Math.min(...rates));
  const highest = Math.ceil(Math.max(...rates));
  const top = (rate: number) => `${((highest - inView(rate)) / (highest - lowest || 1)) * 100}%`;
  const left = (position: number) => `${((position + 0.5) / points.length) * 100}%`;
  const active = index === null ? null : points[index];
  // 평균이 하나뿐이면 이을 선이 없으므로 범례도 적지 않는다.
  const averages = averageOf && points.length > averageOf ? points.flatMap((_, position) => {
    const recent = points.slice(position + 1 - averageOf, position + 1);
    return position + 1 < averageOf ? [] : [{ position, rate: recent.reduce((sum, point) => sum + point.plannedPriceRate, 0) / averageOf }];
  }) : [];
  const lines = Array.from({ length: (highest - lowest) / LINE_STEP + 1 }, (_, line) => lowest + line * LINE_STEP);
  return (
    <figure>
      <figcaption className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-medium leading-5 text-grayscale-700">
        <Legend mark={<i aria-hidden className="size-2.5 rounded-full bg-primary-400" />}>예정가격</Legend>
        <Legend mark={<i aria-hidden className="size-2.5 rounded-full bg-grayscale-800" />}>{comparedLabel}</Legend>
        {highlightedLabel ? <Legend mark={<i aria-hidden className="size-3.5 rounded-full border-2 border-grayscale-800" />}>{highlightedLabel}</Legend> : null}
        {averages.length ? <Legend mark={<i aria-hidden className="h-0.5 w-4 rounded-full bg-primary-700" />}>최근 {averageOf}건 평균</Legend> : null}
        {band ? <Legend mark={<i aria-hidden className="h-2.5 w-3.5 rounded-sm bg-primary-200" />}>{band.label}</Legend> : null}
      </figcaption>
      <div className="relative mt-6 pl-14">
        <div aria-label={`개찰 ${points.length}건의 예정가격과 ${comparedLabel} 사정률 흐름. 공고마다의 결과는 표로도 볼 수 있어요.`} className="relative h-[260px]" role="img" {...handlers}>
          {band ? <div aria-hidden className="absolute inset-x-0 bg-primary-100" style={{ top: top(band.to), height: `${((band.to - band.from) / (highest - lowest || 1)) * 100}%` }} /> : null}
          {lines.map((rate) => (
            <div className={`absolute inset-x-0 border-t ${rate === 100 ? "border-grayscale-400" : "border-dashed border-grayscale-200"}`} key={rate} style={{ top: top(rate) }}>
              <span className="absolute -left-14 -top-[9px] w-12 text-right text-xs font-medium leading-[17px] text-grayscale-600">{rate.toFixed(0)}%</span>
            </div>
          ))}
          {index === null ? null : <div className="absolute -inset-y-3 rounded bg-primary-200/60" style={{ left: `${(index / points.length) * 100}%`, width: `${100 / points.length}%` }} />}
          {points.map((point, position) => (
            <div aria-hidden className="absolute inset-y-0 w-0" key={position} style={{ left: left(position) }}>
              {point.comparedRate === null ? null : <span className="absolute -left-px w-0.5 bg-grayscale-300" style={{ top: top(Math.max(point.plannedPriceRate, point.comparedRate)), height: `${(Math.abs(inView(point.plannedPriceRate) - inView(point.comparedRate)) / (highest - lowest || 1)) * 100}%` }} />}
              {point.comparedRate === null ? null : <span className="absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-grayscale-800 ring-1 ring-white" style={{ top: top(point.comparedRate) }} />}
              <span className="absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary-400 ring-1 ring-white" style={{ top: top(point.plannedPriceRate) }} />
              {point.highlighted && point.comparedRate !== null ? <span className="absolute size-[18px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-grayscale-800" style={{ top: top(point.comparedRate) }} /> : null}
            </div>
          ))}
          {averages.length ? (
            <svg aria-hidden className="pointer-events-none absolute inset-0 size-full" preserveAspectRatio="none" viewBox={`0 0 ${points.length} 100`}>
              <path className="fill-none stroke-primary-700" d={averages.map(({ position, rate }, order) => `${order ? "L" : "M"}${position + 0.5} ${(((highest - rate) / (highest - lowest || 1)) * 100).toFixed(2)}`).join("")} strokeLinejoin="round" strokeWidth={2} vectorEffect="non-scaling-stroke" />
            </svg>
          ) : null}
        </div>
        {active && index !== null ? (
          <div className="pointer-events-none absolute top-2 z-20 w-72 max-w-full rounded-xl border border-grayscale-200 bg-white p-4 text-sm leading-5 shadow-[0_8px_24px_rgba(0,0,0,0.08)]" style={index < points.length * 0.6 ? { left: besidePoint((index + 0.5) / points.length, "3.5rem") } : { right: besidePoint(1 - (index + 0.5) / points.length) }}>
            <p className="line-clamp-2 font-semibold text-grayscale-800">{active.title}</p>
            <dl className="mt-2 space-y-1 text-grayscale-600">
              {[["개찰일", active.date.replaceAll("-", ".")], ["예정가격", formatRate(active.plannedPriceRate)], [comparedLabel, active.comparedRate === null ? "-" : formatRate(active.comparedRate)], ["결과", active.result]].map(([label, value]) => <div className="flex justify-between gap-3" key={label}><dt>{label}</dt><dd className="shrink-0 font-semibold text-grayscale-800">{value}</dd></div>)}
            </dl>
          </div>
        ) : null}
        <div aria-hidden className="mt-4 flex justify-between text-xs font-medium leading-[17px] text-grayscale-600">
          <span>{points[0]?.date.replaceAll("-", ".")}</span>
          <span>{points[points.length - 1]?.date.replaceAll("-", ".")}</span>
        </div>
      </div>
    </figure>
  );
}

function Legend({ mark, children }: { readonly mark: ReactNode; readonly children: ReactNode }) {
  return <span className="flex items-center gap-1.5">{mark}{children}</span>;
}
