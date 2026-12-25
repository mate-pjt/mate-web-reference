import { formatCount, formatProbability } from "./format";

/** 1순위 조합 수와 확률을 적는다. 막대는 확률을 이 개찰에서 가장 높은 확률(highest)과 견준 길이다. */
export function CombinationBar({ count, highest, probability }: { readonly count: number; readonly highest: number; readonly probability: number }) {
  return (
    <span className="flex items-center gap-2">
      <span aria-hidden className="h-2 w-16 shrink-0 overflow-hidden rounded-full bg-grayscale-200">
        <span className="block h-full rounded-full bg-primary-400" style={{ width: `${highest ? (probability / highest) * 100 : 0}%` }} />
      </span>
      <span className="whitespace-nowrap">{formatCount(count)}가지 <span className="font-medium text-grayscale-600">({formatProbability(probability)})</span></span>
    </span>
  );
}
