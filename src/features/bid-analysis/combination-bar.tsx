import { formatCount, formatProbability } from "./format";

/** 1순위 조합 수를 가장 많은 업체와 견준 막대와 확률로 보여 준다. */
export function CombinationBar({ count, max, probability }: { readonly count: number; readonly max: number; readonly probability: number }) {
  return (
    <span className="flex items-center gap-2">
      <span aria-hidden className="h-2 w-16 shrink-0 overflow-hidden rounded-full bg-grayscale-200">
        <span className="block h-full rounded-full bg-primary-400" style={{ width: `${max ? (count / max) * 100 : 0}%` }} />
      </span>
      <span className="whitespace-nowrap">{formatCount(count)}가지 <span className="font-medium text-grayscale-600">({formatProbability(probability)})</span></span>
    </span>
  );
}
