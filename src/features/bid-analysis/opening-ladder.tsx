"use client";

import { useState } from "react";
import { BidDetailState } from "@/components/bids/bid-detail-layout";
import { useBidSection } from "@/components/bids/use-bid-section";
import { CloseIcon } from "@/components/icons";
import { Pagination } from "@/components/ui/pagination";
import { loadOpeningLadder, type OpeningKey } from "@/data/bid-analysis/opening-reader";
import type { OpeningCompany, OpeningPlannedPrice } from "@/data/bid-analysis/opening-types";
import { CompanyName } from "./company-name";
import { formatCount, formatOpeningPosition, formatPlannedPrice, formatProbability, formatWon, isSameCompany } from "./format";

/** 구간 하나를 낮은 금액부터 펼친다. 예정가격 후보마다 그 가격이 뽑혔을 때의 1순위 업체를 함께 적는다. */
export function OpeningLadder({ openingKey, fromRate, mine, onClose }: {
  readonly openingKey: OpeningKey;
  readonly fromRate: number;
  readonly mine: OpeningCompany | null;
  readonly onClose: () => void;
}) {
  const [page, setPage] = useState(0);
  const resource = useBidSection(`${openingKey.bidResultId}:${fromRate}:${page}`, (signal) => loadOpeningLadder(openingKey, fromRate, page, signal));
  return (
    <section aria-label="구간 자세히 보기" className="mt-6 rounded-xl bg-grayscale-50 p-4 sm:p-6">
      <header className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-base font-bold leading-[22px] text-grayscale-800">사정률 {fromRate.toFixed(1)}~{(fromRate + 0.1).toFixed(1)}% 구간</h3>
          <p className="mt-1 text-sm font-medium leading-5 text-grayscale-600">파란 줄은 뽑힐 수 있던 예정가격이에요. 그 가격이 뽑혔다면 줄에 적힌 업체가 1순위였어요.</p>
        </div>
        <button aria-label="구간 닫기" className="text-grayscale-600" onClick={onClose} type="button"><CloseIcon aria-hidden className="size-6" /></button>
      </header>
      {!resource.data ? <div className="mt-4"><BidDetailState label={resource.error ? "구간 자료를 불러오지 못했어요." : "구간을 펼치고 있어요."} onRetry={resource.error ? resource.retry : undefined} /></div> : resource.data.rows.length === 0 ? <div className="mt-4"><BidDetailState label="이 구간에는 예정가격 후보도, 투찰한 업체도 없어요." /></div> : (
        <>
          <ul className="mt-4 space-y-1 text-sm font-semibold leading-5 text-grayscale-700 md:hidden">
            {resource.data.rows.map((row, index) => row.plannedPrice
              ? <PlannedPriceItem key={`p${row.plannedPrice.price}`} price={row.plannedPrice} />
              : row.company ? <CompanyItem company={row.company} isMine={isSameCompany(row.company, mine)} key={`c${row.company.companyName}${index}`} /> : null)}
          </ul>
          <div className="mt-4 hidden overflow-x-auto md:block">
            <table className="w-full min-w-[820px] table-fixed border-separate border-spacing-x-0 border-spacing-y-1 text-sm font-semibold leading-5 text-grayscale-700">
              <colgroup><col className="w-32" /><col /><col className="w-36" /><col className="w-28" /><col className="w-40" /></colgroup>
              <thead className="h-9 text-grayscale-600">
                <tr>{["사정률", "업체", "금액", "이번 결과", "1순위 조합"].map((label, index) => <th className={`px-4 font-medium ${index > 1 ? "text-right" : "text-left"}`} key={label} scope="col">{label}</th>)}</tr>
              </thead>
              <tbody className="[&_td:first-child]:rounded-l-lg [&_td:last-child]:rounded-r-lg [&_td]:px-4">
                {resource.data.rows.map((row, index) => row.plannedPrice
                  ? <PlannedPriceRow key={`p${row.plannedPrice.price}`} price={row.plannedPrice} />
                  : row.company ? <CompanyRow company={row.company} isMine={isSameCompany(row.company, mine)} key={`c${row.company.companyName}${index}`} /> : null)}
              </tbody>
            </table>
          </div>
          {resource.data.totalPages > 1 ? <div className="mt-4 flex justify-center"><Pagination onPageChange={(next) => setPage(next - 1)} page={page + 1} totalPages={resource.data.totalPages} /></div> : null}
        </>
      )}
    </section>
  );
}

function PlannedPriceRow({ price }: { readonly price: OpeningPlannedPrice }) {
  return (
    <tr className={`h-10 font-medium ${price.isActual ? "text-white [&>td]:bg-primary-400" : "text-primary-700 [&>td]:bg-primary-200"}`}>
      <td className="font-semibold">{price.rate.toFixed(4)}%</td>
      <td className="truncate">{price.isActual ? "실제로 뽑힌 예정가격" : "예정가격"} · {firstPlaceLabel(price)}</td>
      <td className="text-right">{formatPlannedPrice(price.price)}</td>
      <td />
      <td className="text-right">{formatCount(price.combinationCount)}가지</td>
    </tr>
  );
}

/** 휴대폰에서는 줄 하나를 두 줄로 나눠 적는다. */
function PlannedPriceItem({ price }: { readonly price: OpeningPlannedPrice }) {
  return (
    <li className={`rounded-lg px-3 py-2 font-medium ${price.isActual ? "bg-primary-400 text-white" : "bg-primary-200 text-primary-700"}`}>
      <p className="flex justify-between gap-3"><span className="font-semibold">{price.rate.toFixed(4)}%</span>{formatPlannedPrice(price.price)}</p>
      <p className="flex justify-between gap-3"><span className="truncate">{price.isActual ? "실제로 뽑힌 예정가격 · " : ""}{firstPlaceLabel(price)}</span><span className="shrink-0">{formatCount(price.combinationCount)}가지</span></p>
    </li>
  );
}

/** 같은 금액을 여러 곳이 냈으면 추첨으로 정하므로 업체 이름 대신 수를 적는다. */
function firstPlaceLabel({ firstPlaceAmount, firstPlaceCompanyCount, firstPlaceCompanyName }: OpeningPlannedPrice): string {
  if (firstPlaceAmount === null) return "1순위 없음";
  return firstPlaceCompanyCount > 1 ? `1순위 동점 ${formatCount(firstPlaceCompanyCount)}곳 추첨` : `1순위 ${firstPlaceCompanyName ?? "업체명 미제공"}`;
}

function CompanyItem({ company, isMine }: { readonly company: OpeningCompany; readonly isMine: boolean }) {
  return (
    <li className="rounded-lg bg-white px-3 py-2">
      <p className="flex justify-between gap-3"><span>{company.bidRate.toFixed(4)}%</span>{formatWon(company.bidAmount)}</p>
      <p className="flex justify-between gap-3"><span className="truncate"><CompanyName company={company} />{isMine ? <MineTag /> : null}</span><span className="shrink-0"><span className="font-medium text-grayscale-600">{formatOpeningPosition(company)}</span> {formatCount(company.combinationCount)}가지</span></p>
    </li>
  );
}

function MineTag() {
  return <span className="ml-2 rounded bg-primary-100 px-1.5 py-0.5 text-xs font-semibold leading-[17px] text-primary-500">우리 회사</span>;
}

function CompanyRow({ company, isMine }: { readonly company: OpeningCompany; readonly isMine: boolean }) {
  return (
    <tr className="h-11 [&>td]:bg-white">
      <td>{company.bidRate.toFixed(4)}%</td>
      <td className="truncate" title={company.companyName ?? undefined}><CompanyName company={company} />{isMine ? <MineTag /> : null}</td>
      <td className="text-right">{formatWon(company.bidAmount)}</td>
      <td className="text-right font-medium text-grayscale-600">{formatOpeningPosition(company)}</td>
      <td className="text-right">{formatCount(company.combinationCount)}가지 <span className="font-medium text-grayscale-600">({formatProbability(company.firstPlaceProbability)})</span></td>
    </tr>
  );
}
