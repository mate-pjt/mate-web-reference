import type { ScorecardSummary } from "@/data/bid-analysis/scorecard-types";
import { compareWithAverage, formatCount, formatMultiple } from "./format";

/** 채점한 개찰을 참여 업체 평균과 견준 한 문장이다. */
export function ScorecardVerdict({ summary }: { readonly summary: ScorecardSummary }) {
  const multiple = <strong className="font-bold text-primary-400">{formatMultiple(summary.averageMultiple)}</strong>;
  const verdict = { BETTER: <>보다 {multiple} 유리했어요.</>, SIMILAR: "과 비슷했어요.", WORSE: <>의 {multiple}로 불리했어요.</> }[compareWithAverage(summary.averageMultiple)];
  return <>개찰 {formatCount(summary.openingCount)}건에서 참여 업체 평균{verdict}</>;
}
