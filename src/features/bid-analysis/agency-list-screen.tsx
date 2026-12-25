"use client";

import { useState, type FormEvent } from "react";
import Link from "@/components/ui/fixture-link";
import { BidDetailCard, BidDetailState } from "@/components/bids/bid-detail-layout";
import { ActionButton, fieldClass } from "@/components/ui/reference-controls";
import { loadAgencies } from "@/data/bid-analysis/agency-reader";
import type { AgencySummary } from "@/data/bid-analysis/agency-types";
import type { AnalysisFilter } from "@/data/bid-analysis/performance-reader";
import { AnalysisFilters, AnalysisShell, SignedInOnly } from "./analysis-shell";
import { AnalysisTable } from "./analysis-table";
import { formatCount, formatRate } from "./format";
import { useMemberSection } from "./use-member-section";

const KEYWORD_MAX_LENGTH = 50;

/** 분석할 발주기관을 고르는 화면이다. initialKeyword가 있으면 그 이름으로 찾은 결과부터 보여 준다. */
export function AgencyListScreen({ initialKeyword = "" }: { readonly initialKeyword?: string }) {
  const [filter, setFilter] = useState<AnalysisFilter>({ months: 6, bidType: "ALL" });
  const [text, setText] = useState(initialKeyword.slice(0, KEYWORD_MAX_LENGTH));
  const [keyword, setKeyword] = useState(text);
  const submit = (event: FormEvent) => { event.preventDefault(); setKeyword(text.trim()); };
  return (
    <AnalysisShell current="agencies" description="기관마다 예정가격이 어떻게 나왔고 업체들이 어디에 몰렸는지 볼 수 있어요." filter={<AnalysisFilters onChange={setFilter} value={filter} />} title="발주기관 분석">
      <SignedInOnly message="로그인하면 발주기관 분석을 볼 수 있어요." returnTo={`/analysis/agencies${initialKeyword ? `?keyword=${encodeURIComponent(initialKeyword)}` : ""}`}>
        <BidDetailCard title={keyword ? `'${keyword}' 검색 결과` : "개찰이 많은 기관"}>
          <form className="mb-6 flex gap-2" onSubmit={submit}>
            <input aria-label="기관명" className={`${fieldClass} max-w-[420px] text-base`} maxLength={KEYWORD_MAX_LENGTH} onChange={(event) => setText(event.target.value)} placeholder="기관명으로 찾기" value={text} />
            <ActionButton type="submit">찾기</ActionButton>
          </form>
          <AgencyTable filter={filter} keyword={keyword} />
        </BidDetailCard>
      </SignedInOnly>
    </AnalysisShell>
  );
}

function AgencyTable({ keyword, filter }: { readonly keyword: string; readonly filter: AnalysisFilter }) {
  const agencies = useMemberSection(`agencies:${keyword}:${filter.months}:${filter.bidType}`, (accessToken, signal) => loadAgencies(accessToken, keyword, filter, signal));
  if (!agencies.data) return <BidDetailState label={agencies.error ? "발주기관을 불러오지 못했어요." : "발주기관을 불러오고 있어요."} onRetry={agencies.error ? agencies.retry : undefined} />;
  if (agencies.data.length === 0) return <BidDetailState label="이 조건에 맞는 기관이 없어요. 이름이나 기간을 바꿔 보세요." />;
  return <AnalysisTable<AgencySummary> caption="발주기관" columns={[
    { label: "기관명", align: "left", cell: (agency) => <Link className="hover:text-primary-400" href={`/analysis/agencies/${agency.agencyId}`}>{agency.agencyName}</Link> },
    { label: "개찰", width: "w-32", cell: (agency) => `${formatCount(agency.openingCount)}건` },
    { label: "보통 참여 업체", width: "w-36", cell: (agency) => `${formatCount(agency.medianCompanyCount)}곳` },
    { label: "예정가격 평균", width: "w-52", cell: (agency) => formatRate(agency.averageRate, 3) },
  ]} keyOf={(agency) => agency.agencyId} minWidth="sm:min-w-[680px]" rows={agencies.data} />;
}
