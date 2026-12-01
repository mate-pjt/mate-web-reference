"use client";

import { useState, type ReactNode } from "react";
import { formatAmount } from "./bid-detail-presentation";

export function BidDetailMoneyMode({ children }: { children: ReactNode }) {
  const [compact, setCompact] = useState(false);
  return <div className="group/detail relative mx-auto max-w-[1180px]" data-money-mode={compact ? "compact" : "number"}>
    <div aria-label="금액 표시 방식" className="absolute right-0 top-0 flex h-6 w-[118px] rounded bg-grayscale-100 p-0.5 text-sm font-medium leading-5 xl:right-[388px] group-has-[[data-bid-results=true]]/detail:xl:right-0">
      {[false, true].map(value => <button type="button" key={String(value)} aria-pressed={compact === value} className={`flex-1 rounded-sm ${compact === value ? "bg-white text-grayscale-800" : "text-grayscale-600"}`} onClick={() => setCompact(value)}>{value ? "원" : "숫자"}</button>)}
    </div>
    {children}
  </div>;
}

export function BidMoneyAmount({ value, fallback, suffix = true }: { value: number | null; fallback?: string; suffix?: boolean }) {
  if (value === null) return <>{fallback ?? "-"}</>;
  const unit = Math.abs(value) >= 100_000_000 ? 100_000_000 : Math.abs(value) >= 10_000 ? 10_000 : 1;
  const compact = `${new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 2 }).format(value / unit)}${unit === 100_000_000 ? "억" : unit === 10_000 ? "만" : ""} 원`;
  return <><span className="group-data-[money-mode=compact]/detail:hidden">{suffix ? formatAmount(value) : value.toLocaleString("ko-KR")}</span><span className="hidden group-data-[money-mode=compact]/detail:inline" title={formatAmount(value)}>{compact}</span></>;
}
