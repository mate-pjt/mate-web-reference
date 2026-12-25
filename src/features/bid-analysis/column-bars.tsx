export type ColumnBar = { readonly key: string | number; readonly label: string; readonly value: number; readonly text: string; readonly note?: string };

/** 순서가 있는 값을 세로 막대로 세우고, 견줄 기준 하나를 점선으로 긋는다. */
export function ColumnBars({ bars, reference, caption }: { readonly bars: readonly ColumnBar[]; readonly reference: number; readonly caption: string }) {
  const highest = Math.max(...bars.map((bar) => bar.value), reference) * 1.18 || 1;
  return (
    <figure>
      <div className="relative flex h-[220px] items-end gap-1 border-b border-grayscale-400 sm:gap-2">
        {bars.map((bar) => (
          <div className="flex h-full min-w-0 flex-1 flex-col items-center justify-end" key={bar.key}>
            <span className="relative z-10 mb-1 bg-white text-xs font-semibold leading-[17px] text-grayscale-800 sm:text-sm sm:leading-5">{bar.text}</span>
            <span aria-hidden className="w-full max-w-6 rounded-t bg-primary-400" style={{ height: `${(bar.value / highest) * 100}%` }} />
          </div>
        ))}
        <div aria-hidden className="absolute inset-x-0 border-t-2 border-dashed border-grayscale-500" style={{ bottom: `${(reference / highest) * 100}%` }} />
      </div>
      <div className="mt-2 flex gap-1 text-xs font-medium leading-[17px] text-grayscale-600 sm:gap-2">{bars.map((bar) => <span className="min-w-0 flex-1 text-center" key={bar.key}>{bar.label}{bar.note ? <><br />{bar.note}</> : null}</span>)}</div>
      <figcaption className="mt-3 text-sm font-medium leading-5 text-grayscale-600">{caption}</figcaption>
    </figure>
  );
}
