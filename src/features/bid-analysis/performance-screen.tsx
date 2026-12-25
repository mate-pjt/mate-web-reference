"use client";

import { useState } from "react";
import Link from "@/components/ui/fixture-link";
import { BidDetailState } from "@/components/bids/bid-detail-layout";
import { loadBidPerformance, type AnalysisFilter, type BidderTarget } from "@/data/bid-analysis/performance-reader";
import { AnalysisFilters, AnalysisShell, SignedInOnly } from "./analysis-shell";
import { PerformanceReport } from "./performance-report";
import { useMemberSection } from "./use-member-section";

/** 우리 회사(target이 null) 또는 고른 업체의 투찰 성적 화면이다. */
export function PerformanceScreen({ target }: { readonly target: BidderTarget }) {
  const [filter, setFilter] = useState<AnalysisFilter>({ months: 6, bidType: "ALL" });
  return (
    <AnalysisShell current={target === null ? "performance" : "companies"} description="넣은 금액이 얼마나 유리했는지, 결과가 운이었는지 알려드려요." filter={<AnalysisFilters onChange={setFilter} value={filter} />} title={target === null ? "우리 회사 투찰 성적" : "업체 투찰 성적"}>
      <SignedInOnly message={`로그인하면 ${target === null ? "우리 회사" : "이 업체"}의 투찰 성적을 볼 수 있어요.`} returnTo={target === null ? "/analysis" : `/analysis/companies/${target}`}>
        <Performance filter={filter} target={target} />
      </SignedInOnly>
    </AnalysisShell>
  );
}

function Performance({ target, filter }: { readonly target: BidderTarget; readonly filter: AnalysisFilter }) {
  const performance = useMemberSection(`performance:${target}:${filter.months}:${filter.bidType}`, (accessToken, signal) => loadBidPerformance(accessToken, target, filter, signal));
  if (!performance.data) return <section className="rounded-[20px] bg-white p-6"><BidDetailState label={performance.error ? "투찰 성적을 불러오지 못했어요." : "투찰 성적을 계산하고 있어요."} onRetry={performance.error ? performance.retry : undefined} /></section>;
  const { bidder, from, to } = performance.data;
  if (!bidder) {
    return (
      <section className="flex min-h-60 flex-col items-center justify-center gap-5 rounded-[20px] bg-white p-6 text-center text-base font-medium leading-[22px] text-grayscale-700">
        <p>회사를 등록하면 그동안의 투찰 성적을 바로 볼 수 있어요.</p>
        <Link className="inline-flex min-h-10 items-center rounded-lg bg-primary-400 px-5 py-2 text-sm font-medium text-white hover:bg-primary-500" href="/my/company">회사 등록하기</Link>
      </section>
    );
  }
  return (
    <>
      <p className="px-2 text-base font-medium leading-[22px] text-grayscale-600"><strong className="font-semibold text-grayscale-800">{bidder.companyName}</strong>{bidder.mainRegion ? ` · 주력 지역 ${bidder.mainRegion}` : null} · 개찰 {from.replaceAll("-", ".")}~{to.replaceAll("-", ".")}</p>
      <PerformanceReport filter={filter} performance={performance.data} target={target} />
    </>
  );
}
