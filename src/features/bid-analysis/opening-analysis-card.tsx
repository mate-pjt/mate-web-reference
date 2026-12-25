"use client";

import { useState } from "react";
import { COMBINATION_COUNT, type OpeningCompetition } from "@/data/bid-analysis/opening-types";
import { formatCount, formatMultiple, formatOpeningResult, formatPlannedPrice, formatProbability, formatRate, formatWon } from "./format";
import { CombinationBar } from "./combination-bar";
import { RateDistributionChart, RateDistributionTable, type RateChartZone, type RateMarker } from "./rate-distribution-chart";

/** 끝난 개찰을 1,365가지 추첨으로 다시 계산해, 어떤 금액이 유리했는지와 이번 결과가 운이었는지를 보여 준다. */
export function OpeningAnalysis({ competition }: { readonly competition: OpeningCompetition }) {
  return (
    <div className="flex flex-col gap-6 break-keep">
      <Verdict competition={competition} />
      <Comparison competition={competition} />
      <Facts competition={competition} />
      <Distribution competition={competition} />
      <p className="text-sm font-medium leading-5 text-grayscale-600">
        예비가격은 무작위로 뽑혀요. 이 숫자는 이번 개찰에서 얼마나 유리했는지를 알려 줄 뿐, 다음 개찰의 예정가격을 알려 주지는 않아요.
      </p>
    </div>
  );
}

function Verdict({ competition }: { readonly competition: OpeningCompetition }) {
  const best = competition.mostFavorable;
  const first = competition.firstPlace;
  return (
    <div>
      <p className="text-xl font-bold leading-7 text-grayscale-800">이번 개찰에서 가장 유리했던 금액은 <strong className="font-bold text-primary-400">{formatWon(best.bidAmount)}</strong>이에요.</p>
      <p className="mt-2 text-base font-medium leading-[22px] text-grayscale-600">
        예비가격을 뽑는 {formatCount(COMBINATION_COUNT)}가지 방법 중 {formatCount(best.combinationCount)}가지에서 1순위가 되는 금액이에요.
        {first ? ` 실제 1순위 금액은 ${formatCount(first.combinationCount)}가지였어요.` : null}
      </p>
    </div>
  );
}

/** 실제 1순위와 가장 유리했던 금액을 견준다. 좁은 화면에서는 표 대신 카드로 쌓는다. */
function Comparison({ competition }: { readonly competition: OpeningCompetition }) {
  const rows = [
    competition.firstPlace ? { label: "실제 1순위", company: competition.firstPlace } : null,
    { label: "가장 유리한 금액", company: competition.mostFavorable },
  ].filter((row) => row !== null);
  // 같은 금액이 여럿이면 확률을 나눠 가지므로, 확률이 가장 높은 금액의 조합 수가 가장 많다고 볼 수 없다.
  const max = Math.max(...rows.map(({ company }) => company.combinationCount));
  return (
    <>
      <ul className="space-y-2 text-sm font-semibold leading-5 text-grayscale-700 md:hidden">
        {rows.map(({ label, company }) => (
          <li className="rounded-lg bg-grayscale-50 p-4" key={label}>
            <p className="flex justify-between gap-3"><span className="text-grayscale-600">{label}</span><span>{formatOpeningResult(company)}</span></p>
            <p className="mt-2 truncate font-medium">{company.companyName ?? "업체명 미제공"}</p>
            <p className="mt-1 text-base font-semibold leading-[22px] text-grayscale-800">{formatWon(company.bidAmount)}</p>
            <p className="mt-1 font-medium">사정률 {formatRate(company.bidRate)}</p>
            <div className="mt-2 flex justify-between gap-3"><CombinationBar count={company.combinationCount} max={max} probability={company.firstPlaceProbability} /><span>{formatMultiple(company.averageMultiple)}</span></div>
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
            {rows.map(({ label, company }) => (
              <tr className="h-14 odd:[&>td]:bg-grayscale-50 [&>td:first-child]:rounded-l-lg [&>td:last-child]:rounded-r-lg" key={label}>
                <td className="px-3 text-grayscale-600">{label}</td>
                <td className="truncate px-3" title={company.companyName ?? undefined}>{company.companyName ?? "업체명 미제공"}</td>
                <td className="px-3 text-right">{formatWon(company.bidAmount)}</td>
                <td className="px-3 text-right">{formatRate(company.bidRate)}</td>
                <td className="px-3 text-right">{formatOpeningResult(company)}</td>
                <td className="px-3"><CombinationBar count={company.combinationCount} max={max} probability={company.firstPlaceProbability} /></td>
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

function Distribution({ competition }: { readonly competition: OpeningCompetition }) {
  const [asTable, setAsTable] = useState(false);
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
    { label: "가장 유리한 금액", rate: competition.mostFavorable.bidRate, tone: "recommended" as const },
  ];
  const outside = competition.companyCountBelowZones + competition.companyCountAboveZones;
  if (zones.length === 0) return <p className="rounded-xl bg-grayscale-50 p-6 text-sm font-medium leading-5 text-grayscale-600">사정률 분포를 그릴 자료가 없어요.</p>;
  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h3 className="text-base font-bold leading-[22px] text-grayscale-800">사정률 분포</h3>
        <button className="text-sm font-semibold leading-5 text-primary-500" onClick={() => setAsTable(!asTable)} type="button">{asTable ? "그래프로 보기" : "표로 보기"}</button>
      </div>
      {asTable ? <RateDistributionTable companyLabel="업체가 넣은 비율" zones={zones} /> : <RateDistributionChart companyLabel="업체가 넣은 비율" markers={markers} zones={zones} />}
      <p className="mt-3 text-sm font-medium leading-5 text-grayscale-600">
        {asTable ? "평균 대비는 구간에 넣은 업체 한 곳의 1순위 조합을 전체 평균과 비교한 배율이에요." : "막대는 두 비율만 비교해요. 실제로 유리했던 정도는 구간을 누르거나 표로 보면 나오는 평균 대비 배율로 확인해요."}
        {outside > 0 ? ` 예정가격이 나올 수 없는 구간에 넣은 업체 ${formatCount(outside)}곳은 뺐어요.` : null}
      </p>
    </div>
  );
}
