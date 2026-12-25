"use client";

import { useState, type ReactNode } from "react";

/** 금액과 비율을 적는 칸. 쓰는 동안에는 적은 그대로 두고, 칸을 벗어나거나 바깥에서 값이 바뀌면 정한 자릿수로 맞춰 보여 준다. */
export function NumberField({ label, unit, value, onChange, decimals = 0, signed = false, aside, placeholder }: {
  readonly label: string;
  readonly unit: string;
  readonly value: number | null;
  readonly onChange: (value: number | null) => void;
  /** 소수점 아래로 받을 자릿수 */
  readonly decimals?: number;
  readonly signed?: boolean;
  /** 이름표 오른쪽에 놓을 것 */
  readonly aside?: ReactNode;
  readonly placeholder?: string;
}) {
  const [draft, setDraft] = useState<{ readonly text: string; readonly value: number | null } | null>(null);
  const format = (next: number) => next.toLocaleString("ko-KR", { maximumFractionDigits: decimals });
  const change = (text: string) => {
    const negative = signed && text.trim().startsWith("-") ? "-" : "";
    const [whole, ...fraction] = text.replace(/[^\d.]/g, "").split(".");
    const point = decimals > 0 && fraction.length > 0 ? `.${fraction.join("").slice(0, decimals)}` : "";
    const digits = whole.slice(0, 15);
    const next = digits || point.length > 1 ? Number(`${negative}${digits || 0}${point}`) : null;
    setDraft({ text: negative + (digits ? Number(digits).toLocaleString("ko-KR") : "") + point, value: next });
    onChange(next);
  };
  const shown = draft?.value === value ? draft.text : value === null ? "" : format(value);
  return (
    <div className="min-w-0">
      <div className="mb-2 flex h-6 items-center justify-between gap-2">
        <span className="text-sm font-medium leading-5 text-grayscale-600">{label}</span>
        {aside}
      </div>
      <label className="flex h-12 items-center gap-1 rounded-lg border border-grayscale-200 bg-white px-3 focus-within:border-primary-400">
        <input aria-label={label} className="min-w-0 flex-1 bg-transparent text-right text-base font-semibold leading-[22px] text-grayscale-800 outline-none placeholder:font-medium placeholder:text-grayscale-500" inputMode={signed ? "text" : "decimal"} onBlur={() => setDraft(null)} onChange={(event) => change(event.target.value)} placeholder={placeholder} value={shown} />
        <span aria-hidden className="text-sm font-medium leading-5 text-grayscale-600">{unit}</span>
      </label>
    </div>
  );
}

const choiceSizes = {
  field: { box: "h-12", option: "px-3 text-sm font-semibold leading-5" },
  tab: { box: "h-9", option: "px-3 text-sm font-semibold leading-5" },
  inline: { box: "h-6", option: "px-1.5 text-xs font-medium leading-[17px]" },
} as const;

/** 두세 가지 중 하나를 고르는 작은 단추 묶음. 아무것도 고르지 않은 상태도 있다. */
export function SegmentedChoice<T extends string | number>({ label, options, value, onChange, size = "field" }: {
  readonly label: string;
  readonly options: readonly { readonly value: T; readonly label: string }[];
  readonly value: T | null;
  readonly onChange: (value: T) => void;
  readonly size?: keyof typeof choiceSizes;
}) {
  return (
    <div aria-label={label} className={`flex rounded-lg bg-grayscale-100 p-0.5 ${choiceSizes[size].box}`} role="group">
      {options.map((option) => (
        <button aria-pressed={value === option.value} className={`flex-1 whitespace-nowrap rounded-md transition-colors ${choiceSizes[size].option} ${value === option.value ? "bg-white text-grayscale-800 shadow-[0_1px_3px_rgba(0,0,0,0.08)]" : "text-grayscale-600"}`} key={option.value} onClick={() => onChange(option.value)} type="button">{option.label}</button>
      ))}
    </div>
  );
}
