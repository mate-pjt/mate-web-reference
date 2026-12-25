import { fetchMemberAnalysis } from "./member-client";
import type { OpeningCompany } from "./opening-types";

/** 이번 추첨에서 금액이 놓인 자리 */
export type OpeningPosition = Pick<OpeningCompany, "position" | "openingRank" | "belowMinimumOrder" | "sameAmountCompanyCount">;

/** 공고 목록과 알림 카드에 덧붙이는 분석이다. 예측이 없거나 개찰 전이면 null이다. */
export type BidNoticeAnalysis = {
  readonly bidNoticeId: number;
  readonly forecast: { readonly bidAmount: number; readonly result: OpeningPosition | null } | null;
  readonly myCompanyResult: OpeningPosition | null;
};

/** 서버가 한 번에 받는 공고 수 */
const MAX_IDS = 100;

/** 공고들의 분석을 읽는다. 알림 화면은 더 보기로 100건 넘게 펼칠 수 있어 나눠서 묻고, 일부만 읽었으면 그 값과 나머지의 오류를 함께 준다. */
export async function loadBidNoticeAnalyses(accessToken: string, bidNoticeIds: readonly number[], signal: AbortSignal) {
  const requests = Array.from({ length: Math.ceil(bidNoticeIds.length / MAX_IDS) }, (_, index) => {
    const ids = bidNoticeIds.slice(index * MAX_IDS, (index + 1) * MAX_IDS);
    return fetchMemberAnalysis(accessToken, `/bid-notices?ids=${ids.join(",")}`, { signal }) as Promise<readonly BidNoticeAnalysis[]>;
  });
  const results = await Promise.allSettled(requests);
  const analyses = results.flatMap((result) => (result.status === "fulfilled" ? result.value : []));
  return { analyses: new Map(analyses.map((analysis) => [analysis.bidNoticeId, analysis])), failure: results.find((result) => result.status === "rejected") };
}
