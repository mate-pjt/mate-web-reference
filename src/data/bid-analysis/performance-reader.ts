import { fetchMemberAnalysis } from "./member-client";
import type { AnalysisBidType, AnalysisMonths, BidPerformance, PerformanceOpening } from "./performance-types";

/** 성적을 볼 대상. null이면 로그인한 계정의 회사다. */
export type BidderTarget = number | null;
export type AnalysisFilter = { readonly months: AnalysisMonths; readonly bidType: AnalysisBidType };
export type PerformanceOpeningPage = { readonly page: number; readonly size: number; readonly totalElements: number; readonly totalPages: number; readonly openings: readonly PerformanceOpening[] };

const OPENING_PAGE_SIZE = 10;
const bidderPath = (target: BidderTarget) => (target === null ? "/my-company" : `/bidders/${target}`);
/** 전체 업무를 볼 때는 bidType을 보내지 않는다. */
const filterQuery = ({ months, bidType }: AnalysisFilter) => `months=${months}${bidType === "ALL" ? "" : `&bidType=${bidType}`}`;

export async function loadBidPerformance(accessToken: string, target: BidderTarget, filter: AnalysisFilter, signal: AbortSignal) {
  return (await fetchMemberAnalysis(accessToken, `${bidderPath(target)}/performance?${filterQuery(filter)}`, { signal })) as BidPerformance;
}

/** 최근 개찰부터 읽는다. page는 0부터 센다. */
export async function loadPerformanceOpenings(accessToken: string, target: BidderTarget, filter: AnalysisFilter, firstPlaceOnly: boolean, page: number, signal: AbortSignal) {
  return (await fetchMemberAnalysis(accessToken, `${bidderPath(target)}/openings?${filterQuery(filter)}&firstPlaceOnly=${firstPlaceOnly}&page=${page}&size=${OPENING_PAGE_SIZE}`, { signal })) as PerformanceOpeningPage;
}
