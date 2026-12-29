"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useEffectEvent, useState, type FormEvent, type ReactNode } from "react";
import { BidDetailCard, BidDetailState } from "@/components/bids/bid-detail-layout";
import { bidTypeLabels, formatDateTime } from "@/components/bids/bid-detail-presentation";
import { useBidSection } from "@/components/bids/use-bid-section";
import Link from "@/components/ui/fixture-link";
import { SearchInput } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { Select } from "@/components/ui/select";
import { loadForecasts, type ForecastListQuery } from "@/data/bid-analysis/forecast-reader";
import type { ForecastListItem, ForecastListPage, ForecastSort, ForecastSummary } from "@/data/bid-analysis/forecast-types";
import { loadForecastScorecard } from "@/data/bid-analysis/scorecard-reader";
import { AnalysisShell, BidTypeChoice, SignedInOnly } from "./analysis-shell";
import { AnalysisTable } from "./analysis-table";
import { formatCount, formatMultiple, formatProbability, formatRate, formatRemaining, formatWon } from "./format";
import { SegmentedChoice } from "./number-field";
import { ScorecardVerdict } from "./scorecard-verdict";
import { useMemberSection } from "./use-member-section";

const KEYWORD_MAX_LENGTH = 100;
const sortOptions: readonly { readonly value: ForecastSort; readonly label: string }[] = [
  { value: "CLOSING_SOON", label: "마감 임박순" },
  { value: "AVERAGE_MULTIPLE", label: "평균 대비 높은순" },
  { value: "FIRST_PLACE_PROBABILITY", label: "1순위 확률 높은순" },
];

/** 마감 전 공고의 AI 투찰가를 모아 본다. 고른 조건은 주소에 담아, 공고를 보고 뒤로 와도 그대로 남는다. */
export function ForecastListScreen() {
  const pathname = usePathname();
  const query = readQuery(useSearchParams());
  // 화면이 새 주소로 다시 그려지기 전에 잇달아 바꿔도 앞서 고른 조건이 남도록 지금 주소에 더한다. 조건이 바뀌면 첫 쪽부터 다시 본다.
  const change = (next: Partial<ForecastListQuery>) => {
    const params = new URLSearchParams(window.location.search);
    window.history.pushState(null, "", withQuery(pathname, writeQuery(params, { ...readQuery(params), page: 0, ...next })));
  };
  return (
    <AnalysisShell current="forecasts" description="마감 전 공고마다 1순위 확률이 높으면서 하한선에 덜 미달하는 금액을 알려드려요." filter={<BidTypeChoice onChange={(bidType) => change({ bidType })} value={query.bidType} />} title="AI 예측">
      <TrackRecord />
      <SignedInOnly message="로그인하면 공고마다 1순위 확률이 높으면서 하한선에 덜 미달하는 금액을 볼 수 있어요." returnTo={withQuery("/forecasts", writeQuery(new URLSearchParams(), query))}>
        <ForecastList onChange={change} query={query} />
      </SignedInOnly>
    </AnalysisShell>
  );
}

/** 실제 개찰로 채점한 성적 한 줄. 아직 채점한 개찰이 없거나 읽지 못하면 자리를 비우고 목록만 보여 준다. */
function TrackRecord() {
  const { data, loading } = useBidSection("forecast-scorecard", loadForecastScorecard);
  if (!loading && !data?.summary) return null;
  return (
    <section aria-label="AI 투찰가의 성적" className="flex min-h-[62px] flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-[20px] bg-white px-6 py-5 shadow-[0_0_20px_rgba(0,0,0,0.02)]">
      {data?.summary ? <>
        <p className="text-base font-semibold leading-[22px] text-grayscale-800">AI 투찰가는 최근 <ScorecardVerdict summary={data.summary} /></p>
        <Link className="text-sm font-semibold leading-5 text-primary-500" href="/forecasts/scorecard">AI 성적표 보기</Link>
      </> : null}
    </section>
  );
}

function ForecastList({ query, onChange }: { readonly query: ForecastListQuery; readonly onChange: (next: Partial<ForecastListQuery>) => void }) {
  const list = useMemberSection(`forecasts:${JSON.stringify(query)}`, async (accessToken, signal) => ({ page: await loadForecasts(accessToken, query, signal), query }));
  // 조건을 바꾸는 동안 앞서 읽은 목록을 흐리게 남겨 화면이 출렁이지 않게 한다. 남긴 목록에는 그 목록을 읽은 조건의 말을 붙인다.
  const [shown, setShown] = useState(list.data);
  if (list.data && list.data !== shown) setShown(list.data);
  // 보는 동안 마감된 공고가 있으면 목록을 다시 읽는다. 이미 읽는 중이면 그 답을 기다리고, 읽지 못하면 앞서 읽은 목록을 두고 다음 분에 다시 읽는다.
  const now = useCurrentMinute();
  const refreshClosed = useEffectEvent(() => { if (!list.loading && list.data?.page.notices.some(({ closesAt }) => Date.parse(closesAt) <= now)) list.retry(); });
  useEffect(() => refreshClosed(), [now]);
  const hasFailed = list.error && !list.data;
  const { matchedOnly, keyword, sort } = query;
  return (
    <BidDetailCard title={<>마감 전 공고{shown && !hasFailed ? <span className="ml-1.5 text-primary-400">{formatCount(shown.page.totalElements)}건</span> : null}</>}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <SegmentedChoice<"all" | "matched"> label="공고 범위" onChange={(scope) => onChange({ matchedOnly: scope === "matched" })} options={[{ value: "all", label: "전체 공고" }, { value: "matched", label: "내 맞춤 공고" }]} size="tab" value={matchedOnly ? "matched" : "all"} />
        <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
          <KeywordSearch initialValue={keyword} key={keyword} onSearch={(next) => onChange({ keyword: next })} />
          <Select align="right" ariaLabel="순서" boxClassName="w-[148px] justify-between! px-3!" closeOnFocusOutside menuClassName="w-[160px]" onValueChange={(value) => onChange({ sort: value as ForecastSort })} options={sortOptions} size="xs" value={sort} />
        </div>
      </div>
      {matchedOnly ? <p className="mb-4 text-sm font-medium leading-5 text-grayscale-600">입찰공고에 저장한 맞춤 조건으로 골랐어요. <Link className="font-semibold text-primary-500" href="/bids">조건 바꾸기</Link></p> : null}
      {hasFailed ? <BidDetailState label="AI 투찰가를 불러오지 못했어요." onRetry={list.retry} />
        : !shown ? <BidDetailState label="AI 투찰가를 불러오고 있어요." />
          : <div aria-busy={list.loading} className={`transition-opacity ${list.loading ? "opacity-60" : ""}`}><Forecasts {...shown} now={now} onChange={onChange} /></div>}
    </BidDetailCard>
  );
}

/** 분이 바뀔 때마다 새 시각을 돌려준다. 화면을 열어 두어도 남은 시간이 멈추지 않는다. */
function useCurrentMinute(): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setTimeout(() => setNow(Date.now()), 60_000 - (now % 60_000));
    return () => clearTimeout(timer);
  }, [now]);
  return now;
}

function KeywordSearch({ initialValue, onSearch }: { readonly initialValue: string; readonly onSearch: (keyword: string) => void }) {
  const [text, setText] = useState(initialValue);
  const submit = (event: FormEvent) => { event.preventDefault(); if (text.trim() !== initialValue) onSearch(text.trim()); };
  return (
    <form className="max-sm:w-full" onSubmit={submit}>
      <SearchInput aria-label="공고 검색" className="h-9 max-sm:w-full" maxLength={KEYWORD_MAX_LENGTH} onClear={() => { if (initialValue) onSearch(""); }} onValueChange={setText} placeholder="공고명, 공고번호, 발주기관으로 찾기" value={text} />
    </form>
  );
}

function Forecasts({ page, query, now, onChange }: { readonly page: ForecastListPage; readonly query: ForecastListQuery; readonly now: number; readonly onChange: (next: Partial<ForecastListQuery>) => void }) {
  if (page.notices.length === 0) {
    // 보는 동안 공고가 마감되면 뒤쪽이 빌 수 있다.
    if (page.page > 0) return <div className="flex min-h-24 flex-wrap items-center justify-center gap-3 rounded-[12px] bg-grayscale-50 px-5 text-grayscale-600 type-body-7"><p>이 쪽에 있던 공고는 마감됐어요.</p><button className="font-semibold text-primary-500 underline underline-offset-2" onClick={() => onChange({ page: 0 })} type="button">처음부터 보기</button></div>;
    return <BidDetailState label={query.keyword ? `'${query.keyword}'에 맞는 공고가 없어요. 다른 이름으로 찾아보세요.` : query.matchedOnly ? "맞춤 조건에 맞는 공고가 없어요. 조건을 바꾸거나 전체 공고를 보세요." : "지금 AI 투찰가가 나온 공고가 없어요. 새 공고가 올라오면 바로 계산해요."} />;
  }
  return (
    <>
      <AnalysisTable<ForecastListItem> caption="AI 투찰가가 나온 공고" columns={[
        { label: "공고", align: "left", cell: (notice) => <Notice notice={notice} now={now} /> },
        { label: "마감", width: "w-32", wideOnly: true, cell: ({ closesAt }) => <>{formatClosing(closesAt)}<Second>{formatRemaining(closesAt, now)}</Second></> },
        { label: "AI 투찰가", width: "w-48", cell: forecastCell(({ recommended }) => <><strong className="font-bold text-primary-400">{formatWon(recommended.bidAmount)}</strong><Second>{formatRate(recommended.rate)}</Second></>, <>금액 없음<Second>공고 조건이 바뀌었어요</Second></>) },
        { label: "1순위 확률", width: "w-28", cell: forecastCell(({ recommended }) => <>{formatProbability(recommended.firstPlaceProbability)}<Second>평균의 {formatMultiple(recommended.averageMultiple)}</Second></>) },
        { label: "기초금액", width: "w-36", wideOnly: true, cell: forecastCell(({ baseAmount }) => formatWon(baseAmount)) },
        { label: "예상 참여", width: "w-28", wideOnly: true, cell: forecastCell((forecast) => <>{formatCount(forecast.expectedCompanyCount)}곳<Second>{formatCount(forecast.expectedCompanyCountLow)}~{formatCount(forecast.expectedCompanyCountHigh)}곳</Second></>) },
        { label: "하한선 미달", width: "w-24", wideOnly: true, cell: forecastCell(({ recommended }) => formatProbability(recommended.belowMinimumProbability)) },
      ]} keyOf={(notice) => notice.bidNoticeId} minWidth="sm:min-w-[1080px]" rows={page.notices} stacked />
      {page.totalPages > 1 ? <div className="mt-6 flex justify-center"><Pagination onPageChange={(next) => onChange({ page: next - 1 })} page={page.page + 1} totalPages={page.totalPages} /></div> : null}
      <p className="mt-6 text-sm font-medium leading-5 text-grayscale-600">확률은 비슷한 공고의 지난 개찰 결과로 계산한 값이에요. 예정가격은 추첨으로 정해져서 낙찰을 보장하지 않아요. 비슷한 개찰이 모자라거나 기초금액이 나오지 않은 공고는 여기에 없어요.</p>
    </>
  );
}

/** 예측에서 읽는 칸. 지금은 금액을 계산할 수 없는 공고면 missing을 적는다. */
const forecastCell = (cell: (forecast: ForecastSummary) => ReactNode, missing: ReactNode = "-") => ({ forecast }: ForecastListItem) => (forecast ? cell(forecast) : missing);

/** 휴대폰에서 감춘 마감과 기초금액은 공고명 아래에 적는다. */
function Notice({ notice, now }: { readonly notice: ForecastListItem; readonly now: number }) {
  const { bidNoticeId, noticeName, bidType, agencyName, closesAt, forecast } = notice;
  return (
    <>
      <Link className="line-clamp-2 whitespace-normal break-keep wrap-anywhere hover:text-primary-400" href={`/forecasts/${bidNoticeId}`} title={noticeName}>{noticeName}</Link>
      <span className="block truncate font-medium text-grayscale-600 max-sm:whitespace-normal">{[bidTypeLabels[bidType], agencyName].filter(Boolean).join(" · ")}</span>
      <span className="block font-medium text-grayscale-600 sm:hidden">{formatClosing(closesAt)} 마감 · {formatRemaining(closesAt, now)}{forecast ? <><br />기초금액 {formatWon(forecast.baseAmount)}</> : null}</span>
    </>
  );
}

const Second = ({ children }: { readonly children: ReactNode }) => <span className="block font-medium text-grayscale-600">{children}</span>;

/** 2026.12.28 10:00 → 12.28 10:00 */
const formatClosing = (closesAt: string) => formatDateTime(closesAt).slice(5);

const withQuery = (pathname: string, params: URLSearchParams) => [pathname, params.toString()].filter(Boolean).join("?");

const isOneOf = <T extends string>(values: readonly T[], value: string | null): value is T => values.some((known) => known === value);

/** 주소에 모르는 값이 있으면 처음 상태로 본다. 주소의 쪽 번호는 1부터 센다. */
function readQuery(params: URLSearchParams): ForecastListQuery {
  const bidType = params.get("bidType"), sort = params.get("sort"), page = Number(params.get("page"));
  return {
    bidType: isOneOf(["CONSTRUCTION", "SERVICE", "GOODS"], bidType) ? bidType : "ALL",
    keyword: (params.get("keyword") ?? "").trim().slice(0, KEYWORD_MAX_LENGTH),
    matchedOnly: params.get("matched") === "1",
    sort: isOneOf(sortOptions.map(({ value }) => value), sort) ? sort : "CLOSING_SOON",
    page: Number.isSafeInteger(page) && page > 1 ? page - 1 : 0,
  };
}

/** 처음 상태와 다른 조건만 주소에 남긴다. 목록과 상관없는 값은 그대로 둔다. */
function writeQuery(params: URLSearchParams, { bidType, keyword, matchedOnly, sort, page }: ForecastListQuery): URLSearchParams {
  const values = { bidType: bidType === "ALL" ? "" : bidType, keyword, matched: matchedOnly ? "1" : "", sort: sort === "CLOSING_SOON" ? "" : sort, page: page ? String(page + 1) : "" };
  for (const [name, value] of Object.entries(values)) { if (value) params.set(name, value); else params.delete(name); }
  return params;
}
