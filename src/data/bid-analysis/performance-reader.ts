import { fetchMemberAnalysis } from "./member-client";
import type { AnalysisBidType, AnalysisMonths, BidderRanking, BidderSummary, BidPerformance, PerformanceOpening } from "./performance-types";

/** 성적을 볼 대상. null이면 로그인한 계정의 회사다. */
export type BidderTarget = number | null;
export type AnalysisFilter = { readonly months: AnalysisMonths; readonly bidType: AnalysisBidType };
export type PerformanceOpeningPage = { readonly page: number; readonly size: number; readonly totalElements: number; readonly totalPages: number; readonly openings: readonly PerformanceOpening[] };

const OPENING_PAGE_SIZE = 10;
const bidderPath = (target: BidderTarget) => (target === null ? "/my-company" : `/bidders/${target}`);
/** 전체 업무를 볼 때는 bidType을 보내지 않는다. */
export const filterQuery = ({ months, bidType }: AnalysisFilter) => `months=${months}${bidType === "ALL" ? "" : `&bidType=${bidType}`}`;

export async function loadBidPerformance(accessToken: string, target: BidderTarget, filter: AnalysisFilter, signal: AbortSignal) {
  return (await fetchMemberAnalysis(accessToken, `${bidderPath(target)}/performance?${filterQuery(filter)}`, { signal })) as BidPerformance;
}

/** 최근 개찰부터 읽는다. page는 0부터 센다. */
export async function loadPerformanceOpenings(accessToken: string, target: BidderTarget, filter: AnalysisFilter, firstPlaceOnly: boolean, page: number, signal: AbortSignal) {
  return (await fetchMemberAnalysis(accessToken, `${bidderPath(target)}/openings?${filterQuery(filter)}&firstPlaceOnly=${firstPlaceOnly}&page=${page}&size=${OPENING_PAGE_SIZE}`, { signal })) as PerformanceOpeningPage;
}

export async function loadBidderRanking(accessToken: string, filter: AnalysisFilter, signal: AbortSignal) {
  return (await fetchMemberAnalysis(accessToken, `/bidder-rankings?${filterQuery(filter)}`, { signal })) as BidderRanking;
}

/** 업체명이나 사업자등록번호로 찾는다. */
export async function searchBidders(accessToken: string, keyword: string, signal: AbortSignal) {
  return (await fetchMemberAnalysis(accessToken, "/bidder-searches", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ keyword }), signal })) as readonly BidderSummary[];
}
