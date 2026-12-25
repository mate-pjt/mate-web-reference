"use client";

import { useState, type FormEvent } from "react";
import Link from "@/components/ui/fixture-link";
import { BidDetailCard, BidDetailState } from "@/components/bids/bid-detail-layout";
import { ActionButton, fieldClass } from "@/components/ui/reference-controls";
import { loadBidderRanking, searchBidders, type AnalysisFilter } from "@/data/bid-analysis/performance-reader";
import type { RankedBidder } from "@/data/bid-analysis/performance-types";
import { AnalysisFilters, AnalysisShell, SignedInOnly } from "./analysis-shell";
import { AnalysisTable } from "./analysis-table";
import { formatCount, formatMultiple } from "./format";
import { useMemberSection } from "./use-member-section";

const PODIUM = 3;
const SHORT_LIST = 20;

/** 유리한 금액을 꾸준히 넣는 업체 순위. 운이 큰 실제 1순위 횟수가 아니라 1순위 확률의 합으로 줄을 세운다. */
export function CompanyRankingScreen() {
  const [filter, setFilter] = useState<AnalysisFilter>({ months: 6, bidType: "CONSTRUCTION" });
  return (
    <AnalysisShell current="companies" description="유리한 금액을 꾸준히 넣는 업체를 찾고, 업체마다 투찰 성적을 볼 수 있어요." filter={<AnalysisFilters onChange={setFilter} value={filter} />} title="업체 랭킹">
      <SignedInOnly message="로그인하면 업체 랭킹과 업체별 투찰 성적을 볼 수 있어요." returnTo="/analysis/companies">
        <BidderSearch />
        <Ranking filter={filter} />
      </SignedInOnly>
    </AnalysisShell>
  );
}

function BidderSearch() {
  const [text, setText] = useState("");
  const [keyword, setKeyword] = useState("");
  const found = useMemberSection(`bidders:${keyword}`, (accessToken, signal) => searchBidders(accessToken, keyword, signal), keyword !== "");
  const submit = (event: FormEvent) => { event.preventDefault(); setKeyword(text.trim()); };
  return (
    <BidDetailCard title="업체 찾기">
      <form className="flex gap-2" onSubmit={submit}>
        <input aria-label="업체명 또는 사업자등록번호" className={`${fieldClass} max-w-[420px] text-base`} maxLength={50} onChange={(event) => setText(event.target.value)} placeholder="업체명 또는 사업자등록번호" value={text} />
        <ActionButton className="shrink-0" disabled={text.trim().length < 2} type="submit">찾기</ActionButton>
      </form>
      {keyword === "" ? null : !found.data ? <div className="mt-4"><BidDetailState label={found.error ? "업체를 찾지 못했어요." : "업체를 찾고 있어요."} onRetry={found.error ? found.retry : undefined} /></div>
        : found.data.length === 0 ? <div className="mt-4"><BidDetailState label="투찰한 기록이 있는 업체가 없어요. 이름이나 번호를 다시 확인해 주세요." /></div>
          : <ul className="mt-4 grid gap-2 sm:grid-cols-2">
            {found.data.map((bidder) => (
              <li key={bidder.bidderId}><Link className="flex min-h-14 flex-col justify-center gap-x-3 rounded-lg bg-grayscale-50 px-4 py-2 text-sm font-semibold leading-5 text-grayscale-700 hover:bg-primary-100 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between" href={`/analysis/companies/${bidder.bidderId}`}><span className="max-w-full truncate">{bidder.companyName}</span><span className="font-medium text-grayscale-600">{bidder.mainRegion ?? "지역 미확인"} · 최근 1년 투찰 {formatCount(bidder.bidCount)}번</span></Link></li>
            ))}
          </ul>}
    </BidDetailCard>
  );
}

function Ranking({ filter }: { readonly filter: AnalysisFilter }) {
  const [showsAll, setShowsAll] = useState(false);
  const ranking = useMemberSection(`ranking:${filter.months}:${filter.bidType}`, (accessToken, signal) => loadBidderRanking(accessToken, filter, signal));
  if (!ranking.data) return <BidDetailCard title="업체 랭킹"><BidDetailState label={ranking.error ? "업체 랭킹을 불러오지 못했어요." : "업체 랭킹을 불러오고 있어요."} onRetry={ranking.error ? ranking.retry : undefined} /></BidDetailCard>;
  const { bidders, minimumBidCount, from, to } = ranking.data;
  if (bidders.length === 0) return <BidDetailCard title="업체 랭킹"><BidDetailState label={`이 조건에서 ${formatCount(minimumBidCount)}번 이상 투찰한 업체가 아직 없어요.`} /></BidDetailCard>;
  const rest = bidders.slice(PODIUM);
  return (
    <BidDetailCard title={`업체 랭킹 TOP ${bidders.length}`}>
      <p className="-mt-3 mb-6 text-sm font-medium leading-5 text-grayscale-600">{from.replaceAll("-", ".")}~{to.replaceAll("-", ".")}에 {formatCount(minimumBidCount)}번 이상 투찰한 업체를 평균 대비 배율로 줄 세웠어요. 배율은 1배가 참여 업체 평균이에요.</p>
      <ol className="grid gap-4 md:grid-cols-3">{bidders.slice(0, PODIUM).map((bidder) => <PodiumCard bidder={bidder} key={bidder.bidderId} />)}</ol>
      {rest.length === 0 ? null : <div className="mt-6">
        <AnalysisTable<RankedBidder> caption="업체 랭킹" columns={[
          { label: "순위", width: "w-16", align: "center", cell: (bidder) => bidder.rank },
          { label: "업체명", align: "left", cell: (bidder) => <Link className="hover:text-primary-400" href={`/analysis/companies/${bidder.bidderId}`}>{bidder.companyName}</Link> },
          { label: "투찰", width: "w-24", cell: (bidder) => `${formatCount(bidder.bidCount)}번` },
          { label: "평균 대비", width: "w-24", cell: (bidder) => formatMultiple(bidder.averageMultiple) },
          { label: "1순위가 될 만한 횟수", width: "w-40", cell: (bidder) => `${bidder.expectedFirstPlaceCount.toFixed(1)}번` },
          { label: "참여 업체 평균", width: "w-32", cell: (bidder) => `${bidder.averageFirstPlaceCount.toFixed(1)}번` },
          { label: "실제 1순위", width: "w-24", cell: (bidder) => `${formatCount(bidder.firstPlaceCount)}번` },
          { label: "주력 지역", width: "w-28", cell: (bidder) => bidder.mainRegion ?? "-" },
        ]} keyOf={(bidder) => bidder.bidderId} minWidth="sm:min-w-[900px]" rows={showsAll ? rest : rest.slice(0, SHORT_LIST - PODIUM)} />
      </div>}
      {bidders.length > SHORT_LIST ? <div className="mt-4 text-center"><ActionButton onClick={() => setShowsAll(!showsAll)} tone="secondary">{showsAll ? "접기" : `${formatCount(bidders.length)}위까지 보기`}</ActionButton></div> : null}
    </BidDetailCard>
  );
}

function PodiumCard({ bidder }: { readonly bidder: RankedBidder }) {
  return (
    <li>
      <Link className={`block rounded-2xl p-6 transition-colors ${bidder.rank === 1 ? "bg-primary-100 hover:bg-primary-200" : "bg-grayscale-50 hover:bg-grayscale-100"}`} href={`/analysis/companies/${bidder.bidderId}`}>
        <span className={`inline-flex h-7 items-center rounded-lg px-2.5 text-sm font-bold leading-5 ${bidder.rank === 1 ? "bg-primary-400 text-white" : "bg-white text-grayscale-700"}`}>{bidder.rank}위</span>
        <strong className="mt-4 block truncate text-lg font-bold leading-[25px] text-grayscale-800">{bidder.companyName}</strong>
        <span className="mt-1 block text-sm font-medium leading-5 text-grayscale-600">{bidder.mainRegion ?? "지역 미확인"} · 투찰 {formatCount(bidder.bidCount)}번</span>
        <span className="mt-4 block text-2xl font-bold leading-[34px] text-grayscale-800">{formatMultiple(bidder.averageMultiple)}</span>
        <span className="mt-1 block text-sm font-medium leading-5 text-grayscale-600">1순위 {formatCount(bidder.firstPlaceCount)}번 · 확률로는 {bidder.expectedFirstPlaceCount.toFixed(1)}번</span>
      </Link>
    </li>
  );
}
