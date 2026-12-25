export type ComparisonBar = { readonly label: string; readonly value: number; readonly text: string; readonly emphasized?: boolean };

/** 몇 개 안 되는 값을 같은 눈금의 가로 막대로 견준다. 값은 막대 끝에 바로 적으므로, 좁은 화면에서도 막대가 줄지 않게 그 자리를 먼저 뺀다. */
export function ComparisonBars({ label, bars }: { readonly label: string; readonly bars: readonly ComparisonBar[] }) {
  const longest = Math.max(...bars.map((bar) => bar.value), 0.0001);
  return (
    <dl aria-label={label} className="space-y-4">
      {bars.map((bar) => (
        <div className="grid grid-cols-[104px_1fr] items-center gap-3" key={bar.label}>
          <dt className="text-sm font-medium leading-5 text-grayscale-600">{bar.label}</dt>
          <dd className="flex items-center gap-3 border-l border-grayscale-400">
            <span aria-hidden className={`h-6 min-w-0.5 shrink-0 rounded-r ${bar.emphasized ? "bg-primary-400" : "bg-grayscale-300"}`} style={{ width: `calc((100% - 88px) * ${bar.value / longest})` }} />
            <span className="whitespace-nowrap text-base font-semibold leading-[22px] text-grayscale-800">{bar.text}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}
