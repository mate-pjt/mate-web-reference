"use client";

import { BidDetailCard, BidDetailState } from "@/components/bids/bid-detail-layout";
import { bidTypeLabels } from "@/components/bids/bid-detail-presentation";
import { useBidSection } from "@/components/bids/use-bid-section";
import { loadForecastScorecard } from "@/data/bid-analysis/scorecard-reader";
import type { ForecastScorecard, ScorecardByMonth, ScorecardByType, ScorecardCalibration, ScorecardOpening, ScorecardSummary } from "@/data/bid-analysis/scorecard-types";
import { AnalysisShell } from "./analysis-shell";
import { AnalysisTable, NoticeNameCell } from "./analysis-table";
import { ColumnBars } from "./column-bars";
import { ComparisonBars } from "./comparison-bars";
import { compareWithAverage, formatCount, formatExpectedPosition, formatMultiple, formatProbability, formatRate, formatTimes, formatWon } from "./format";

/** 휴대폰에서도 막대 이름이 겹치지 않을 만큼만 최근 주를 보여 준다. */
const SHOWN_WEEKS = 6;

/** AI 투찰가를 실제 개찰로 채점해 누구에게나 공개한다. 잘 맞은 것만 고르지 않는다. */
export function ScorecardScreen() {
  const scorecard = useBidSection("forecast-scorecard", loadForecastScorecard);
  return (
    <AnalysisShell current="scorecard" description="개찰 전 자료로 만든 AI 투찰가를 실제 개찰 결과로 채점해요. 맞은 것만 고르지 않아요." title="AI 성적표">
      {scorecard.data ? <Scorecard scorecard={scorecard.data} /> : <section className="rounded-[20px] bg-white p-6"><BidDetailState label={scorecard.error ? "AI 성적표를 불러오지 못했어요." : "AI 성적표를 불러오고 있어요."} onRetry={scorecard.error ? scorecard.retry : undefined} /></section>}
    </AnalysisShell>
  );
}

function Scorecard({ scorecard }: { readonly scorecard: ForecastScorecard }) {
  const { summary } = scorecard;
  if (!summary) return <BidDetailCard title="채점 결과"><BidDetailState label="아직 채점한 개찰이 없어요. 개찰 결과가 나오는 대로 채점해요." /></BidDetailCard>;
  return (
    <>
      <Summary summary={summary} />
      <BidDetailCard title="달마다 어땠나요?"><ByMonth rows={scorecard.byMonth} /></BidDetailCard>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <BidDetailCard title="주마다 얼마나 앞섰나요?"><ColumnBars bars={scorecard.byWeek.slice(-SHOWN_WEEKS).map((week) => ({ key: week.weekStart, label: week.weekStart.slice(5).replace("-", "."), value: week.averageMultiple, text: formatMultiple(week.averageMultiple), note: `${formatCount(week.openingCount)}건` }))} caption={`점선은 참여 업체 평균(1배)이에요. 날짜는 그 주의 월요일이에요.${scorecard.byWeek.length > SHOWN_WEEKS ? ` 최근 ${SHOWN_WEEKS}주만 보여 줘요.` : ""}`} reference={1} /></BidDetailCard>
        <BidDetailCard title="업무마다 다른가요?"><ByType rows={scorecard.byType} /></BidDetailCard>
      </div>
      <BidDetailCard title="예측한 확률은 믿을 만한가요?">
        <p className="-mt-3 mb-4 text-sm font-medium leading-5 text-grayscale-600">1순위 확률을 비슷하게 예측한 공고끼리 묶었어요. 예측한 횟수가 개찰 뒤에 실제 투찰 금액으로 다시 계산한 횟수와 비슷할수록 믿을 만해요.</p>
        <Calibration rows={scorecard.calibration} />
        <p className="mt-4 text-sm font-medium leading-5 text-grayscale-600">참여 업체 수 예측은 보통 {summary.companyCountErrorRatio.toFixed(1)}배 안팎으로 빗나가고, 예상 범위 안에 {formatProbability(summary.companyCountCoverage)}가 들어왔어요.</p>
      </BidDetailCard>
      <BidDetailCard title="최근 채점한 공고"><Recent rows={scorecard.recent} /></BidDetailCard>
    </>
  );
}

function Summary({ summary }: { readonly summary: ScorecardSummary }) {
  const multiple = <strong className="font-bold text-primary-400">{formatMultiple(summary.averageMultiple)}</strong>;
  const verdict = { BETTER: <>보다 {multiple} 유리했어요.</>, SIMILAR: "과 비슷했어요.", WORSE: <>의 {multiple}로 불리했어요.</> }[compareWithAverage(summary.averageMultiple)];
  return (
    <section className="grid gap-8 rounded-[20px] bg-white p-6 shadow-[0_0_20px_rgba(0,0,0,0.02)] lg:grid-cols-[1fr_460px]">
      <div>
        <p className="text-xl font-bold leading-7 text-grayscale-800">개찰 {formatCount(summary.openingCount)}건에서 참여 업체 평균{verdict}</p>
        <p className="mt-2 text-base font-medium leading-[22px] text-grayscale-600">{summary.from.replaceAll("-", ".")}~{summary.to.replaceAll("-", ".")}에 열린 개찰 가운데 AI 투찰가를 넣어 볼 수 있던 개찰을 모두 채점했어요.{summary.actualFirstPlaceMultiple === null ? null : ` 실제 1순위 업체들이 넣은 금액의 1순위 확률은 참여 업체 평균의 ${formatMultiple(summary.actualFirstPlaceMultiple)}였어요.`}</p>
        <div className="mt-6 rounded-xl bg-grayscale-50 p-6 text-sm font-medium leading-5 text-grayscale-700">
          <p className="text-base font-semibold leading-[22px] text-grayscale-800">이렇게 채점해요</p>
          <ol className="mt-3 list-decimal space-y-2 pl-5">
            <li>개찰 전까지 나온 자료로만 투찰가를 만들고, 개찰 뒤에는 고치지 않아요.</li>
            <li>개찰이 끝나면 참여 업체 사이에 AI 투찰가를 한 곳 더 넣어요.</li>
            <li>예비가격을 뽑는 1,365가지 방법을 모두 계산해 1순위가 될 확률을 구해요.</li>
          </ol>
          {summary.backtestOpeningCount > 0 ? <p className="mt-3 text-grayscale-600">{formatCount(summary.backtestOpeningCount)}건은 개찰이 끝난 뒤에 예측했어요. 그 주가 시작하기 전까지의 자료만 썼어요.</p> : null}
        </div>
      </div>
      <div>
        <h2 className="mb-5 text-base font-bold leading-[22px] text-grayscale-800">1순위가 될 만한 횟수</h2>
        <ComparisonBars bars={[
          { label: "참여 업체 평균", value: summary.averageFirstPlaceCount, text: formatTimes(summary.averageFirstPlaceCount) },
          { label: "AI 투찰가", value: summary.expectedFirstPlaceCount, text: formatTimes(summary.expectedFirstPlaceCount), emphasized: true },
          { label: "실제 1순위", value: summary.firstPlaceCount, text: `${formatCount(summary.firstPlaceCount)}번` },
        ]} label="1순위가 될 만한 횟수" />
        <p className="mt-5 text-sm font-medium leading-5 text-grayscale-600">실제 1순위는 AI 투찰가가 이번 추첨에서 혼자 1순위였던 횟수예요. 같은 금액을 낸 업체가 있으면 세지 않아요. 추첨 운에 따라 달라지고, 모두 하한선에 못 미쳐 유찰된 개찰은 결과 자료에 없어서 확률로 센 횟수보다 적게 나오는 편이에요.</p>
      </div>
    </section>
  );
}

function ByMonth({ rows }: { readonly rows: readonly ScorecardByMonth[] }) {
  return (
    <>
      <AnalysisTable<ScorecardByMonth> caption="월별 AI 성적" columns={[
        { label: "월", align: "left", cell: (row) => <>{row.month.replace("-", ".")}<span className="block font-medium text-grayscale-600 sm:hidden">{formatCount(row.openingCount)}건</span></> },
        { label: "개찰", wideOnly: true, cell: (row) => `${formatCount(row.openingCount)}건` },
        { label: "평균 대비", cell: (row) => formatMultiple(row.averageMultiple) },
        { label: "1순위보다 유리", cell: (row) => (row.betterThanFirstPlaceShare === null ? "-" : formatProbability(row.betterThanFirstPlaceShare)) },
        { label: "하한선 미달", cell: (row) => formatProbability(row.belowMinimumShare) },
        { label: "10위 안", cell: (row) => formatProbability(row.topTenShare) },
      ]} keyOf={(row) => row.month} minWidth="sm:min-w-[640px]" rows={rows} />
      <p className="mt-4 text-sm font-medium leading-5 text-grayscale-600">‘1순위보다 유리’는 1순위가 나온 개찰 가운데 AI 투찰가의 1순위 확률이 실제 1순위 업체의 확률보다 높았던 비율이에요.</p>
    </>
  );
}

function ByType({ rows }: { readonly rows: readonly ScorecardByType[] }) {
  return <AnalysisTable<ScorecardByType> caption="업무별 AI 성적" columns={[
    { label: "업무", align: "left", cell: (row) => bidTypeLabels[row.bidType] },
    { label: "개찰", width: "w-20", cell: (row) => `${formatCount(row.openingCount)}건` },
    { label: "평균 대비", width: "w-24", cell: (row) => formatMultiple(row.averageMultiple) },
    { label: "하한선 미달", width: "w-24", cell: (row) => formatProbability(row.belowMinimumShare) },
    { label: "10위 안", width: "w-20", cell: (row) => formatProbability(row.topTenShare) },
  ]} keyOf={(row) => row.bidType} minWidth="sm:min-w-[440px]" rows={rows} />;
}

function Calibration({ rows }: { readonly rows: readonly ScorecardCalibration[] }) {
  return <AnalysisTable<ScorecardCalibration> caption="예측한 1순위 횟수와 개찰 뒤 횟수" columns={[
    { label: "예측한 1순위 확률", align: "left", cell: (row) => (row.toProbability === null ? `${formatProbability(row.fromProbability)} 이상` : `${formatProbability(row.fromProbability)}~${formatProbability(row.toProbability)}`) },
    { label: "공고", cell: (row) => `${formatCount(row.openingCount)}건` },
    { label: "예측한 횟수", cell: (row) => formatTimes(row.predictedCount) },
    { label: "개찰 뒤 계산", cell: (row) => formatTimes(row.expectedCount) },
    { label: "실제 1순위", cell: (row) => `${formatCount(row.actualCount)}번` },
  ]} keyOf={(row) => row.fromProbability} minWidth="sm:min-w-[560px]" rows={rows} />;
}

function Recent({ rows }: { readonly rows: readonly ScorecardOpening[] }) {
  return <AnalysisTable<ScorecardOpening> caption="최근 채점한 공고" columns={[
    { label: "공고명", align: "left", cell: (row) => <NoticeNameCell bidNoticeId={row.bidNoticeId} name={row.noticeName} note={`${row.openedOn.replaceAll("-", ".")} · ${formatCount(row.companyCount)}곳\nAI ${formatWon(row.forecastAmount)}\n${formatRate(row.forecastRate)}\n예정가격 ${formatRate(row.plannedPriceRate)}`} /> },
    { label: "개찰일", width: "w-28", wideOnly: true, cell: (row) => row.openedOn.replaceAll("-", ".") },
    { label: "참여", width: "w-20", wideOnly: true, cell: (row) => `${formatCount(row.companyCount)}곳` },
    { label: "결과", width: "w-24", cell: formatExpectedPosition },
    { label: "평균 대비", width: "w-24", cell: (row) => formatMultiple(row.averageMultiple) },
    { label: "AI 투찰가와 사정률", width: "w-48", wideOnly: true, cell: (row) => <>{formatWon(row.forecastAmount)}<span className="block font-medium text-grayscale-600">{formatRate(row.forecastRate)}</span></> },
    { label: "예정가격", width: "w-48", wideOnly: true, cell: (row) => formatRate(row.plannedPriceRate) },
  ]} keyOf={(row) => row.bidNoticeId} minWidth="sm:min-w-[1000px]" rows={rows} />;
}
