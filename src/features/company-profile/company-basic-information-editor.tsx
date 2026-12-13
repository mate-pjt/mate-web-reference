"use client";

import { useState } from "react";

import { CloseIcon, DownArrowIcon } from "@/components/icons";
import { SearchInput } from "@/components/ui/input";
import { ActionButton, fieldClass } from "@/components/ui/reference-controls";
import { Select } from "@/components/ui/select";
import type { CompanyPrimaryIndustry } from "@/data/company-profile/api-types";
import { addIndustry, daysInMonth, removeIndustry, type BasicInformationDraft } from "@/data/company-profile/basic-information";

export type IndustrySearch = (keyword: string) => Promise<readonly CompanyPrimaryIndustry[]>;

const selectClass = "w-full [&>button]:h-12 [&>button]:justify-between [&>button]:px-[9px] [&>button_svg]:text-grayscale-500 [&>button]:text-base [&>button]:font-medium [&>button]:text-grayscale-800";

/**
 * PUT /api/v1/companies/{companyId}/basic-information으로 저장할 주력업종·주소·개업일 입력이다.
 * 업종은 GET /api/v1/industries 검색 결과에서만 고르고, 대표 업종은 선택한 업종 중 하나다.
 * 값은 부모가 들고 있다가 "저장하기"를 누를 때 한 번에 보낸다.
 */
export function CompanyBasicInformationEditor({ draft, onChange, onSearchIndustries }: {
  readonly draft: BasicInformationDraft;
  readonly onChange: (draft: BasicInformationDraft) => void;
  readonly onSearchIndustries?: IndustrySearch;
}) {
  return <>
    <EditorField label="주력업종"><IndustryPicker draft={draft} onChange={onChange} onSearch={onSearchIndustries} /></EditorField>
    <EditorField label="주소">
      <div className="grid gap-2">
        <input aria-label="우편번호" maxLength={10} className={fieldClass} placeholder="우편번호" value={draft.zipCode} onChange={e => onChange({ ...draft, zipCode: e.target.value })} />
        <input aria-label="기본 주소" maxLength={500} className={fieldClass} placeholder="기본 주소" value={draft.baseAddress} onChange={e => onChange({ ...draft, baseAddress: e.target.value })} />
        <input aria-label="상세 주소" maxLength={500} className={fieldClass} placeholder="상세 주소" value={draft.detailAddress} onChange={e => onChange({ ...draft, detailAddress: e.target.value })} />
      </div>
    </EditorField>
    <EditorField label="개업일"><OpeningDatePicker draft={draft} onChange={onChange} /></EditorField>
  </>;
}

function IndustryPicker({ draft, onChange, onSearch }: { readonly draft: BasicInformationDraft; readonly onChange: (draft: BasicInformationDraft) => void; readonly onSearch?: IndustrySearch }) {
  const [keyword, setKeyword] = useState("");
  const [results, setResults] = useState<readonly CompanyPrimaryIndustry[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");

  async function search() {
    const normalized = keyword.trim();
    if (!normalized || !onSearch || searching) return;
    setSearching(true); setError("");
    try { setResults(await onSearch(normalized)); }
    catch { setError("업종을 검색하지 못했어요. 잠시 후 다시 시도해 주세요."); }
    finally { setSearching(false); }
  }

  return <>
    <div className="flex gap-2">
      <SearchInput aria-label="주력업종 검색" className="h-12 flex-1 bg-white" placeholder="업종명 또는 업종코드로 검색해 주세요." value={keyword} onValueChange={setKeyword} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); void search(); } }} />
      <ActionButton className="h-12" disabled={!keyword.trim() || !onSearch || searching} onClick={() => void search()}>{searching ? "검색 중" : "검색"}</ActionButton>
    </div>
    {error ? <p role="alert" className="mt-2 text-sm text-danger">{error}</p> : null}
    {results ? <ul aria-label="업종 검색 결과" className="mt-2 max-h-48 overflow-y-auto rounded-lg border border-grayscale-200">
      {results.length ? results.map(item => { const added = draft.industries.some(i => i.code === item.code); return <li key={item.code} className="flex items-center justify-between gap-3 border-b border-grayscale-100 px-3 py-2 text-sm last:border-b-0"><span>{item.name} ({item.code})</span><button type="button" disabled={added} className="rounded-md border border-grayscale-200 px-3 py-1 text-sm disabled:text-grayscale-400" onClick={() => onChange(addIndustry(draft, item))}>{added ? "추가됨" : `${item.name} 추가`}</button></li>; }) : <li className="px-3 py-2 text-sm text-grayscale-500">검색 결과가 없어요.</li>}
    </ul> : null}
    <div className="mt-3 flex flex-wrap gap-2">
      {draft.industries.map(item => { const primary = item.code === draft.primaryIndustryCode; return <span key={item.code} className={`inline-flex h-8 items-center gap-1 rounded-md px-2 text-sm font-medium ${primary ? "bg-primary-400 text-white" : "bg-primary-100 text-primary-400"}`}>
        <button type="button" aria-pressed={primary} aria-label={`${item.name} 대표 업종으로 지정`} onClick={() => onChange({ ...draft, primaryIndustryCode: item.code })}>{primary ? "대표 · " : ""}{item.name}</button>
        <button type="button" aria-label={`${item.name} 삭제`} onClick={() => onChange(removeIndustry(draft, item.code))}><CloseIcon className="size-4" /></button>
      </span>; })}
      {!draft.industries.length ? <p className="text-sm text-grayscale-500">선택한 업종이 없어요. 1개 이상 골라 주세요.</p> : null}
    </div>
    <p className="mt-2 text-xs text-grayscale-500">업종 이름을 누르면 대표 업종으로 정해요.</p>
  </>;
}

// 인증 서류를 지워도 기존 개업일은 남고 재인증 후에만 변경할 수 있다.
function UnverifiedOpeningDate({ draft }: { readonly draft: BasicInformationDraft }) {
  const { openingYear, openingMonth, openingDay } = draft;
  if (!openingYear || !openingMonth || !openingDay) {
    return <p className="flex min-h-12 items-center rounded-lg border border-grayscale-200 bg-white px-3 py-2 break-keep text-sm text-grayscale-600">
      사업자 인증을 마친 뒤 개업일을 입력할 수 있어요.
    </p>;
  }

  return <details className="group/opening-date">
    <summary aria-label={`개업일 ${openingYear}년 ${openingMonth}월 상세 보기`} className="grid cursor-pointer list-none grid-cols-2 gap-2 rounded-lg [&::-webkit-details-marker]:hidden">
      {[`${openingYear}년`, `${openingMonth}월`].map(label =>
        <span key={label} className="flex h-12 items-center justify-between rounded-lg border border-grayscale-200 bg-white px-[9px] text-base font-medium leading-[22px] text-grayscale-700">
          <span className="pt-px">{label}</span>
          <DownArrowIcon aria-hidden focusable="false" className="size-4 shrink-0 text-grayscale-600 group-open/opening-date:rotate-180" />
        </span>
      )}
    </summary>
    <p className="mt-2 break-keep text-sm text-grayscale-600">{openingYear}년 {openingMonth}월 {openingDay}일 (사업자 인증 후 수정 가능)</p>
  </details>;
}

function OpeningDatePicker({ draft, onChange }: { readonly draft: BasicInformationDraft; readonly onChange: (draft: BasicInformationDraft) => void }) {
  if (draft.verificationStatus === "UNVERIFIED") return <UnverifiedOpeningDate draft={draft} />;
  const clearable = draft.verificationStatus !== "VERIFIED";
  const thisYear = new Date().getFullYear();
  const years = Array.from({ length: thisYear - 1900 + 1 }, (_, i) => String(thisYear - i));
  const lastDay = daysInMonth(draft.openingYear, draft.openingMonth);
  // 연·월을 바꿔 없는 날짜가 되면 일을 비워 다시 고르게 한다.
  const keepDay = (year: string, month: string) => Number(draft.openingDay) <= daysInMonth(year, month) ? draft.openingDay : "";
  return <div className={`grid gap-2 ${clearable ? "grid-cols-[1fr_1fr_1fr_auto]" : "grid-cols-3"}`}>
    <Select ariaLabel="개업 연도" placeholder="연도" className={selectClass} boxClassName="w-full" menuClassName="max-h-64 w-full overflow-y-auto" value={draft.openingYear} options={years.map(v => ({ value: v, label: `${v}년` }))} onValueChange={v => onChange({ ...draft, openingYear: v, openingDay: keepDay(v, draft.openingMonth) })} />
    <Select ariaLabel="개업 월" placeholder="월" className={selectClass} boxClassName="w-full" menuClassName="max-h-64 w-full overflow-y-auto" value={draft.openingMonth} options={Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: `${i + 1}월` }))} onValueChange={v => onChange({ ...draft, openingMonth: v, openingDay: keepDay(draft.openingYear, v) })} />
    <Select ariaLabel="개업 일" placeholder="일" className={selectClass} boxClassName="w-full" menuClassName="max-h-64 w-full overflow-y-auto" value={draft.openingDay} options={Array.from({ length: lastDay }, (_, i) => ({ value: String(i + 1), label: `${i + 1}일` }))} onValueChange={v => onChange({ ...draft, openingDay: v })} />
    {clearable ? <ActionButton tone="secondary" className="h-12" onClick={() => onChange({ ...draft, openingYear: "", openingMonth: "", openingDay: "" })}>비우기</ActionButton> : null}
  </div>;
}

function EditorField({ label, children }: { label: string; children: React.ReactNode }) { return <div><p className="mb-2 text-base font-medium leading-[22px]">{label}</p>{children}</div>; }
