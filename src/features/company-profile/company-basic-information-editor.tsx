"use client";

import { useState, type ReactNode } from "react";
import { CloseIcon, DownArrowIcon, InfoIcon, SearchIcon } from "@/components/icons";
import Image from "@/components/ui/figma-image";
import { SearchInput } from "@/components/ui/input";
import { ActionButton, fieldClass } from "@/components/ui/reference-controls";
import { Select } from "@/components/ui/select";
import type { CompanyPrimaryIndustry } from "@/data/company-profile/api-types";
import { addIndustry, daysInMonth, removeIndustry, type BasicInformationDraft } from "@/data/company-profile/basic-information";

export type IndustrySearch = (keyword: string) => Promise<readonly CompanyPrimaryIndustry[]>;
type EditorProps = { draft: BasicInformationDraft; onChange: (draft: BasicInformationDraft) => void };
const selectClass = "w-full [&>button]:h-12 [&>button]:justify-between [&>button]:px-[9px] [&>button_svg]:text-grayscale-600 [&>button]:text-base [&>button]:font-medium [&>button]:text-grayscale-700";
export const editorFieldClass = `${fieldClass} px-[11px]! text-base! font-medium text-grayscale-700! disabled:text-grayscale-500!`;

export function EditorCard({ title, children, heading, action }: { title: string; children: ReactNode; heading?: boolean; action?: ReactNode }) {
  return <section className="group flex flex-col gap-6 rounded-[20px] bg-white p-6 shadow-[0_0_24px_#f1f3f5]">
    <div className="flex items-center justify-between gap-2">
      <h2 className={`text-lg font-bold leading-[25px] ${heading ? "text-[#343a40]" : ""}`}>{title}</h2>
      {action}
    </div>
    {children}
  </section>;
}

export function EditorHint({ children }: { children: ReactNode }) {
  return <p className="flex items-center gap-1 text-sm font-medium leading-5 text-grayscale-600"><InfoIcon className="size-4 shrink-0 text-grayscale-500" />{children}</p>;
}

export function EditorField({ label, children }: { label: ReactNode; children: ReactNode }) {
  return <div><div className="mb-2 text-base font-medium leading-[22px]">{label}</div>{children}</div>;
}

/** 검색 결과만 추가하고 업종·주소·개업일은 저장하기를 누른 뒤 PUT /basic-information으로 함께 반영한다. */
export function CompanyBasicInformationEditor({ draft, onChange, onSearchIndustries, telephone, preview }: EditorProps & {
  onSearchIndustries?: IndustrySearch; telephone: ReactNode; preview: boolean;
}) {
  return <>
    <EditorCard title="주력업종" heading action={<span className="text-sm font-semibold leading-5 text-grayscale-600">보유 업종 <span className="text-primary-400">{draft.industries.length}</span></span>}>
      <IndustryPicker draft={draft} onChange={onChange} onSearch={onSearchIndustries} />
      <EditorHint>업종을 눌러 주력으로 바꿔요. 주력업종은 입찰공고 추천과 회사 프로필에 먼저 보여요.</EditorHint>
    </EditorCard>
    <EditorCard title="주소와 연락처" heading>
      <div className="space-y-4">
        <EditorField label="주소"><AddressEditor draft={draft} onChange={onChange} /></EditorField>
        {telephone}
        <OpeningDatePicker draft={draft} onChange={onChange} preview={preview} />
      </div>
    </EditorCard>
  </>;
}

function IndustryPicker({ draft, onChange, onSearch }: EditorProps & { onSearch?: IndustrySearch }) {
  const [initialPrimary] = useState(() => draft.industries.find(item => item.code === draft.primaryIndustryCode));
  const [keyword, setKeyword] = useState("");
  const [results, setResults] = useState<readonly CompanyPrimaryIndustry[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");

  async function search() {
    const normalized = keyword.trim();
    if (!normalized || !onSearch || searching) return;
    setSearching(true); setError(""); setResults(null);
    try { setResults(await onSearch(normalized)); }
    catch { setError("업종을 검색하지 못했어요. 잠시 후 다시 시도해 주세요."); }
    finally { setSearching(false); }
  }

  return <>
    <div>
      <div className="relative">
        <SearchInput aria-label="주력업종 검색" disabled={searching} showSearchIcon={false}
          className="h-[50px]! w-full! rounded-xl! border-transparent pl-[39px]! focus-within:border-primary-400 [&>input]:text-base [&>input]:font-medium"
          placeholder="업종을 검색하고 추가해요." value={keyword}
          onValueChange={value => { setKeyword(value); setResults(null); setError(""); }}
          onKeyDown={e => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); void search(); } }} />
        <button type="button" className="absolute inset-y-0 left-0 flex w-10 items-center justify-end pr-1 text-grayscale-500 enabled:text-primary-400"
          aria-label="검색" disabled={!keyword.trim() || !onSearch || searching} onClick={() => void search()}><SearchIcon className="size-5" /></button>
      </div>
      {searching && <p role="status" className="mt-2 text-sm">검색 중…</p>}
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
      {results && <ul aria-label="업종 검색 결과" className="mt-2 max-h-48 overflow-y-auto rounded-lg border border-grayscale-200">
        {results.length ? results.map(item => {
          const added = draft.industries.some(i => i.code === item.code);
          return <li key={item.code} className="flex items-center justify-between gap-3 border-b border-grayscale-100 px-3 py-2 text-sm last:border-b-0">
            <span>{item.name} ({item.code})</span>
            <button type="button" disabled={added} className="rounded-md border border-grayscale-200 px-3 py-1 disabled:text-grayscale-400"
              onClick={() => { onChange(addIndustry(draft, item)); setResults(null); setKeyword(""); }}>{added ? "추가됨" : `${item.name} 추가`}</button>
          </li>;
        }) : <li className="px-3 py-2 text-sm text-grayscale-500">검색 결과가 없어요.</li>}
      </ul>}
    </div>
    <ul aria-label="보유 업종" className="h-[402px] space-y-2 overflow-y-auto">
      {[...draft.industries].sort((a, b) => Number(b === initialPrimary) - Number(a === initialPrimary)).map(item => {
        const primary = item.code === draft.primaryIndustryCode;
        return <li key={item.code} className={`flex min-h-[84px] items-center gap-4 rounded-2xl border-2 px-2 sm:px-6 ${primary ? "border-primary-400" : "border-transparent"}`}>
          <button type="button" aria-pressed={primary} aria-label={`${item.name} 대표 업종으로 지정`}
            className="flex min-h-20 min-w-0 flex-1 items-center gap-4 text-left text-lg font-bold leading-[25px] text-[#343a40]" onClick={() => onChange({ ...draft, primaryIndustryCode: item.code })}>
            <Image unoptimized loading="eager" alt="" width={32} height={32} src={primary ? "/icon/24dp/check_circle.svg" : "/icon/figma/industry-unselected.png"} />
            {item.name}
            <span className={`ml-auto shrink-0 rounded-md px-2 py-1 text-sm font-semibold leading-5 ${primary ? "bg-primary-100 text-primary-400" : "bg-grayscale-50 text-grayscale-700"}`}>{primary ? "주력 업종" : "보유 업종"}</span>
          </button>
          <button type="button" aria-label={`${item.name} 삭제`} onClick={() => onChange(removeIndustry(draft, item.code))}><CloseIcon className="size-6 text-grayscale-600" /></button>
        </li>;
      })}
      {!draft.industries.length && <li className="text-sm text-grayscale-600">선택한 업종이 없어요. 1개 이상 골라 주세요.</li>}
    </ul>
  </>;
}

function AddressEditor({ draft, onChange }: EditorProps) {
  const [city, ...rest] = draft.baseAddress.trim().split(/\s+/);
  // 시·군·구 외 도로명과 상세 주소를 잘라내지 않고 원문 그대로 편집한다.
  return <details>
    <summary className="grid cursor-pointer list-none grid-cols-2 gap-2" aria-label="주소 편집">
      {[city || "시·도", rest.join(" ") || "시·군·구"].map((label, index) =>
        <span key={index} className="flex h-12 items-center justify-between rounded-lg border border-grayscale-200 px-[9px] font-medium"><span className="truncate">{label}</span><DownArrowIcon className="size-4 shrink-0 text-grayscale-600" /></span>)}
    </summary>
    <div className="mt-2 grid gap-2">
      <input aria-label="우편번호" maxLength={10} className={editorFieldClass} placeholder="우편번호" value={draft.zipCode} onChange={e => onChange({ ...draft, zipCode: e.target.value })} />
      <input aria-label="기본 주소" maxLength={500} className={editorFieldClass} placeholder="기본 주소" value={draft.baseAddress} onChange={e => onChange({ ...draft, baseAddress: e.target.value })} />
      <input aria-label="상세 주소" maxLength={500} className={editorFieldClass} placeholder="상세 주소" value={draft.detailAddress} onChange={e => onChange({ ...draft, detailAddress: e.target.value })} />
    </div>
  </details>;
}

function OpeningDatePicker({ draft, onChange, preview }: EditorProps & { preview: boolean }) {
  const [showDay, setShowDay] = useState(!draft.openingDay);
  if (!preview && draft.verificationStatus === "UNVERIFIED") return <EditorField label="개업일"><p className={`${fieldClass} flex items-center text-grayscale-600`}>사업자 인증을 마친 뒤 개업일을 입력할 수 있어요.</p></EditorField>;
  const clearable = !preview && draft.verificationStatus !== "VERIFIED";
  const thisYear = new Date().getFullYear();
  const years = Array.from({ length: thisYear - 1900 + 1 }, (_, i) => String(thisYear - i));
  const lastDay = daysInMonth(draft.openingYear, draft.openingMonth);
  function change(year: string, month: string) {
    setShowDay(true);
    const openingDay = Number(draft.openingDay) <= daysInMonth(year, month) ? draft.openingDay : "";
    onChange({ ...draft, openingYear: year, openingMonth: month, openingDay });
  }
  const displayDay = !preview && showDay;
  return <EditorField label={<div className="flex justify-between">개업일{!preview && !showDay && <button type="button" className="text-sm text-grayscale-600 underline opacity-0 group-hover:opacity-100 focus:opacity-100 [@media(hover:none)]:opacity-100" onClick={() => setShowDay(true)}>개업 일 수정</button>}</div>}>
    <div className={`grid gap-2 ${displayDay ? (clearable ? "grid-cols-[1fr_1fr_1fr_auto]" : "grid-cols-3") : "grid-cols-2"}`}>
      <Select ariaLabel="개업 연도" placeholder="연도" className={selectClass} boxClassName="w-full" menuClassName="max-h-64 w-full overflow-y-auto" value={draft.openingYear} options={years.map(v => ({ value: v, label: `${v}년` }))} onValueChange={v => change(v, draft.openingMonth)} />
      <Select ariaLabel="개업 월" placeholder="월" className={selectClass} boxClassName="w-full" menuClassName="max-h-64 w-full overflow-y-auto" value={draft.openingMonth} options={Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: `${i + 1}월` }))} onValueChange={v => change(draft.openingYear, v)} />
      {displayDay && <Select ariaLabel="개업 일" placeholder="일" className={selectClass} boxClassName="w-full" menuClassName="max-h-64 w-full overflow-y-auto" value={draft.openingDay} options={Array.from({ length: lastDay }, (_, i) => ({ value: String(i + 1), label: `${i + 1}일` }))} onValueChange={v => onChange({ ...draft, openingDay: v })} />}
      {clearable && displayDay && <ActionButton tone="secondary" className="h-12" onClick={() => onChange({ ...draft, openingYear: "", openingMonth: "", openingDay: "" })}>비우기</ActionButton>}
    </div>
  </EditorField>;
}
