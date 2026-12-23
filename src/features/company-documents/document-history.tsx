"use client";

import { useState } from "react";
import Image from "@/components/ui/figma-image";
import { formatCompanyDate } from "@/data/shared/company-date";
import { formatCompanyDocumentDate } from "./company-document-presentation";

type HistoryItem = { id: string; label: string; date: string; title?: string };
type Registration = { label: string; uploadedAt?: string };

export function registrationActivity(uploadedAt: string | null, now = Date.now()): Registration | null {
  if (!uploadedAt) return null;
  const age = now - Date.parse(uploadedAt);
  if (!Number.isFinite(age) || age < 0) return null;
  const today = formatCompanyDate(new Date(now).toISOString());
  const registered = formatCompanyDate(uploadedAt);
  const days = (Date.parse(today) - Date.parse(registered)) / 86_400_000;
  const label = days >= 35 ? formatCompanyDocumentDate(uploadedAt)
    : days >= 7 ? Math.floor(days / 7) + "주 전" : days ? days + "일 전" : "오늘";
  return { uploadedAt, label };
}

export function DocumentHistory({ versions, registration, opening, onOpen }: {
  versions: readonly HistoryItem[];
  registration: Registration | null;
  opening?: boolean;
  onOpen?: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const rows = expanded ? versions : versions.slice(0, 3);
  return <>
    <section className="min-h-[324px] rounded-[20px] bg-white p-6 shadow-[0_0_24px_#f1f3f5]">
      <h2 className="mb-6 text-lg font-bold leading-[25px]">버전기록</h2>
      {rows.length ? <ol className="space-y-4">{rows.map(row =>
        <li key={row.id} className="relative pl-[22px] before:absolute before:left-[4.667px] before:top-[8.667px] before:size-[6.667px] before:rounded-full before:bg-primary-400">
          {onOpen ? <button type="button" disabled={opening} onClick={() => onOpen(row.id)} title={row.title}
            className="block text-left text-base font-semibold leading-[22px] text-grayscale-800">{row.label}</button>
            : <p className="text-base font-semibold leading-[22px]">{row.label}</p>}
          <p className="mt-1 text-sm font-medium leading-5 text-grayscale-600">{row.date}</p>
        </li>
      )}</ol> : <p className="text-sm text-grayscale-500">표시할 버전 이력이 없어요.</p>}
      {versions.length > 3 && <button type="button" className="mt-4 h-[37px] w-full rounded-lg bg-grayscale-50 text-base font-semibold text-grayscale-700"
        aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>{expanded ? "기록 접기" : "전체 기록 보기"}</button>}
    </section>
    <section className="min-h-[321px] flex-1 rounded-[20px] bg-white p-6 shadow-[0_0_24px_#f1f3f5]">
      <h2 className="mb-6 text-lg font-bold leading-[25px]">최근활동</h2>
      {registration ? <div className="flex items-center gap-2">
        <span className="grid size-12 shrink-0 place-items-center rounded-lg bg-grayscale-50">
          <Image unoptimized loading="eager" src="/icon/24dp/documents.svg" width={32} height={32} alt="" />
        </span>
        <div><p className="text-base font-semibold leading-[22px]">서류가 등록되었습니다.</p>
          <time className="mt-1 block text-sm font-medium leading-5 text-grayscale-600" dateTime={registration.uploadedAt}>{registration.label}</time>
        </div>
      </div> : <p className="text-sm text-grayscale-500">표시할 등록 기록이 없어요.</p>}
    </section>
  </>;
}
