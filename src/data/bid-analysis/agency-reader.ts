import type { AgencyAnalysis, AgencySummary } from "./agency-types";
import { fetchMemberAnalysis } from "./member-client";
import { filterQuery, type AnalysisFilter } from "./performance-reader";

/** 개찰이 많은 기관부터 읽는다. keyword가 비면 전체에서 고른다. */
export async function loadAgencies(accessToken: string, keyword: string, filter: AnalysisFilter, signal: AbortSignal) {
  return (await fetchMemberAnalysis(accessToken, `/agencies?${filterQuery(filter)}&keyword=${encodeURIComponent(keyword)}`, { signal })) as readonly AgencySummary[];
}

export async function loadAgencyAnalysis(accessToken: string, agencyId: number, filter: AnalysisFilter, signal: AbortSignal) {
  return (await fetchMemberAnalysis(accessToken, `/agencies/${agencyId}?${filterQuery(filter)}`, { signal })) as AgencyAnalysis;
}
