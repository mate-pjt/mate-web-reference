"use client";

import { useRef, useState } from "react";
import { formatProbability } from "./format";
import { useCloseOutside } from "./use-hovered-index";

const ZONE_WIDTH = 0.1;
/** 이름표가 겹치는지 어림할 때 쓰는 화면 크기별 차트 폭(px). 좁을수록 이름표가 차지하는 비율이 커서 따로 놓는다. */
const layouts = [{ width: 700, className: "hidden lg:block" }, { width: 544, className: "hidden sm:block lg:hidden" }, { width: 264, className: "sm:hidden" }];
/** 업체가 몇 곳뿐이면 한 곳의 비율이 예정가격 확률의 수십 배가 된다. 이 배수를 넘는 막대는 자르고 값을 적는다. */
const MAX_COMPANY_BAR = 3;

export type RateChartZone = {
  readonly fromRate: number;
  /** 예정가격이 이 구간에 나올 확률(0~1) */
  readonly plannedPriceShare: number;
  /** 이 구간에 투찰한 업체 비율(0~1) */
  readonly companyShare: number;
  /** 이 구간의 금액이 평균보다 몇 배 유리한지. 막대 길이만으로는 알 수 없어 따로 적는다. */
  readonly advantage?: string;
  /** 구간에 마우스를 올렸을 때 덧붙일 설명 */
  readonly notes?: readonly string[];
};

export type RateMarker = { readonly label: string; readonly rate: number; readonly tone: "planned" | "first" | "mine" | "recommended" };

const markerTone = {
  planned: { flag: "bg-primary-400 text-white", line: "bg-primary-400" },
  first: { flag: "border border-grayscale-300 bg-white text-grayscale-700", line: "bg-grayscale-500" },
  mine: { flag: "bg-grayscale-800 text-white", line: "bg-grayscale-800" },
  recommended: { flag: "border border-primary-400 bg-primary-100 text-primary-500", line: "bg-primary-400" },
} as const;

/** 위에는 예정가격이 나올 확률, 아래에는 업체들이 넣은 비율을 같은 눈금으로 그려 어디에 몰렸는지 비교한다. */
export function RateDistributionChart({ zones, markers, companyLabel, isMine = false, selectedRate = null, onSelect }: {
  readonly zones: readonly RateChartZone[];
  readonly markers: readonly RateMarker[];
  readonly companyLabel: string;
  /** 아래 막대가 여러 업체가 아니라 우리 회사(또는 보고 있는 업체)면 다른 그래프처럼 진한 회색으로 그린다. */
  readonly isMine?: boolean;
  readonly selectedRate?: number | null;
  readonly onSelect?: (fromRate: number) => void;
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const plot = useCloseOutside(setHovered);
  const closesOnTap = useRef(false);
  const from = zones[0].fromRate;
  const span = zones.length * ZONE_WIDTH;
  const percentOf = (rate: number) => Math.min(Math.max(((rate - from) / span) * 100, 0), 100);
  const plannedPeak = Math.max(...zones.map((zone) => zone.plannedPriceShare), 0.01);
  const companyPeak = Math.min(Math.max(...zones.map((zone) => zone.companyShare)), plannedPeak * MAX_COMPANY_BAR);
  // 위아래가 같은 눈금을 쓰도록 두 최댓값의 비율대로 높이를 나눈다. 그래야 두 비율을 길이로 비교할 수 있다.
  const baseline = (plannedPeak / (plannedPeak + companyPeak)) * 100;
  const step = [0.2, 0.1, 0.05, 0.02, 0.01].find((value) => value <= plannedPeak) ?? 0.01;
  const active = hovered === null ? undefined : zones[hovered];
  const ticks = zones.map((zone) => zone.fromRate).filter((rate) => Math.round(rate * 10) % 5 === 0);

  return (
    <figure>
      <figcaption className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-medium leading-5 text-grayscale-700">
        <span className="flex items-center gap-1.5"><i aria-hidden className="size-2.5 rounded-sm bg-primary-400" />예정가격이 나올 확률</span>
        <span className="flex items-center gap-1.5"><i aria-hidden className={`size-2.5 rounded-sm ${isMine ? "bg-grayscale-800" : "bg-grayscale-500"}`} />{companyLabel}</span>
      </figcaption>
      <div className="relative mt-4">
        <RateFlags markers={markers} percentOf={percentOf} />
        <div className="relative h-[264px]">
          {[1, -1].filter((side) => side > 0 || step <= companyPeak).map((side) => (
            <div aria-hidden className="absolute inset-x-0 border-t border-dashed border-grayscale-200" key={side} style={{ top: `${baseline * (1 - (side * step) / plannedPeak)}%` }}>
              <span className={`absolute left-0 bg-white pr-1 text-xs font-medium leading-[17px] text-grayscale-600 ${side > 0 ? "-top-[17px]" : "top-0"}`}>{step * 100}%</span>
            </div>
          ))}
          <div className="absolute inset-0 flex" onMouseLeave={() => setHovered(null)} ref={plot}>
            {zones.map((zone, index) => {
              const isSelected = selectedRate !== null && Math.abs(selectedRate - zone.fromRate) < 0.001;
              const emphasized = isSelected || hovered === index;
              return (
                <button
                  aria-label={describe(zone, companyLabel)}
                  aria-pressed={onSelect ? isSelected : undefined}
                  className={`flex h-full min-w-0 flex-1 flex-col px-px outline-none ${emphasized ? "bg-primary-100" : ""} ${onSelect ? "cursor-pointer" : "cursor-default"} focus-visible:bg-primary-200`}
                  key={zone.fromRate}
                  onBlur={() => setHovered(null)}
                  onClick={() => { onSelect?.(zone.fromRate); setHovered(closesOnTap.current ? null : index); closesOnTap.current = false; }}
                  onFocus={() => setHovered(index)}
                  onMouseEnter={() => setHovered(index)}
                  onPointerDown={(event) => { closesOnTap.current = event.pointerType !== "mouse" && hovered === index; }}
                  type="button"
                >
                  <span className="flex w-full items-end justify-center border-b border-grayscale-400" style={{ height: `${baseline}%` }}>
                    <span className={`w-full max-w-6 rounded-t ${emphasized ? "bg-primary-600" : "bg-primary-400"}`} style={{ height: `${(zone.plannedPriceShare / plannedPeak) * 100}%` }} />
                  </span>
                  <span className="flex min-h-0 w-full flex-1 justify-center">
                    <span className={`flex w-full max-w-6 items-end justify-center rounded-b ${isMine ? "bg-grayscale-800" : emphasized ? "bg-grayscale-700" : "bg-grayscale-500"}`} style={{ height: `${companyPeak ? Math.min(zone.companyShare / companyPeak, 1) * 100 : 0}%` }}>
                      {zone.companyShare > companyPeak ? <span className="whitespace-nowrap border-t-2 border-dashed border-white bg-white pt-0.5 text-xs font-medium leading-[17px] text-grayscale-600">{Math.round(zone.companyShare * 100)}%</span> : null}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          {active ? (
            <div className="pointer-events-none absolute top-2 z-20 w-60 rounded-xl border border-grayscale-200 bg-white p-4 text-sm leading-5 shadow-[0_8px_24px_rgba(0,0,0,0.08)]" style={percentOf(active.fromRate) < 60 ? { left: `min(${percentOf(active.fromRate + ZONE_WIDTH)}% + 12px, 100% - 15rem)` } : { right: `min(${100 - percentOf(active.fromRate)}% + 12px, 100% - 15rem)` }}>
              <p className="font-semibold text-grayscale-800">사정률 {active.fromRate.toFixed(1)}~{(active.fromRate + ZONE_WIDTH).toFixed(1)}%</p>
              <dl className="mt-2 space-y-1 text-grayscale-600">
                <TooltipRow label="예정가격이 나올 확률" value={formatProbability(active.plannedPriceShare)} />
                <TooltipRow label={companyLabel} value={formatProbability(active.companyShare)} />
                {active.advantage ? <TooltipRow label="평균 대비" value={active.advantage} /> : null}
              </dl>
              {active.notes?.map((note) => <p className="mt-1 text-grayscale-600" key={note}>{note}</p>)}
            </div>
          ) : null}
        </div>
      </div>
      <RateTicks percentOf={percentOf} rates={ticks} />
    </figure>
  );
}

/** 사정률 눈금. 좁은 화면에서는 정수만 적고, 양 끝 눈금은 그래프 밖으로 나가지 않게 안쪽으로 붙인다. */
export function RateTicks({ rates, percentOf }: { readonly rates: readonly number[]; readonly percentOf: (rate: number) => number }) {
  const anchorOf = (left: number) => (left < 2 ? "" : left > 98 ? "-translate-x-full" : "-translate-x-1/2");
  return (
    <div aria-hidden className="relative mt-2 h-5 text-xs font-medium leading-[17px] text-grayscale-600">
      {rates.map((rate) => <span className={`absolute ${anchorOf(percentOf(rate))} ${Number.isInteger(rate) ? "" : "hidden sm:inline"}`} key={rate} style={{ left: `${percentOf(rate)}%` }}>{rate.toFixed(1)}%</span>)}
    </div>
  );
}

/** 사정률 축 위에 세우는 이름표. 폭에 따라 겹치지 않는 줄이 달라서 넓은 화면과 좁은 화면을 따로 놓는다. */
export function RateFlags({ markers, percentOf }: { readonly markers: readonly RateMarker[]; readonly percentOf: (rate: number) => number }) {
  return layouts.map(({ width, className }) => {
    const flags = placeFlags(markers, percentOf, width);
    return (
      <div aria-hidden className={className} key={width} style={{ height: 32 * Math.max(0, ...flags.map((flag) => flag.lane + 1)) }}>
        {flags.map(({ marker, lane, left }) => <span className={`pointer-events-none absolute bottom-0 z-10 w-0.5 -translate-x-1/2 ${markerTone[marker.tone].line}`} key={marker.label} style={{ left: `${left}%`, top: lane * 32 }} />)}
        {flags.map(({ marker, lane, left, width, flip }) => (
          <span className={`pointer-events-none absolute z-10 whitespace-nowrap px-2 py-1 text-xs font-semibold leading-[17px] ${markerTone[marker.tone].flag} ${flip ? "-translate-x-full rounded-l-md rounded-tr-md" : "rounded-r-md rounded-tl-md"}`} key={marker.label} style={{ left: flip ? `${left}%` : `min(${left}%, 100% - ${width}px)`, top: lane * 32 }}>
            {marker.label} {marker.rate.toFixed(4)}%
          </span>
        ))}
      </div>
    );
  });
}

/** 같은 자료를 표로 보여 준다. 막대 높이를 눈으로 비교하기 어려운 사람도 같은 값을 읽을 수 있다. */
export function RateDistributionTable({ zones, companyLabel }: { readonly zones: readonly RateChartZone[]; readonly companyLabel: string }) {
  return (
    <div className="max-h-[376px] overflow-y-auto">
      <table className="w-full text-right text-sm font-medium leading-5 text-grayscale-700">
        <thead className="sticky top-0 h-[46px] bg-white text-grayscale-600">
          <tr><th className="px-1 sm:px-3 text-left font-medium" scope="col">사정률 구간</th><th className="px-1 sm:px-3 font-medium" scope="col">예정가격이 나올 확률</th><th className="px-1 sm:px-3 font-medium" scope="col">{companyLabel}</th>{zones[0]?.advantage ? <th className="px-1 sm:px-3 font-medium" scope="col">평균 대비</th> : null}</tr>
        </thead>
        <tbody>
          {zones.map((zone) => (
            <tr className="h-11 odd:[&>td]:bg-grayscale-50 [&>td:first-child]:rounded-l-lg [&>td:last-child]:rounded-r-lg" key={zone.fromRate}>
              <td className="px-1 sm:px-3 text-left">{zone.fromRate.toFixed(1)}~{(zone.fromRate + ZONE_WIDTH).toFixed(1)}%</td>
              <td className="px-1 sm:px-3">{formatProbability(zone.plannedPriceShare)}</td>
              <td className="px-1 sm:px-3">{formatProbability(zone.companyShare)}</td>
              {zone.advantage ? <td className="whitespace-nowrap px-1 sm:px-3">{zone.advantage}</td> : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TooltipRow({ label, value }: { readonly label: string; readonly value: string }) {
  return <div className="flex justify-between gap-3"><dt>{label}</dt><dd className="font-semibold text-grayscale-800">{value}</dd></div>;
}

function describe(zone: RateChartZone, companyLabel: string): string {
  return [`사정률 ${zone.fromRate.toFixed(1)}%`, `예정가격이 나올 확률 ${formatProbability(zone.plannedPriceShare)}`, `${companyLabel} ${formatProbability(zone.companyShare)}`, ...(zone.advantage ? [`평균 대비 ${zone.advantage}`] : []), ...(zone.notes ?? [])].join(", ");
}

/** 이름표가 다른 이름표나 다른 선과 겹치지 않는 가장 윗줄에 놓는다. 오른쪽이 막히면 왼쪽으로 뒤집고, 둘 다 막히면 차트 안으로 당긴다. */
function placeFlags(markers: readonly RateMarker[], percentOf: (rate: number) => number, chartWidth: number) {
  type Flag = { readonly marker: RateMarker; readonly lane: number; readonly left: number; readonly width: number; readonly flip: boolean; readonly from: number; readonly to: number };
  const placed: Flag[] = [];
  const overlaps = (a: Flag, b: Flag) => a.lane === b.lane && a.from < b.to && b.from < a.to;
  // 선은 자기 이름표에서 아래로만 내려가므로, 더 윗줄에 있는 표의 선만 아랫줄 이름표를 가로지른다.
  const crosses = (a: Flag, b: Flag) => (a.lane > b.lane ? b.left > a.from && b.left < a.to : a.lane < b.lane && a.left > b.from && a.left < b.to);
  for (const marker of [...markers].sort((a, b) => a.rate - b.rate)) {
    const [left, width] = [percentOf(marker.rate), marker.label.length * 12 + 80];
    const share = (width / chartWidth) * 100;
    const sides = [{ flip: false, from: left }, { flip: true, from: left - share }].filter(({ from }) => from >= 0 && from + share <= 100);
    const free = markers.flatMap((_, lane) => (sides.length ? sides : [{ flip: false, from: 100 - share }]).map((side): Flag => ({ marker, lane, left, width, ...side, to: side.from + share })))
      .filter((flag) => !placed.some((other) => overlaps(flag, other)));
    placed.push(free.find((flag) => !placed.some((other) => crosses(flag, other))) ?? free[0]);
  }
  return placed;
}
