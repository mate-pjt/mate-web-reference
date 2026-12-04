"use client";

import { CalendarIcon } from "@/components/icons";

export function DateField({ label, value, onChange, placeholder = "날짜를 선택해주세요.", min, max, autoComplete, className = "", iconSize = 20 }: {
  label: string; value: string; onChange: (value: string) => void; placeholder?: string; min?: string; max?: string; autoComplete?: string; className?: string; iconSize?: 16 | 20;
}) {
  return <span className={`relative flex items-center gap-2 focus-within:border-primary-400 ${className}`}>
    <span aria-hidden className={`min-w-0 flex-1 truncate ${value ? "" : "text-grayscale-500"}`}>{value ? value.replaceAll("-", ".") : placeholder}</span>
    <CalendarIcon aria-hidden className={`shrink-0 text-grayscale-600 ${iconSize === 16 ? "size-4" : "size-5"}`} />
    <input aria-label={label} type="date" value={value} min={min} max={max} autoComplete={autoComplete} onChange={e => onChange(e.target.value)} onClick={e => { try { e.currentTarget.showPicker(); } catch { /* The native date field remains keyboard accessible. */ } }} className="absolute inset-0 size-full cursor-pointer opacity-0" />
  </span>;
}
