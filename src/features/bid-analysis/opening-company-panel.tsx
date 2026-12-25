"use client";

import { useState } from "react";
import { BidDetailState } from "@/components/bids/bid-detail-layout";
import { useBidSection } from "@/components/bids/use-bid-section";
import { Pagination } from "@/components/ui/pagination";
import { TabMenu } from "@/components/ui/tab-menu";
import { loadOpeningCompanies, type OpeningCompanySort, type OpeningKey } from "@/data/bid-analysis/opening-reader";
import type { OpeningCompany } from "@/data/bid-analysis/opening-types";
import { CombinationBar } from "./combination-bar";
import { formatCount, formatMultiple, formatOpeningPosition, formatRate, formatWon, isSameCompany } from "./format";

/** 가격으로 겨룬 모든 업체를 개찰 순위나 1순위 확률이 높은 순서로 보여 준다. */
export function OpeningCompanyPanel({ openingKey, mostCombinationCount, mine }: {
  readonly openingKey: OpeningKey;
  readonly mostCombinationCount: number;
  readonly mine: OpeningCompany | null;
}) {
  const [sort, setSort] = useState<OpeningCompanySort>("RANK");
  const [page, setPage] = useState(0);
  const resource = useBidSection(`${openingKey.bidResultId}:${sort}:${page}`, (signal) => loadOpeningCompanies(openingKey, sort, page, signal));
  const data = resource.data;
  // 같은 금액이 여럿이면 확률을 나눠 가지므로, 확률이 가장 높은 업체보다 조합 수가 많은 업체가 있을 수 있다.
  const max = Math.max(mostCombinationCount, ...(data?.companies ?? []).map((company) => company.combinationCount));
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <TabMenu ariaLabel="업체 정렬" className="!w-[320px]" items={[{ value: "RANK", label: "개찰 순위순" }, { value: "PROBABILITY", label: "1순위 확률 높은 순" }]} onValueChange={(value) => { setSort(value as OpeningCompanySort); setPage(0); }} value={sort} />
        {data ? <p className="text-sm font-medium leading-5 text-grayscale-600">가격으로 겨룬 업체 {formatCount(data.totalElements)}곳</p> : null}
      </div>
      {!data ? <div className="mt-4"><BidDetailState label={resource.error ? "업체 목록을 불러오지 못했어요." : "업체 목록을 불러오고 있어요."} onRetry={resource.error ? resource.retry : undefined} /></div> : (
        <>
          <ul className="mt-4 space-y-2 text-sm font-semibold leading-5 text-grayscale-700 md:hidden">
            {data.companies.map((company, index) => (
              <li className={`rounded-lg p-4 ${isSameCompany(company, mine) ? "bg-primary-100" : "bg-grayscale-50"}`} key={`${company.companyName}-${index}`}>
                <p className="flex justify-between gap-3"><span className="truncate">{company.companyName ?? "업체명 미제공"}{isSameCompany(company, mine) ? <span className="ml-1 text-xs text-primary-500">우리 회사</span> : null} <span className="font-medium text-grayscale-600">{company.ceoName}</span></span><span className="shrink-0 text-grayscale-600">{formatOpeningPosition(company)}</span></p>
                <p className="mt-1 flex justify-between gap-3"><span>{formatWon(company.bidAmount)}{company.sameAmountCompanyCount > 1 ? <span className="font-medium text-grayscale-600"> 같은 금액 {company.sameAmountCompanyCount}곳</span> : null}</span><span className="font-medium">{company.bidRate.toFixed(4)}%</span></p>
                <div className="mt-2 flex justify-between gap-3"><CombinationBar count={company.combinationCount} max={max} probability={company.firstPlaceProbability} /><span>{formatMultiple(company.averageMultiple)}</span></div>
              </li>
            ))}
          </ul>
          <div className="mt-2 hidden overflow-x-auto md:block">
            <table className="w-full min-w-[992px] table-fixed border-separate border-spacing-0 text-sm font-semibold leading-5 text-grayscale-700">
              <colgroup><col className="w-28" /><col /><col className="w-24" /><col className="w-36" /><col className="w-52" /><col className="w-60" /><col className="w-24" /></colgroup>
              <thead className="h-[46px] text-grayscale-600">
                <tr>{["순위", "업체명", "대표자명", "투찰금액", "사정률", "1순위 조합", "평균 대비"].map((label, index) => <th className={`px-3 font-medium ${[3, 4, 6].includes(index) ? "text-right" : "text-left"}`} key={label} scope="col">{label}</th>)}</tr>
              </thead>
              <tbody>
                {data.companies.map((company, index) => {
                  const isMine = isSameCompany(company, mine);
                  return (
                    <tr className={`h-14 [&>td:first-child]:rounded-l-lg [&>td:last-child]:rounded-r-lg ${isMine ? "[&>td]:bg-primary-100" : "odd:[&>td]:bg-grayscale-50"}`} key={`${company.companyName}-${index}`}>
                      <td className="px-3 text-grayscale-600">{formatOpeningPosition(company)}</td>
                      <td className="truncate px-3" title={company.companyName ?? undefined}>{company.companyName ?? "업체명 미제공"}{isMine ? <span className="ml-2 text-xs text-primary-500">우리 회사</span> : null}</td>
                      <td className="truncate px-3 font-medium">{company.ceoName ?? "-"}</td>
                      <td className="px-3 text-right">{formatWon(company.bidAmount)}{company.sameAmountCompanyCount > 1 ? <span className="block text-xs font-medium text-grayscale-600">같은 금액 {company.sameAmountCompanyCount}곳</span> : null}</td>
                      <td className="px-3 text-right font-medium">{formatRate(company.bidRate)}</td>
                      <td className="px-3"><CombinationBar count={company.combinationCount} max={max} probability={company.firstPlaceProbability} /></td>
                      <td className="px-3 text-right">{formatMultiple(company.averageMultiple)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {data.totalPages > 1 ? <div className="mt-6 flex justify-center"><Pagination onPageChange={(next) => setPage(next - 1)} page={page + 1} totalPages={data.totalPages} /></div> : null}
        </>
      )}
    </div>
  );
}
