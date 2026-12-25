import { fetchBidApiData } from "@/data/bids/api-client";
import { fetchMemberAnalysis } from "./member-client";
import type { BidAmountOutcome, MyCompanyOpening, OpeningCompany, OpeningLadderRow, OpeningPlannedPrice, OpeningSummary } from "./opening-types";

export type OpeningPage = { readonly page: number; readonly size: number; readonly totalElements: number; readonly totalPages: number; readonly hasNext: boolean };
export type OpeningCompanyPage = OpeningPage & { readonly companies: readonly OpeningCompany[] };
export type OpeningLadderPage = OpeningPage & { readonly rows: readonly OpeningLadderRow[] };
export type OpeningCompanySort = "RANK" | "PROBABILITY";

/** 개찰 회차 하나를 가리킨다. */
export type OpeningKey = { readonly bidNoticeId: number; readonly bidResultId: number };

const COMPANY_PAGE_SIZE = 10;
const LADDER_PAGE_SIZE = 30;

const openingPath = ({ bidNoticeId, bidResultId }: OpeningKey) => `/bid-notices/${bidNoticeId}/bid-results/${bidResultId}`;

/** 회차 전체의 요약. 계산할 수 없는 회차도 성공 응답이며 status에 이유가 담긴다. */
export async function loadOpeningSummary(key: OpeningKey, signal: AbortSignal) {
  return (await fetchBidApiData(`/api/v1${openingPath(key)}/analysis`, { signal })) as OpeningSummary;
}

/** 가격으로 겨룬 업체. page는 0부터 센다. */
export async function loadOpeningCompanies(key: OpeningKey, sort: OpeningCompanySort, page: number, signal: AbortSignal) {
  return (await fetchBidApiData(`/api/v1${openingPath(key)}/analysis/companies?sort=${sort}&page=${page}&size=${COMPANY_PAGE_SIZE}`, { signal })) as OpeningCompanyPage;
}

/** 사정률 0.1%p 구간 하나의 예정가격 후보와 업체를 낮은 금액부터 읽는다. */
export async function loadOpeningLadder(key: OpeningKey, fromRate: number, page: number, signal: AbortSignal) {
  return (await fetchBidApiData(`/api/v1${openingPath(key)}/analysis/ladder?fromRate=${fromRate.toFixed(1)}&page=${page}&size=${LADDER_PAGE_SIZE}`, { signal })) as OpeningLadderPage;
}

/** 한 업체가 이 금액을 넣었을 때의 결과다. 이미 참여한 업체라면 replacedAmount에 실제로 낸 금액을 넘겨, 자기 자신과 겨루지 않게 한다. */
export async function loadOpeningAmountOutcome(key: OpeningKey, amount: number, replacedAmount: number | null, signal: AbortSignal) {
  const replaced = replacedAmount === null ? "" : `&replacedAmount=${replacedAmount}`;
  return (await fetchBidApiData(`/api/v1${openingPath(key)}/analysis/amount-outcome?amount=${amount}${replaced}`, { signal })) as BidAmountOutcome;
}

/** 예비가격 번호 네 개가 뽑혔을 때의 예정가격, 탈락선, 1순위를 읽는다. */
export async function loadOpeningDrawOutcome(key: OpeningKey, numbers: readonly number[], signal: AbortSignal) {
  return (await fetchBidApiData(`/api/v1${openingPath(key)}/analysis/draw-outcome?numbers=${numbers.join(",")}`, { signal })) as OpeningPlannedPrice;
}

/** 개찰 전 자료로 만든 AI 투찰가를 이 개찰에 넣어 본 결과를 업체 한 곳처럼 읽는다. 만들어 둔 예측이 없으면 null이다. */
export async function loadOpeningForecast(key: OpeningKey, signal: AbortSignal): Promise<{ readonly forecast: OpeningCompany | null }> {
  const { forecast } = (await fetchBidApiData(`/api/v1${openingPath(key)}/analysis/forecast`, { signal })) as { readonly forecast: BidAmountOutcome | null };
  return { forecast: forecast && { ...forecast, openingRank: forecast.expectedRank, bidderId: null, companyName: null, ceoName: null, resultRemark: null } };
}

/** 로그인한 계정의 회사가 이 개찰에서 어땠는지 읽는다. */
export async function loadMyCompanyOpening(accessToken: string, key: OpeningKey, signal: AbortSignal) {
  return (await fetchMemberAnalysis(accessToken, `${openingPath(key)}/my-company`, { signal })) as MyCompanyOpening;
}
