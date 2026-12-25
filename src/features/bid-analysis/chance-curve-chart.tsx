"use client";

import { CHANCE_WIDTH, type ForecastChance } from "@/data/bid-analysis/forecast-types";
import { formatMultiple, formatProbability, formatRate, formatWon } from "./format";
import { RateFlags, RateTicks, type RateMarker } from "./rate-distribution-chart";
import { useHoveredIndex } from "./use-hovered-index";

const GRID_STEPS = [0.0005, 0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2];
const MAX_GRID_LINES = 4;

/** 어느 사정률에 넣으면 1순위가 될 확률이 높은지 곡선으로 보여 준다. 누르면 그 사정률을 고른다. */
export function ChanceCurveChart({ chances, averageProbability, markers, amountAt, onSelect }: {
  readonly chances: readonly ForecastChance[];
  readonly averageProbability: number;
  readonly markers: readonly RateMarker[];
  readonly amountAt: (rate: number) => number;
  readonly onSelect: (rate: number) => void;
}) {
  const { index: hovered, indexAt, handlers: { onClick: openCell, ...handlers } } = useHoveredIndex(chances.length);
  const from = chances[0].fromRate;
  const span = chances.length * CHANCE_WIDTH;
  const percentOf = (rate: number) => Math.min(Math.max(((rate - from) / span) * 100, 0), 100);
  const highest = Math.max(...chances.map((cell) => cell.firstPlaceProbability), averageProbability);
  const step = GRID_STEPS.find((value) => highest / value <= MAX_GRID_LINES) ?? 0.25;
  const top = highest * 1.08;
  const heightOf = (probability: number) => 100 - (probability / top) * 100;
  const line = chances.map((cell, index) => `${index ? "L" : "M"}${index + 0.5} ${heightOf(cell.firstPlaceProbability).toFixed(2)}`).join("");
  const active = hovered === null ? undefined : chances[hovered];
  const middleOf = (cell: ForecastChance) => cell.fromRate + CHANCE_WIDTH / 2;
  const ticks = Array.from({ length: Math.floor(span * 2) + 1 }, (_, index) => Math.ceil(from * 2) / 2 + index / 2).filter((rate) => rate <= from + span);
  return (
    <figure>
      <figcaption className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-medium leading-5 text-grayscale-700">
        <span className="flex items-center gap-1.5"><i aria-hidden className="h-0.5 w-3 rounded-full bg-primary-400" />이 사정률의 1순위 확률</span>
        <span className="flex items-center gap-1.5"><i aria-hidden className="w-3 border-t-2 border-dashed border-grayscale-500" />참여 업체 평균 {formatProbability(averageProbability)}</span>
      </figcaption>
      <div className="relative mt-4">
        <RateFlags markers={markers} percentOf={percentOf} />
        <div
          aria-label={`사정률별 1순위 확률 그래프. 참여 업체 평균은 ${formatProbability(averageProbability)}이고 가장 높은 곳은 ${formatProbability(highest)}예요.`}
          className="relative h-[220px] cursor-pointer border-b border-grayscale-400"
          onClick={(event) => { openCell(event); onSelect(Number(middleOf(chances[indexAt(event)]).toFixed(4))); }}
          {...handlers}
          role="img"
        >
          {Array.from({ length: Math.floor(top / step) }, (_, index) => (index + 1) * step).map((value) => (
            <div className="absolute inset-x-0 border-t border-dashed border-grayscale-200" key={value} style={{ top: `${heightOf(value)}%` }}>
              <span className="absolute -top-[17px] left-0 z-10 bg-white pr-1 text-xs font-medium leading-[17px] text-grayscale-600">{Number((value * 100).toFixed(2))}%</span>
            </div>
          ))}
          <svg className="absolute inset-0 size-full overflow-visible" preserveAspectRatio="none" viewBox={`0 0 ${chances.length} 100`}>
            <path className="fill-primary-100" d={`${line}L${chances.length - 0.5} 100L0.5 100Z`} opacity={0.8} />
            <path className="fill-none stroke-primary-400" d={line} strokeLinejoin="round" strokeWidth={2} vectorEffect="non-scaling-stroke" />
          </svg>
          <div className="absolute inset-x-0 border-t-2 border-dashed border-grayscale-500" style={{ top: `${heightOf(averageProbability)}%` }} />
          {active ? (
            <>
              <div className="pointer-events-none absolute inset-y-0 w-px bg-grayscale-500" style={{ left: `${percentOf(middleOf(active))}%` }} />
              <div className="pointer-events-none absolute z-20 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-primary-400" style={{ left: `${percentOf(middleOf(active))}%`, top: `${heightOf(active.firstPlaceProbability)}%` }} />
              <div className="pointer-events-none absolute top-2 z-20 w-60 rounded-xl border border-grayscale-200 bg-white p-4 text-sm leading-5 shadow-[0_8px_24px_rgba(0,0,0,0.08)]" style={percentOf(active.fromRate) < 60 ? { left: `min(${percentOf(middleOf(active))}% + 12px, 100% - 15rem)` } : { right: `min(${100 - percentOf(middleOf(active))}% + 12px, 100% - 15rem)` }}>
                <p className="font-semibold text-grayscale-800">사정률 {formatRate(middleOf(active), 3)}</p>
                <dl className="mt-2 space-y-1 text-grayscale-600">
                  {[["투찰금액", formatWon(amountAt(middleOf(active)))], ["1순위 확률", formatProbability(active.firstPlaceProbability)], ["평균 대비", formatMultiple(active.firstPlaceProbability / averageProbability)]].map(([label, value]) => <div className="flex justify-between gap-3" key={label}><dt>{label}</dt><dd className="font-semibold text-grayscale-800">{value}</dd></div>)}
                </dl>
                <p className="mt-2 text-grayscale-600">누르면 계산기에 넣어요</p>
              </div>
            </>
          ) : null}
        </div>
      </div>
      <RateTicks percentOf={percentOf} rates={ticks} />
    </figure>
  );
}
