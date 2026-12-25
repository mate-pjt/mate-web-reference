"use client";

import { useState } from "react";
import Link from "@/components/ui/fixture-link";
import { BidDetailCard, BidDetailState } from "@/components/bids/bid-detail-layout";
import { Pagination } from "@/components/ui/pagination";
import { Switch } from "@/components/ui/reference-controls";
import { loadPerformanceOpenings, type AnalysisFilter, type BidderTarget } from "@/data/bid-analysis/performance-reader";
import type { BidPerformance, PerformanceAgency, PerformanceHistoryPoint, PerformanceOpening, PerformanceRateBand, PerformanceRival, PerformanceSummary } from "@/data/bid-analysis/performance-types";
import { AnalysisTable, NoticeNameCell } from "./analysis-table";
import { ComparisonBars } from "./comparison-bars";
import { compareWithAverage, formatCount, formatExpectedPosition, formatMultiple, formatOpeningPosition, formatProbability, formatRate, formatWon } from "./format";
import { SegmentedChoice } from "./number-field";
import { RateDistributionChart } from "./rate-distribution-chart";
import { RateHistoryChart } from "./rate-history-chart";
import { useMemberSection } from "./use-member-section";

/** 투찰이 이보다 적으면 우연의 영향이 커서 평가 대신 안내를 덧붙인다. */
const ENOUGH_BIDS = 30;

/** 업체 하나의 투찰 성적표. target이 null이면 우리 회사다. */
export function PerformanceReport({ performance, target, filter }: { readonly performance: BidPerformance; readonly target: BidderTarget; readonly filter: AnalysisFilter }) {
  const { summary } = performance;
  const who = target === null ? "우리 회사" : "이 업체";
  if (!summary) return <BidDetailCard title="투찰 성적"><BidDetailState label="이 기간에는 분석할 투찰이 없어요. 기간이나 업무를 바꿔 보세요." /></BidDetailCard>;
  return (
    <>
      <Overview summary={summary} who={who} />
      <History forecast={summary.forecast} history={performance.history} who={who} />
      <BidDetailCard title="어느 금액대에 넣었을까요?">
        {performance.rateZones.length === 0 ? <BidDetailState label="예비가격 범위를 알 수 없어서 분포를 그리지 못했어요." />
          : <RateDistributionChart companyLabel={`${who} 투찰 비율`} isMine markers={[]} zones={performance.rateZones.map((zone) => ({ fromRate: zone.fromRate, plannedPriceShare: zone.plannedPriceShare, companyShare: zone.bidShare }))} />}
        <div className="mt-6"><RateBands bands={performance.rateBands} total={summary.openingCount} who={who} /></div>
      </BidDetailCard>
      <Openings filter={filter} key={`${filter.months}:${filter.bidType}`} target={target} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <BidDetailCard title="자주 투찰한 기관"><Agencies agencies={performance.agencies} /></BidDetailCard>
        <BidDetailCard title="자주 만난 업체"><Rivals rivals={performance.rivals} who={who} /></BidDetailCard>
      </div>
    </>
  );
}

function Overview({ summary, who }: { readonly summary: PerformanceSummary; readonly who: string }) {
  const { forecast } = summary;
  const facts = [
    { label: "1순위가 될 만한 횟수", value: `${summary.expectedFirstPlaceCount.toFixed(1)}번`, note: `참여 업체 평균은 ${summary.averageFirstPlaceCount.toFixed(1)}번이에요` },
    { label: "하한선 미달", value: `${formatCount(summary.belowMinimumCount)}번`, note: `투찰의 ${formatProbability(summary.belowMinimumCount / summary.openingCount)}` },
    { label: "보통 경쟁 업체", value: `${formatCount(summary.medianCompanyCount)}곳`, note: "참여 수의 중앙값이에요" },
  ];
  return (
    <section className="grid gap-8 rounded-[20px] bg-white p-6 shadow-[0_0_20px_rgba(0,0,0,0.02)] lg:grid-cols-[1fr_460px]">
      <div>
        <p className="text-xl font-bold leading-7 text-grayscale-800">{formatCount(summary.openingCount)}번 투찰해서 <strong className="font-bold text-primary-400">{formatCount(summary.firstPlaceCount)}번</strong> 1순위가 됐어요.</p>
        <p className="mt-2 text-base font-medium leading-[22px] text-grayscale-600">{verdictOf(summary)}</p>
        <dl className="mt-6 grid gap-4 rounded-xl bg-grayscale-50 p-6 sm:grid-cols-3">
          {facts.map((fact) => <div key={fact.label}><dt className="text-sm font-medium leading-5 text-grayscale-600">{fact.label}</dt><dd className="mt-1 text-xl font-bold leading-7 text-grayscale-800">{fact.value}</dd><dd className="mt-1 text-sm font-medium leading-5 text-grayscale-600">{fact.note}</dd></div>)}
        </dl>
        <p className="mt-4 text-sm font-medium leading-5 text-grayscale-600">
          {summary.openingCount < ENOUGH_BIDS ? `투찰이 ${ENOUGH_BIDS}번보다 적어서 우연의 영향이 커요. ` : null}
          {summary.excludedOpeningCount > 0 ? `예비가격이나 A값이 공개되지 않은 경우처럼 다시 계산할 수 없는 투찰 ${formatCount(summary.excludedOpeningCount)}번은 뺐어요.` : null}
        </p>
      </div>
      <div>
        <h2 className="mb-5 text-base font-bold leading-[22px] text-grayscale-800">1순위에 얼마나 유리했나요?</h2>
        <ComparisonBars bars={[
          { label: "참여 업체 평균", value: 1, text: formatMultiple(1) },
          { label: who, value: summary.averageMultiple, text: formatMultiple(summary.averageMultiple), emphasized: true },
          ...(forecast ? [{ label: "AI 투찰가", value: forecast.averageMultiple, text: formatMultiple(forecast.averageMultiple) }] : []),
        ]} label="참여 업체 평균과 견준 배율" />
        <p className="mt-5 text-sm font-medium leading-5 text-grayscale-600">개찰마다 1,365가지 추첨을 모두 계산해 1순위 확률을 견줬어요.{forecast ? ` AI 투찰가는 개찰 전 자료로 예측한 ${formatCount(forecast.openingCount)}건만 셌어요.` : null}</p>
      </div>
    </section>
  );
}

/** 금액을 얼마나 잘 골랐는지와 실제 결과가 운이었는지를 한 문장으로 말한다. */
function verdictOf({ averageMultiple, expectedFirstPlaceCount, firstPlaceCount }: PerformanceSummary): string {
  const amount = {
    BETTER: `참여 업체 평균보다 ${formatMultiple(averageMultiple)} 유리한 금액을 골라 왔어요.`,
    SIMILAR: "참여 업체 평균과 비슷한 금액을 넣어 왔어요.",
    WORSE: "참여 업체 평균보다 불리한 금액을 넣어 왔어요.",
  }[compareWithAverage(averageMultiple)];
  // 기대 횟수의 우연한 흔들림은 대략 제곱근만큼이다.
  const spread = Math.sqrt(Math.max(expectedFirstPlaceCount, 1));
  const luck = firstPlaceCount > expectedFirstPlaceCount + spread ? "실제 1순위는 이 금액으로 기대할 수 있는 횟수보다 많았어요." : firstPlaceCount < expectedFirstPlaceCount - spread ? "실제 1순위는 기대보다 적었어요. 금액보다 추첨 운이 나빴어요." : "실제 1순위도 이 금액으로 기대할 수 있는 만큼 나왔어요.";
  return `${amount} ${luck}`;
}

type Compared = "bid" | "forecast";

/** 최근 100건의 예정가격에 실제로 넣은 금액을 견준다. 예측이 있으면 같은 개찰에 AI 투찰가를 넣었을 때로 바꿔 볼 수 있다. */
function History({ history, forecast, who }: { readonly history: readonly PerformanceHistoryPoint[]; readonly forecast: PerformanceSummary["forecast"]; readonly who: string }) {
  const [compared, setCompared] = useState<Compared>("bid");
  const labels = { bid: `${who} 투찰`, forecast: "AI 투찰가" };
  const points = history.map((point) => ({
    date: point.openedOn, title: point.noticeName, plannedPriceRate: point.plannedPriceRate,
    ...(compared === "bid" ? { comparedRate: point.bidRate, highlighted: point.openingRank === 1, result: formatOpeningPosition(point) }
      : { comparedRate: point.forecast?.rate ?? null, highlighted: point.forecast?.openingRank === 1 && point.forecast.sameAmountCompanyCount === 1, result: point.forecast ? formatExpectedPosition(point.forecast) : "예측 없음" }),
  }));
  return (
    <BidDetailCard title="예정가격과 투찰 금액의 흐름">
      {forecast ? <div className="-mt-2 mb-4 flex justify-end"><SegmentedChoice<Compared> label="견줄 금액" onChange={setCompared} options={[{ value: "bid", label: labels.bid }, { value: "forecast", label: labels.forecast }]} size="tab" value={compared} /></div> : null}
      <RateHistoryChart alsoInScale={history.flatMap((point) => [point.bidRate, point.forecast?.rate ?? point.bidRate])} comparedLabel={labels[compared]} highlightedLabel="1순위" points={points} />
      <p className="mt-4 text-sm font-medium leading-5 text-grayscale-600">
        검은 점이 파란 점 바로 위에 있을수록 1순위에 가까워요. 아래에 있으면 하한선 미달이에요.
        {forecast ? ` AI 투찰가가 있는 ${formatCount(forecast.openingCount)}건만 세면 1순위가 될 만한 횟수는 ${who} ${forecast.bidderExpectedFirstPlaceCount.toFixed(1)}번, AI 투찰가 ${forecast.expectedFirstPlaceCount.toFixed(1)}번이에요.` : null}
      </p>
    </BidDetailCard>
  );
}

const bandName = ({ fromRate, toRate }: PerformanceRateBand) => (fromRate === null ? `${toRate}% 미만` : toRate === null ? `${fromRate}% 이상` : `${fromRate}~${toRate}%`);

function RateBands({ bands, total, who }: { readonly bands: readonly PerformanceRateBand[]; readonly total: number; readonly who: string }) {
  return <AnalysisTable<PerformanceRateBand> caption="사정률 구간별 투찰" columns={[
    { label: "사정률 구간", align: "left", cell: bandName },
    { label: `${who} 투찰`, cell: (band) => <>{formatProbability(band.bidCount / total)}<span className="block font-medium text-grayscale-600">{formatCount(band.bidCount)}번</span></> },
    { label: "참여 업체 전체", cell: (band) => formatProbability(band.companyShare) },
    { label: "하한선 미달", cell: (band) => (band.bidCount ? `${formatCount(band.belowMinimumCount)}번` : "-") },
    { label: "평균 대비", cell: (band) => (band.averageMultiple === null ? "-" : formatMultiple(band.averageMultiple)) },
  ]} keyOf={bandName} minWidth="sm:min-w-[640px]" rows={bands} />;
}

function Openings({ target, filter }: { readonly target: BidderTarget; readonly filter: AnalysisFilter }) {
  const [firstPlaceOnly, setFirstPlaceOnly] = useState(false);
  const [page, setPage] = useState(1);
  const openings = useMemberSection(`openings:${target}:${filter.months}:${filter.bidType}:${firstPlaceOnly}:${page}`, (accessToken, signal) => loadPerformanceOpenings(accessToken, target, filter, firstPlaceOnly, page - 1, signal));
  return (
    <BidDetailCard title="공고별 결과">
      <div className="-mt-2 mb-4 flex items-center justify-end gap-2 text-sm font-medium leading-5 text-grayscale-700">1순위만 보기<Switch checked={firstPlaceOnly} label="1순위만 보기" onChange={(checked) => { setFirstPlaceOnly(checked); setPage(1); }} /></div>
      {!openings.data ? <BidDetailState label={openings.error ? "공고별 결과를 불러오지 못했어요." : "공고별 결과를 불러오고 있어요."} onRetry={openings.error ? openings.retry : undefined} />
        : openings.data.openings.length === 0 ? <BidDetailState label={firstPlaceOnly ? "이 기간에는 1순위가 된 개찰이 없어요." : "이 기간에 투찰한 개찰이 없어요."} />
          : <>
            <AnalysisTable<PerformanceOpening> caption="공고별 투찰 결과" columns={[
              { label: "공고명", align: "left", cell: (opening) => <NoticeNameCell bidNoticeId={opening.bidNoticeId} name={opening.noticeName} note={`${opening.openedOn.replaceAll("-", ".")} · ${formatCount(opening.companyCount)}곳\n${opening.agencyName}`} /> },
              { label: "발주기관", width: "w-40", align: "left", wideOnly: true, cell: (opening) => opening.agencyName },
              { label: "개찰일", width: "w-28", wideOnly: true, cell: (opening) => opening.openedOn.replaceAll("-", ".") },
              { label: "참여", width: "w-20", wideOnly: true, cell: (opening) => `${formatCount(opening.companyCount)}곳` },
              { label: "결과", width: "w-28", cell: formatOpeningPosition },
              { label: "평균 대비", width: "w-20", cell: (opening) => formatMultiple(opening.averageMultiple) },
              { label: "1순위 확률", width: "w-24", cell: (opening) => formatProbability(opening.firstPlaceProbability) },
              { label: "투찰금액과 사정률", width: "w-48", cell: (opening) => <>{opening.bidAmount === null ? "-" : formatWon(opening.bidAmount)}<span className="block font-medium text-grayscale-600">{formatRate(opening.bidRate)}</span></> },
              { label: "AI 투찰가였다면", width: "w-32", cell: (opening) => (opening.forecast ? formatExpectedPosition(opening.forecast) : "-") },
            ]} keyOf={(opening) => opening.bidNoticeId} minWidth="sm:min-w-[1080px]" rows={openings.data.openings} />
            {openings.data.totalPages > 1 ? <div className="mt-6 flex justify-center"><Pagination onPageChange={setPage} page={page} totalPages={openings.data.totalPages} /></div> : null}
          </>}
    </BidDetailCard>
  );
}

function Agencies({ agencies }: { readonly agencies: readonly PerformanceAgency[] }) {
  return <AnalysisTable<PerformanceAgency> caption="자주 투찰한 기관" columns={[
    { label: "기관명", align: "left", cell: (agency) => <Link className="hover:text-primary-400" href={`/analysis/agencies/${agency.agencyId}`}>{agency.agencyName}</Link> },
    { label: "투찰", width: "w-20", cell: (agency) => `${formatCount(agency.bidCount)}번` },
    { label: "1순위", width: "w-20", cell: (agency) => `${formatCount(agency.firstPlaceCount)}번` },
    { label: "평균 대비", width: "w-24", cell: (agency) => formatMultiple(agency.averageMultiple) },
  ]} keyOf={(agency) => agency.agencyId} minWidth="sm:min-w-[440px]" rows={agencies} />;
}

function Rivals({ rivals, who }: { readonly rivals: readonly PerformanceRival[]; readonly who: string }) {
  return <AnalysisTable<PerformanceRival> caption="자주 만난 업체" columns={[
    { label: "업체명", align: "left", cell: (rival) => <Link className="hover:text-primary-400" href={`/analysis/companies/${rival.bidderId}`}>{rival.companyName}</Link> },
    { label: "만난 횟수", width: "w-24", cell: (rival) => `${formatCount(rival.metCount)}번` },
    { label: `${who}가 앞선 비율`, width: "w-44", cell: (rival) => `${formatCount(rival.aheadCount)}번 (${formatProbability(rival.aheadCount / rival.metCount)})` },
  ]} keyOf={(rival) => rival.bidderId} minWidth="sm:min-w-[440px]" rows={rivals} />;
}
