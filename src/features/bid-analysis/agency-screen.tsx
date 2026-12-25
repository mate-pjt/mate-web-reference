"use client";

import { useState } from "react";
import Link from "@/components/ui/fixture-link";
import { BidDetailCard, BidDetailState } from "@/components/bids/bid-detail-layout";
import { loadAgencyAnalysis } from "@/data/bid-analysis/agency-reader";
import type { AgencyAnalysis, AgencyAnalysisSummary, AgencyGap, AgencyMonth, AgencyOpening, AgencyRegular } from "@/data/bid-analysis/agency-types";
import type { AnalysisFilter } from "@/data/bid-analysis/performance-reader";
import { AnalysisFilters, AnalysisShell, SignedInOnly } from "./analysis-shell";
import { AnalysisTable, NoticeNameCell } from "./analysis-table";
import { ColumnBars } from "./column-bars";
import { formatCount, formatMultiple, formatProbability, formatRate } from "./format";
import { SegmentedChoice } from "./number-field";
import { RateDistributionChart } from "./rate-distribution-chart";
import { RateHistoryChart } from "./rate-history-chart";
import { useMemberSection } from "./use-member-section";

/** 추첨 확률로 예정가격의 절반이 들어오는 사정률 범위 */
const middleHalf = { 2: { from: 99.6414, to: 100.3586 }, 3: { from: 99.3607, to: 100.4345 } } as const;

const verdicts: Record<AgencyAnalysisSummary["drawVerdict"], string> = {
  AS_EXPECTED: "추첨 확률대로 고르게 나왔어요. 높게 나오거나 낮게 나오는 버릇은 없어요.",
  UNUSUAL: "이 기간에는 추첨 확률보다 한쪽으로 치우쳤어요. 다음 개찰에도 그렇다는 뜻은 아니에요.",
  TOO_FEW: "업체가 많이 참여한 개찰이 적어서, 한쪽으로 치우쳤는지 아직 말할 수 없어요.",
};

/** 발주기관 하나의 예정가격과 참여 업체를 분석한 화면이다. */
export function AgencyScreen({ agencyId }: { readonly agencyId: number }) {
  const [filter, setFilter] = useState<AnalysisFilter>({ months: 6, bidType: "ALL" });
  return (
    <AnalysisShell current="agencies" description="예정가격이 어떻게 나왔고 업체들이 어디에 몰렸는지 볼 수 있어요." filter={<AnalysisFilters onChange={setFilter} value={filter} />} title="발주기관 분석">
      <SignedInOnly message="로그인하면 발주기관 분석을 볼 수 있어요." returnTo={`/analysis/agencies/${agencyId}`}>
        <Agency agencyId={agencyId} filter={filter} />
      </SignedInOnly>
    </AnalysisShell>
  );
}

function Agency({ agencyId, filter }: { readonly agencyId: number; readonly filter: AnalysisFilter }) {
  const analysis = useMemberSection(`agency:${agencyId}:${filter.months}:${filter.bidType}`, (accessToken, signal) => loadAgencyAnalysis(accessToken, agencyId, filter, signal));
  if (!analysis.data?.summary) return <section className="rounded-[20px] bg-white p-6"><BidDetailState label={analysis.error ? "발주기관 분석을 불러오지 못했어요." : analysis.data ? "이 기간에는 분석할 개찰이 없어요. 기간이나 업무를 바꿔 보세요." : "발주기관을 분석하고 있어요."} onRetry={analysis.error ? analysis.retry : undefined} /></section>;
  const { summary, history, zones, months, numbers, gaps, regulars } = analysis.data;
  return (
    <>
      <Overview analysis={analysis.data} summary={summary} />
      <History history={history} reservePriceRange={summary.reservePriceRange} />
      <Distribution zones={zones} />
      <BidDetailCard title="달마다 달랐나요?"><Months months={months} /></BidDetailCard>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <BidDetailCard title="예비가격 번호는 고르게 뽑혔나요?">
          <ColumnBars bars={numbers.map((item) => ({ key: item.number, label: String(item.number), value: item.drawnCount, text: formatCount(item.drawnCount) }))} caption="점선은 고르게 뽑힐 때의 횟수예요. 번호에 붙는 예비가격은 공고마다 섞여서, 자주 뽑힌 번호를 골라도 유리해지지 않아요." reference={numbers.reduce((sum, item) => sum + item.drawnCount, 0) / numbers.length} />
        </BidDetailCard>
        <BidDetailCard title="1순위는 하한선에 얼마나 붙나요?">
          <Gaps gaps={gaps} />
          <p className="mt-4 text-sm font-medium leading-5 text-grayscale-600">업체가 많을수록 1순위 금액이 하한선에 바짝 붙어요. 참여가 많은 공고에서는 작은 차이로 갈려요.</p>
        </BidDetailCard>
      </div>
      <BidDetailCard title="자주 투찰하는 업체">
        <p className="-mt-3 mb-4 text-sm font-medium leading-5 text-grayscale-600">이 기간에 처음 투찰한 업체가 참여의 {formatProbability(summary.newcomerShare)}였고, 1순위의 {formatProbability(summary.repeatedWinnerShare)}는 두 번 이상 1순위가 된 업체가 가져갔어요.</p>
        <Regulars regulars={regulars} />
      </BidDetailCard>
    </>
  );
}

function Overview({ analysis, summary }: { readonly analysis: AgencyAnalysis; readonly summary: AgencyAnalysisSummary }) {
  const facts = [
    { label: "분석한 개찰", value: `${formatCount(summary.openingCount)}건`, note: `${analysis.from.replaceAll("-", ".")}~\u200b${analysis.to.replaceAll("-", ".")}` },
    { label: "예비가격 범위", value: summary.reservePriceRange ? `±${summary.reservePriceRange}%` : "-", note: summary.reservePriceRange ? "가장 많이 쓴 범위예요" : "범위를 아는 개찰이 없어요" },
    { label: "예정가격 중앙값", value: formatRate(summary.medianRate, 3), note: "가운데 있는 개찰의 사정률이에요" },
    { label: "최근 20건 평균", value: summary.recentAverageRate === null ? "-" : formatRate(summary.recentAverageRate, 3), note: summary.recentAverageRate === null ? "20건부터 보여드려요" : "다음 예정가격과는 관계없어요" },
    { label: "보통 참여 업체", value: `${formatCount(summary.medianCompanyCount)}곳`, note: "참여 수의 중앙값이에요" },
  ];
  return (
    <section className="rounded-[20px] bg-white p-6 shadow-[0_0_20px_rgba(0,0,0,0.02)]">
      <p className="text-xl font-bold leading-7 text-grayscale-800">{analysis.agencyName}의 예정가격은 평균 <strong className="font-bold text-primary-400">{formatRate(summary.averageRate, 3)}</strong>였어요.</p>
      <p className="mt-2 text-base font-medium leading-[22px] text-grayscale-600">{verdicts[summary.drawVerdict]}</p>
      <dl className="mt-6 grid grid-cols-2 gap-x-4 gap-y-6 rounded-xl bg-grayscale-50 p-6 lg:grid-cols-5">
        {facts.map((fact) => <div key={fact.label}><dt className="text-sm font-medium leading-5 text-grayscale-600">{fact.label}</dt><dd className="mt-1 text-lg font-bold leading-[25px] text-grayscale-800">{fact.value}</dd><dd className="mt-1 text-sm font-medium leading-5 text-grayscale-600">{fact.note}</dd></div>)}
      </dl>
    </section>
  );
}

const firstPlaceRateOf = ({ firstPlaceRate }: AgencyOpening) => (firstPlaceRate === null ? "없음" : formatRate(firstPlaceRate));

/** 최근 100건의 예정가격과 1순위 금액. 그래프는 오래된 개찰부터, 표는 최근 개찰부터 보여 준다. */
function History({ history, reservePriceRange }: { readonly history: readonly AgencyOpening[]; readonly reservePriceRange: AgencyAnalysisSummary["reservePriceRange"] }) {
  const [asTable, setAsTable] = useState(false);
  return (
    <BidDetailCard title="예정가격은 어떻게 나왔나요?">
      <div className="-mt-2 mb-4 flex justify-end"><button className="text-sm font-semibold leading-5 text-primary-500" onClick={() => setAsTable(!asTable)} type="button">{asTable ? "그래프로 보기" : "표로 보기"}</button></div>
      {asTable ? <div className="max-h-[480px] overflow-y-auto"><AnalysisTable<AgencyOpening> caption="개찰별 예정가격" columns={[
        { label: "공고명", align: "left", cell: (opening) => <NoticeNameCell bidNoticeId={opening.bidNoticeId} name={opening.noticeName} note={`${opening.openedOn.replaceAll("-", ".")} · ${formatCount(opening.companyCount)}곳\n1순위 ${firstPlaceRateOf(opening)}`} /> },
        { label: "개찰일", width: "w-28", wideOnly: true, cell: (opening) => opening.openedOn.replaceAll("-", ".") },
        { label: "참여", width: "w-20", wideOnly: true, cell: (opening) => `${formatCount(opening.companyCount)}곳` },
        { label: "예정가격", width: "w-48", cell: (opening) => formatRate(opening.plannedPriceRate) },
        { label: "1순위 금액", width: "w-48", wideOnly: true, cell: firstPlaceRateOf },
      ]} keyOf={(opening) => opening.bidNoticeId} minWidth="sm:min-w-[880px]" rows={[...history].reverse()} /></div>
        : <RateHistoryChart averageOf={20} band={reservePriceRange ? { ...middleHalf[reservePriceRange], label: "예정가격 절반이 나오는 범위" } : undefined} comparedLabel="1순위 금액" points={history.map((opening) => ({ date: opening.openedOn, title: opening.noticeName, plannedPriceRate: opening.plannedPriceRate, comparedRate: opening.firstPlaceRate, highlighted: false, result: `${formatCount(opening.companyCount)}곳 참여` }))} />}
    </BidDetailCard>
  );
}

type Compared = "company" | "opening";

function Distribution({ zones }: { readonly zones: AgencyAnalysis["zones"] }) {
  const [compared, setCompared] = useState<Compared>("company");
  if (zones.length === 0) return <BidDetailCard title="업체들은 어디에 몰렸나요?"><BidDetailState label="예비가격 범위를 알 수 없어서 분포를 그리지 못했어요." /></BidDetailCard>;
  const crowded = zones.reduce((most, zone) => (zone.companyShare > most.companyShare ? zone : most));
  const outsideShare = 1 - zones.reduce((sum, zone) => sum + zone.companyShare, 0);
  const openingCount = zones.reduce((sum, zone) => sum + zone.openingCount, 0);
  const companyNote = crowded.companyShare === 0 ? "예정가격이 나올 수 있는 구간에 넣은 투찰이 없어요."
    : `이 기관에서는 업체들이 ${crowded.fromRate.toFixed(1)}~${(crowded.fromRate + 0.1).toFixed(1)}%에 가장 많이 몰렸어요. 아래 막대가 짧은 구간이 덜 붐비는 자리예요.${outsideShare >= 0.0001 ? ` 예정가격이 나올 수 없는 구간에 넣은 투찰 ${formatProbability(outsideShare)}는 뺐어요.` : ""}`;
  return (
    <BidDetailCard title="업체들은 어디에 몰렸나요?">
      <div className="-mt-2 mb-4 flex justify-end"><SegmentedChoice<Compared> label="견줄 값" onChange={setCompared} options={[{ value: "company", label: "업체 투찰" }, { value: "opening", label: "실제 예정가격" }]} size="tab" value={compared} /></div>
      <RateDistributionChart companyLabel={compared === "company" ? "업체가 넣은 비율" : "예정가격이 실제로 나온 비율"} markers={[]} zones={zones.map((zone) => ({ fromRate: zone.fromRate, plannedPriceShare: zone.expectedShare, companyShare: compared === "company" ? zone.companyShare : zone.openingCount / Math.max(openingCount, 1), notes: [`실제 개찰 ${formatCount(zone.openingCount)}건`] }))} />
      <p className="mt-3 text-sm font-medium leading-5 text-grayscale-600">{compared === "company" ? companyNote : "개찰이 많아질수록 아래 막대가 위 막대와 같은 모양이 돼요. 업체가 적은 공고는 예정가격이 높게 뽑히면 모두 하한선 미달로 유찰돼서, 남은 결과는 조금 낮아 보일 수 있어요."}</p>
    </BidDetailCard>
  );
}

function Months({ months }: { readonly months: readonly AgencyMonth[] }) {
  return <AnalysisTable<AgencyMonth> caption="월별 예정가격" columns={[
    { label: "월", align: "left", cell: (row) => <>{row.month.replace("-", ".")}<span className="block font-medium text-grayscale-600 sm:hidden">{formatCount(row.openingCount)}건</span></> },
    { label: "개찰", wideOnly: true, cell: (row) => `${formatCount(row.openingCount)}건` },
    { label: "예정가격 평균", cell: (row) => formatRate(row.averageRate, 3) },
    { label: "나온 범위", cell: (row) => <>{row.lowestRate.toFixed(3)}~<wbr />{row.highestRate.toFixed(3)}%</> },
    { label: "보통 참여 업체", cell: (row) => `${formatCount(row.medianCompanyCount)}곳` },
  ]} keyOf={(row) => row.month} minWidth="sm:min-w-[640px]" rows={months} />;
}

function Gaps({ gaps }: { readonly gaps: readonly AgencyGap[] }) {
  return <AnalysisTable<AgencyGap> caption="참여 업체 수별 1순위와 하한선의 간격" columns={[
    { label: "참여 업체", align: "left", cell: (gap) => (gap.toCompanyCount === null ? `${formatCount(gap.fromCompanyCount)}곳 이상` : `${formatCount(gap.fromCompanyCount)}~${formatCount(gap.toCompanyCount)}곳`) },
    { label: "개찰", width: "w-24", cell: (gap) => `${formatCount(gap.openingCount)}건` },
    { label: "하한선과의 간격", width: "w-36", cell: (gap) => `${gap.medianGap.toFixed(4)}%p` },
  ]} keyOf={(gap) => gap.fromCompanyCount} minWidth="sm:min-w-[420px]" rows={gaps} />;
}

function Regulars({ regulars }: { readonly regulars: readonly AgencyRegular[] }) {
  return <AnalysisTable<AgencyRegular> caption="자주 투찰하는 업체" columns={[
    { label: "업체명", align: "left", cell: (regular) => <Link className="hover:text-primary-400" href={`/analysis/companies/${regular.bidderId}`}>{regular.companyName}</Link> },
    { label: "투찰", width: "w-32", cell: (regular) => `${formatCount(regular.bidCount)}번` },
    { label: "1순위", width: "w-32", cell: (regular) => `${formatCount(regular.firstPlaceCount)}번` },
    { label: "평균 대비", width: "w-32", cell: (regular) => formatMultiple(regular.averageMultiple) },
  ]} keyOf={(regular) => regular.bidderId} minWidth="sm:min-w-[640px]" rows={regulars} />;
}
