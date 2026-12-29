"use client";

import { useState } from "react";
import Link from "@/components/ui/fixture-link";
import { ActionButton } from "@/components/ui/reference-controls";
import { CHANCE_WIDTH, saferZoneOf, type BidForecast, type ForecastTopZone, type ForecastZone } from "@/data/bid-analysis/forecast-types";
import { ChanceCurveChart } from "./chance-curve-chart";
import { CopyAmountButton } from "./copy-amount-button";
import { formatCount, formatMultiple, formatProbability, formatRate, formatWon } from "./format";
import { SegmentedChoice } from "./number-field";
import { RateDistributionChart, RateDistributionTable, type RateMarker } from "./rate-distribution-chart";

const SHORT_TOP_ZONES = 3;
const COMPANY_LABEL = "업체가 넣을 비율";

/** 1순위 확률이 높으면서 하한선에 덜 미달하는 금액과, 왜 그 금액인지를 보여 준다. 사정률을 고르면 계산기로 넘긴다. */
export function BidForecastContent({ forecast, amountAt, onSelect }: {
  readonly forecast: BidForecast;
  /** 이 공고의 조건으로 사정률을 투찰금액으로 바꾼다. */
  readonly amountAt: (rate: number) => number;
  readonly onSelect: (rate: number) => void;
}) {
  const { recommended } = forecast;
  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="text-xl font-bold leading-7 text-grayscale-800">이 공고는 <strong className="font-bold text-primary-400">{formatWon(recommended.bidAmount)}</strong>에 넣는 걸 추천해요.</p>
        <p className="mt-2 text-base font-medium leading-[22px] text-grayscale-600">사정률 {formatRate(recommended.rate)}. 1순위가 될 확률이 참여 업체 평균의 {formatMultiple(recommended.averageMultiple)}예요.</p>
        <div className="mt-4 flex gap-2">
          <ActionButton onClick={() => onSelect(recommended.rate)}>계산기에 넣기</ActionButton>
          <CopyAmountButton amount={recommended.bidAmount} />
        </div>
      </div>
      <ForecastFacts forecast={forecast} onSelect={onSelect} />
      <ForecastCharts amountAt={amountAt} forecast={forecast} onSelect={onSelect} />
      <TopZones onSelect={onSelect} zones={forecast.topZones} />
      <p className="text-sm font-medium leading-5 text-grayscale-600">
        예정가격은 추첨으로 정해져서 누구도 맞힐 수 없어요. AI 투찰가는 예정가격이 자주 나오면서 다른 업체가 덜 몰리는 금액을 골라요. 여러 회사가 같은 금액을 넣지 않도록 회사마다 조금씩 다르게 추천해요. 비슷한 공고 {formatCount(forecast.similarOpeningCount)}건의 개찰 결과({formatDay(forecast.learnedFrom)}~{formatDay(forecast.learnedUntil)})로 계산했어요.{" "}
        <Link className="font-semibold text-primary-500" href="/forecasts/scorecard">AI 성적표 보기</Link>
      </p>
    </div>
  );
}

function ForecastFacts({ forecast, onSelect }: { readonly forecast: BidForecast; readonly onSelect: (rate: number) => void }) {
  const { recommended } = forecast;
  const safer = saferZoneOf(forecast);
  const facts = [
    { label: "1순위 확률", value: formatProbability(recommended.firstPlaceProbability), note: `참여 업체 평균 ${formatProbability(forecast.averageProbability)}` },
    { label: "평균 대비", value: formatMultiple(recommended.averageMultiple), note: "1배면 평균과 같아요" },
    { label: "예상 참여", value: `${formatCount(forecast.expectedCompanyCount)}곳`, note: `보통 ${formatCount(forecast.expectedCompanyCountLow)}~${formatCount(forecast.expectedCompanyCountHigh)}곳` },
    { label: "하한선 미달 가능성", value: formatProbability(recommended.belowMinimumProbability), note: "낮을수록 안전해요" },
  ];
  return (
    <div className="rounded-xl bg-grayscale-50 p-6">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-4">
        {facts.map((fact) => (
          <div key={fact.label}>
            <dt className="text-sm font-medium leading-5 text-grayscale-600">{fact.label}</dt>
            <dd className="mt-1 text-xl font-bold leading-7 text-grayscale-800">{fact.value}</dd>
            <dd className="mt-1 text-sm font-medium leading-5 text-grayscale-600">{fact.note}</dd>
          </div>
        ))}
      </dl>
      {safer ? (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-grayscale-200 pt-4 text-sm leading-5">
          <p className="font-medium text-grayscale-700">하한선 미달이 걱정되면 <strong className="font-bold text-grayscale-800">{formatWon(safer.bidAmount)}</strong>도 있어요. 하한선 미달 가능성은 {formatProbability(safer.belowMinimumProbability)}, 1순위 확률은 {formatProbability(safer.firstPlaceProbability)}예요.</p>
          <button aria-label="미달이 적은 금액을 계산기에 넣기" className="font-semibold text-primary-500" onClick={() => onSelect(safer.rate)} type="button">계산기에 넣기</button>
        </div>
      ) : null}
    </div>
  );
}

type ChartView = "chance" | "distribution" | "table";

function ForecastCharts({ forecast, amountAt, onSelect }: { readonly forecast: BidForecast; readonly amountAt: (rate: number) => number; readonly onSelect: (rate: number) => void }) {
  const [view, setView] = useState<ChartView>("chance");
  const markers: RateMarker[] = [{ label: "추천", rate: forecast.recommended.rate, tone: "recommended" }];
  const zones = forecast.zones.map((zone) => {
    const chance = chanceInZone(forecast, zone.fromRate);
    return { ...zone, advantage: formatMultiple(chance / forecast.averageProbability), notes: [`1순위 확률 ${formatProbability(chance)}`] };
  });
  const chosen = forecast.zones.find((zone) => forecast.recommended.rate >= zone.fromRate && forecast.recommended.rate < zone.fromRate + 0.1);
  const crowded = forecast.zones.reduce((most, zone) => (zone.companyShare > most.companyShare ? zone : most));
  const companiesIn = (zone: ForecastZone) => Math.max(Math.round(zone.companyShare * forecast.expectedCompanyCount), 1);
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-base font-bold leading-[22px] text-grayscale-800">사정률별로 보기</h3>
        <SegmentedChoice<ChartView> label="보는 방식" onChange={setView} options={[{ value: "chance", label: "1순위 확률" }, { value: "distribution", label: "업체 분포" }, { value: "table", label: "표" }]} size="tab" value={view} />
      </div>
      {view === "chance" ? <ChanceCurveChart amountAt={amountAt} averageProbability={forecast.averageProbability} chances={forecast.chances} markers={markers} onSelect={onSelect} /> : null}
      {view === "distribution" ? <RateDistributionChart companyLabel={COMPANY_LABEL} markers={markers} zones={zones} /> : null}
      {view === "table" ? <RateDistributionTable companyLabel={COMPANY_LABEL} zones={zones} /> : null}
      {chosen && companiesIn(crowded) > companiesIn(chosen) ? (
        <p className="mt-3 text-sm font-medium leading-5 text-grayscale-600">
          추천 구간에는 업체가 {formatCount(companiesIn(chosen))}곳쯤만 들어올 것으로 보여요. 가장 붐비는 {formatZone(crowded.fromRate)} 구간에는 {formatCount(companiesIn(crowded))}곳쯤 몰려요.
        </p>
      ) : null}
    </div>
  );
}

function TopZones({ zones, onSelect }: { readonly zones: readonly ForecastTopZone[]; readonly onSelect: (rate: number) => void }) {
  const [showsAll, setShowsAll] = useState(false);
  const shown = showsAll ? zones : zones.slice(0, SHORT_TOP_ZONES);
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-3">
        <h3 className="text-base font-bold leading-[22px] text-grayscale-800">추천 구간 TOP {zones.length}</h3>
        {zones.length > SHORT_TOP_ZONES ? <button aria-expanded={showsAll} className="text-sm font-semibold leading-5 text-primary-500" onClick={() => setShowsAll(!showsAll)} type="button">{showsAll ? "접기" : "모두 보기"}</button> : null}
      </div>
      <div className="relative overflow-x-auto">
        <table className="w-full border-separate border-spacing-0 whitespace-nowrap text-right text-sm font-semibold leading-5 text-grayscale-700 max-sm:[&_:is(td,th)]:px-1.5 max-sm:[&_:is(td,th)]:py-2 sm:min-w-[720px] sm:table-fixed">
          <colgroup className="max-sm:hidden"><col className="w-14" /><col className="w-[124px]" /><col /><col className="w-24" /><col className="w-20" /><col className="w-24" /><col className="w-20" /><col className="w-16" /></colgroup>
          <thead className="h-[46px] text-grayscale-600">
            <tr>
              <th className="px-3 text-center font-medium max-sm:hidden" scope="col">순위</th>
              <th className="px-3 text-left font-medium" scope="col">사정률 구간<span className="block sm:hidden">투찰금액</span></th>
              <th className="px-3 font-medium max-sm:hidden" scope="col">투찰금액</th>
              <th className="px-3 font-medium" scope="col">1순위 확률<span className="block sm:hidden">평균 대비</span></th>
              <th className="px-3 font-medium max-sm:hidden" scope="col">평균 대비</th>
              <th className="px-3 font-medium max-sm:whitespace-normal" scope="col">미달 가능성</th>
              <th className="px-3 font-medium max-sm:hidden" scope="col">업체 비중</th>
              <th className="px-3 font-medium" scope="col"><span className="sr-only">계산기</span></th>
            </tr>
          </thead>
          <tbody>
            {shown.map((zone) => (
              <tr className="h-12 odd:[&>td]:bg-grayscale-50 [&>td:first-child]:rounded-l-lg max-sm:[&>td:nth-child(2)]:rounded-l-lg [&>td:last-child]:rounded-r-lg" key={zone.rank}>
                <td className="px-3 text-center max-sm:hidden">{zone.rank}</td>
                <td className="px-3 text-left">{formatZone(zone.fromRate)}<span className="block font-medium text-grayscale-600 sm:hidden">{formatWon(zone.bidAmount)}</span></td>
                <td className="px-3 max-sm:hidden">{formatWon(zone.bidAmount)}</td>
                <td className="px-3">{formatProbability(zone.firstPlaceProbability)}<span className="block font-medium text-grayscale-600 sm:hidden">{formatMultiple(zone.averageMultiple)}</span></td>
                <td className="px-3 max-sm:hidden">{formatMultiple(zone.averageMultiple)}</td>
                <td className="px-3">{formatProbability(zone.belowMinimumProbability)}</td>
                <td className="px-3 max-sm:hidden">{formatProbability(zone.companyShare)}</td>
                <td className="px-3"><button aria-label={`${zone.rank}위 구간을 계산기에 넣기`} className="text-primary-500" onClick={() => onSelect(zone.rate)} type="button">넣기</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const formatZone = (fromRate: number) => `${fromRate.toFixed(1)}~${(fromRate + 0.1).toFixed(1)}%`;

/** 0.05%p 칸 두 개의 평균으로 0.1%p 구간의 1순위 확률을 구한다. */
function chanceInZone(forecast: BidForecast, fromRate: number): number {
  const cells = forecast.chances.filter((cell) => cell.fromRate > fromRate - CHANCE_WIDTH / 2 && cell.fromRate < fromRate + 0.1 - CHANCE_WIDTH / 2);
  return cells.length ? cells.reduce((sum, cell) => sum + cell.firstPlaceProbability, 0) / cells.length : 0;
}

/** 2026-10-13 → 10월 13일 */
function formatDay(date: string): string {
  const [, month, day] = date.split("-").map(Number);
  return `${month}월 ${day}일`;
}
