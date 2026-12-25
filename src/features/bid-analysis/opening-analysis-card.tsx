"use client";

import { useState } from "react";
import { TabMenu } from "@/components/ui/tab-menu";
import type { OpeningKey } from "@/data/bid-analysis/opening-reader";
import type { OpeningCompany, OpeningCompetition, OpeningDraw } from "@/data/bid-analysis/opening-types";
import { COMBINATION_COUNT } from "@/data/bid-analysis/reserve-price-draw";
import { compareWithAverage, formatCount, formatExpectedPosition, formatMultiple, formatOpeningPosition, formatPlannedPrice, formatProbability, formatRate, formatWon } from "./format";
import { CombinationBar } from "./combination-bar";
import { CompanyName } from "./company-name";
import { OpeningAmountPanel } from "./opening-amount-panel";
import { OpeningCompanyPanel } from "./opening-company-panel";
import { OpeningLadder } from "./opening-ladder";
import { OpeningReservePrices } from "./opening-reserve-prices";
import { RateDistributionChart, RateDistributionTable, type RateChartZone, type RateMarker } from "./rate-distribution-chart";

const tabs = [
  { value: "distribution", label: "사정률 분포" },
  { value: "companies", label: "업체별 순위" },
  { value: "reserve-prices", label: "예비가격 15개" },
  { value: "amount", label: "금액 바꿔 보기" },
];

/** 끝난 개찰을 1,365가지 추첨으로 다시 계산해, 어떤 금액이 유리했는지와 이번 결과가 운이었는지를 보여 준다. */
export function OpeningAnalysis({ competition, draw, mine, forecast, openingKey }: {
  readonly competition: OpeningCompetition;
  readonly draw: OpeningDraw | null;
  /** 우리 회사가 참여했으면 그 결과 */
  readonly mine: OpeningCompany | null;
  /** 개찰 전 자료로 만든 AI 투찰가를 넣어 본 결과 */
  readonly forecast: OpeningCompany | null;
  readonly openingKey: OpeningKey;
}) {
  const [tab, setTab] = useState("distribution");
  const [asTable, setAsTable] = useState(false);
  const availableTabs = draw ? tabs : tabs.filter((item) => item.value !== "reserve-prices");
  return (
    <div className="flex flex-col gap-6 break-keep">
      <Verdict competition={competition} mine={mine} />
      <Comparison competition={competition} forecast={forecast} mine={mine} />
      <Facts competition={competition} />
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="max-w-full overflow-x-auto"><TabMenu ariaLabel="개찰 분석 보기" className="!w-[520px]" items={availableTabs} onValueChange={setTab} value={tab} /></div>
          {tab === "distribution" ? <button className="text-sm font-semibold leading-5 text-primary-500" onClick={() => setAsTable(!asTable)} type="button">{asTable ? "그래프로 보기" : "표로 보기"}</button> : null}
        </div>
        <div className="mt-6">
          {tab === "distribution" ? <Distribution asTable={asTable} competition={competition} mine={mine} openingKey={openingKey} /> : null}
          {tab === "companies" ? <OpeningCompanyPanel mine={mine} highestProbability={competition.mostFavorable.firstPlaceProbability} openingKey={openingKey} /> : null}
          {tab === "reserve-prices" && draw ? <OpeningReservePrices draw={draw} mine={mine} openingKey={openingKey} plannedPriceRate={competition.plannedPriceRate} /> : null}
          {tab === "amount" ? <OpeningAmountPanel competition={competition} mine={mine} openingKey={openingKey} /> : null}
        </div>
      </div>
      <p className="text-sm font-medium leading-5 text-grayscale-600">
        예비가격은 무작위로 뽑혀요. 이 숫자는 이번 개찰에서 얼마나 유리했는지를 알려 줄 뿐, 다음 개찰의 예정가격을 알려 주지는 않아요.
      </p>
    </div>
  );
}

function Verdict({ competition, mine }: { readonly competition: OpeningCompetition; readonly mine: OpeningCompany | null }) {
  const best = competition.mostFavorable;
  const first = competition.firstPlace;
  const shortfall = mine && mine.position === "BELOW_MINIMUM" ? Math.ceil(competition.minimumAmount - mine.bidAmount) : 0;
  const isAverage = mine !== null && compareWithAverage(mine.averageMultiple) === "SIMILAR";
  return (
    <div>
      <p className="text-xl font-bold leading-7 text-grayscale-800">
        {isAverage ? "우리 회사의 1순위 확률은 참여 업체 평균과 비슷했어요." : mine
          ? mine.averageMultiple > 1
            ? <>우리 회사는 평균보다 <strong className="font-bold text-primary-400">{formatMultiple(mine.averageMultiple)}</strong> 유리한 금액을 넣었어요.</>
            : <>우리 회사 금액은 평균보다 불리했어요. 1순위 확률이 평균의 <strong className="font-bold text-primary-400">{formatMultiple(mine.averageMultiple)}</strong>예요.</>
          : <>이번 개찰에서 가장 유리했던 금액은 <strong className="font-bold text-primary-400">{formatWon(best.bidAmount)}</strong>이에요.</>}
      </p>
      <p className="mt-2 text-base font-medium leading-[22px] text-grayscale-600">
        예비가격을 뽑는 {formatCount(COMBINATION_COUNT)}가지 방법 중 {formatCount((mine ?? best).combinationCount)}가지에서 1순위가 되는 금액이에요.{" "}
        {shortfall > 0 ? `이번 추첨에서는 하한선에 ${formatWon(shortfall)} 모자랐어요.` : !mine && first ? `실제 1순위 금액은 ${formatCount(first.combinationCount)}가지였어요.` : null}
      </p>
    </div>
  );
}

/** 실제 1순위와 가장 유리했던 금액을 견준다. 참여한 회사면 우리 금액을, 예측했던 공고면 AI 투찰가를 함께 둔다. 좁은 화면에서는 표 대신 카드로 쌓는다. */
function Comparison({ competition, mine, forecast }: { readonly competition: OpeningCompetition; readonly mine: OpeningCompany | null; readonly forecast: OpeningCompany | null }) {
  const rows = [
    mine ? { label: "우리 회사", company: mine, place: formatOpeningPosition(mine), mine: true } : null,
    forecast ? { label: "AI 투찰가", company: { ...forecast, companyName: "개찰 전 자료로 예측한 금액" }, place: formatExpectedPosition(forecast), mine: false } : null,
    competition.firstPlace ? { label: "실제 1순위", company: competition.firstPlace, place: formatOpeningPosition(competition.firstPlace), mine: false } : null,
    { label: "가장 유리한 금액", company: competition.mostFavorable, place: formatOpeningPosition(competition.mostFavorable), mine: false },
  ].filter((row) => row !== null);
  // AI 투찰가는 아무도 내지 않은 금액이라, 실제로 낸 금액 중 가장 유리했던 것보다 확률이 높을 수 있다.
  const highest = Math.max(competition.mostFavorable.firstPlaceProbability, forecast?.firstPlaceProbability ?? 0);
  return (
    <>
    <ul className="space-y-2 text-sm font-semibold leading-5 text-grayscale-700 md:hidden">
      {rows.map(({ label, company, place, mine: isMine }) => (
        <li className={`rounded-lg p-4 ${isMine ? "bg-primary-100" : "bg-grayscale-50"}`} key={label}>
          <p className="flex justify-between gap-3"><span className={isMine ? "text-primary-500" : "text-grayscale-600"}>{label}</span><span>{place}</span></p>
          <p className="mt-2 truncate font-medium"><CompanyName company={company} /></p>
          <p className="mt-1 text-base font-semibold leading-[22px] text-grayscale-800">{formatWon(company.bidAmount)}</p>
          <p className="mt-1 font-medium">사정률 {formatRate(company.bidRate)}</p>
          <div className="mt-2 flex justify-between gap-3"><CombinationBar count={company.combinationCount} highest={highest} probability={company.firstPlaceProbability} /><span>{formatMultiple(company.averageMultiple)}</span></div>
        </li>
      ))}
    </ul>
    <div className="hidden overflow-x-auto md:block">
      <table className="w-full min-w-[980px] table-fixed border-separate border-spacing-0 text-sm font-semibold leading-5 text-grayscale-700">
        <colgroup><col className="w-32" /><col /><col className="w-32" /><col className="w-48" /><col className="w-32" /><col className="w-56" /><col className="w-20" /></colgroup>
        <thead className="h-[46px] text-grayscale-600">
          <tr>{["구분", "업체명", "투찰금액", "사정률", "이번 결과", "1순위 조합", "평균 대비"].map((label, index) => <th className={`px-3 font-medium ${index > 1 && index !== 5 ? "text-right" : "text-left"}`} key={label} scope="col">{label}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map(({ label, company, place, mine: isMine }) => (
            <tr className={`h-14 [&>td:first-child]:rounded-l-lg [&>td:last-child]:rounded-r-lg ${isMine ? "[&>td]:bg-primary-100" : "odd:[&>td]:bg-grayscale-50"}`} key={label}>
              <td className={`px-3 ${isMine ? "text-primary-500" : "text-grayscale-600"}`}>{label}</td>
              <td className="truncate px-3" title={company.companyName ?? undefined}><CompanyName company={company} /></td>
              <td className="px-3 text-right">{formatWon(company.bidAmount)}</td>
              <td className="px-3 text-right">{formatRate(company.bidRate)}</td>
              <td className="px-3 text-right">{place}</td>
              <td className="px-3"><CombinationBar count={company.combinationCount} highest={highest} probability={company.firstPlaceProbability} /></td>
              <td className="px-3 text-right">{formatMultiple(company.averageMultiple)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </>
  );
}

function Facts({ competition }: { readonly competition: OpeningCompetition }) {
  const first = competition.firstPlace;
  const costDecides = competition.minimumAmountBasis === "PURE_CONSTRUCTION_COST";
  const facts = [
    { label: "예정가격", value: formatPlannedPrice(competition.plannedPrice), note: `사정률 ${formatRate(competition.plannedPriceRate)}` },
    { label: costDecides ? "탈락선 (순공사원가 98%)" : "낙찰하한가", value: formatWon(competition.minimumAmount), note: costDecides ? `낙찰하한가 ${formatWon(competition.lowerLimitAmount)}보다 높아요` : competition.constructionCostAmount === null ? `낙찰하한율 ${competition.lowerLimitRate}%` : `순공사원가 98%는 ${formatWon(competition.constructionCostAmount)}` },
    { label: "1순위가 될 수 있던 폭", value: first ? formatWon(first.bidAmount - Math.ceil(competition.minimumAmount)) : "해당 없음", note: first ? "탈락선부터 1순위 금액까지" : "탈락선과 예정가격 사이에 업체가 없었어요" },
    { label: "참여업체", value: `${formatCount(competition.companyCount)}곳`, note: `하한선 미달 ${formatCount(competition.belowMinimumCompanyCount)}곳 (${formatProbability(competition.belowMinimumCompanyCount / competition.companyCount)})` },
  ];
  return (
    <dl className="grid gap-x-4 gap-y-6 rounded-xl bg-grayscale-50 p-6 sm:grid-cols-2 lg:grid-cols-4">
      {facts.map((fact) => (
        <div key={fact.label}>
          <dt className="text-sm font-medium leading-5 text-grayscale-600">{fact.label}</dt>
          <dd className="mt-1 text-base font-semibold leading-[22px] text-grayscale-800">{fact.value}</dd>
          <dd className="mt-1 text-sm font-medium leading-5 text-grayscale-600">{fact.note}</dd>
        </div>
      ))}
    </dl>
  );
}

function Distribution({ asTable, competition, mine, openingKey }: {
  readonly asTable: boolean;
  readonly competition: OpeningCompetition;
  readonly mine: OpeningCompany | null;
  readonly openingKey: OpeningKey;
}) {
  const [selected, setSelected] = useState<number | null>(null);
  const zones: RateChartZone[] = competition.rateZones.map((zone) => ({
    fromRate: zone.fromRate,
    plannedPriceShare: zone.plannedPriceCombinationCount / COMBINATION_COUNT,
    companyShare: zone.companyCount / competition.companyCount,
    advantage: zone.companyCount ? formatMultiple((zone.firstPlaceCombinationCount / COMBINATION_COUNT) * (competition.companyCount / zone.companyCount)) : "-",
    notes: [`업체 ${formatCount(zone.companyCount)}곳`, `1순위 조합 ${formatCount(zone.firstPlaceCombinationCount)}가지`],
  }));
  const markers: RateMarker[] = [
    { label: "예정가격", rate: competition.plannedPriceRate, tone: "planned" as const },
    ...(competition.firstPlace ? [{ label: "1순위", rate: competition.firstPlace.bidRate, tone: "first" as const }] : []),
    ...(mine ? [{ label: "우리 회사", rate: mine.bidRate, tone: "mine" as const }] : []),
    { label: "가장 유리한 금액", rate: competition.mostFavorable.bidRate, tone: "recommended" as const },
  ];
  const outside = competition.companyCountBelowZones + competition.companyCountAboveZones;
  if (zones.length === 0) return <p className="rounded-xl bg-grayscale-50 p-6 text-sm font-medium leading-5 text-grayscale-600">사정률 분포를 그릴 자료가 없어요.</p>;
  return (
    <div>
      {asTable ? <RateDistributionTable companyLabel="업체가 넣은 비율" zones={zones} /> : <RateDistributionChart companyLabel="업체가 넣은 비율" markers={markers} onSelect={(rate) => setSelected(rate === selected ? null : rate)} selectedRate={selected} zones={zones} />}
      <p className="mt-3 text-sm font-medium leading-5 text-grayscale-600">
        {asTable ? "평균 대비는 구간에 넣은 업체 한 곳의 1순위 조합을 전체 평균과 비교한 배율이에요." : "막대는 두 비율만 비교해요. 구간을 누르면 실제로 유리했던 정도(평균 대비)와 그 구간의 업체를 볼 수 있어요."}
        {outside > 0 ? ` 예정가격이 나올 수 없는 구간에 넣은 업체 ${formatCount(outside)}곳은 뺐어요.` : null}
      </p>
      {selected !== null ? <OpeningLadder fromRate={selected} key={selected} mine={mine} onClose={() => setSelected(null)} openingKey={openingKey} /> : null}
    </div>
  );
}
