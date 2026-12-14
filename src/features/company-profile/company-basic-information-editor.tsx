"use client";

import { useEffect, useState } from "react";

import { CloseIcon } from "@/components/icons";
import { SearchInput } from "@/components/ui/input";
import { ActionButton, fieldClass } from "@/components/ui/reference-controls";
import { Select } from "@/components/ui/select";
import { loadBidRegions } from "@/data/bids/browser-reader";
import type { BidRegionOption } from "@/data/bids/contracts";
import type { CompanyPrimaryIndustry } from "@/data/company-profile/api-types";
import { addIndustry, daysInMonth, removeIndustry, type BasicInformationDraft } from "@/data/company-profile/basic-information";

export type IndustrySearch = (keyword: string) => Promise<readonly CompanyPrimaryIndustry[]>;

const selectClass = "w-full [&>button]:h-12 [&>button]:justify-between [&>button]:px-[9px] [&>button_svg]:text-grayscale-500 [&>button]:text-base [&>button]:font-medium [&>button]:text-grayscale-800";

const menuClass = "max-h-[304px] w-full overflow-y-auto rounded-lg! py-[7px]! [&>button]:font-medium!";

/**
 * PUT /api/v1/companies/{companyId}/basic-information으로 저장할 주력업종·주소·개업일 입력이다.
 * 업종은 GET /api/v1/industries 검색 결과에서만 고르고, 대표 업종은 선택한 업종 중 하나다.
 * 주소의 시·도와 시·군·구는 GET /api/v1/regions에서 불러오고 선택한 지역으로 기본 주소 앞부분만 바꾼다.
 * 값은 부모가 들고 있다가 "저장하기"를 누를 때 한 번에 보낸다.
 */
export function CompanyBasicInformationEditor({ draft, onChange, onSearchIndustries }: {
  readonly draft: BasicInformationDraft;
  readonly onChange: (draft: BasicInformationDraft) => void;
  readonly onSearchIndustries?: IndustrySearch;
}) {
  return <>
    <EditorField label="주력업종"><IndustryPicker draft={draft} onChange={onChange} onSearch={onSearchIndustries} /></EditorField>
    <EditorField label="주소"><AddressEditor draft={draft} onChange={onChange} /></EditorField>
    <EditorField label="개업일"><OpeningDatePicker draft={draft} onChange={onChange} /></EditorField>
  </>;
}

function AddressEditor({ draft, onChange }: {
  readonly draft: BasicInformationDraft;
  readonly onChange: (draft: BasicInformationDraft) => void;
}) {
  const [regions, setRegions] = useState<readonly BidRegionOption[] | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    loadBidRegions(signal).then(
      items => { if (!signal.aborted) setRegions(items); },
      () => { if (!signal.aborted) setRegions([]); },
    );
    return () => controller.abort();
  }, [attempt]);

  const address = draft.baseAddress.trim();
  const words = Array.from(address.matchAll(/\S+/g));
  const matches = ({ fullName }: BidRegionOption) => fullName.split(/\s+/).every((word, i) => words[i]?.[0] === word);
  const provinces = regions?.filter(region => region.parentCode === null) ?? [];
  const province = provinces.find(matches);
  // 출장소에는 시도가 빠진 이름이 오고 세종은 상·하위 이름이 같다.
  const districts = province && regions ? regions.filter(region => region.parentCode === province.code)
    .map(region => region.fullName === province.fullName || region.fullName.startsWith(province.fullName + " ")
      ? region
      : { ...region, fullName: province.fullName + " " + region.fullName }) : [];
  // '수원시'와 '수원시 영통구'가 모두 일치하면 구까지 지역으로 보고 나머지 도로명을 유지한다.
  const district = districts.filter(matches).sort((a, b) => b.fullName.length - a.fullName.length)[0];
  const prefix = district?.fullName ?? province?.fullName ?? "";
  // 행정구역 사이 공백 수에 상관없이 도로명이 시작되는 원문 위치부터 그대로 둔다.
  const firstRoadWord = words[prefix ? prefix.split(/\s+/).length : 0];
  const rest = firstRoadWord ? address.slice(firstRoadWord.index) : "";

  function choose(fullName: string) {
    if (fullName === prefix || fullName === province?.fullName) return;
    onChange({ ...draft, baseAddress: rest ? fullName + " " + rest : fullName });
  }

  return <div className="group/regions relative">
    <div className="grid grid-cols-2 gap-2">
      <Select ariaLabel="주소 시·도" onClick={showSelectedOption} placeholder={regions ? "시·도" : "지역 조회 중…"} disabled={!provinces.length}
        className={selectClass} boxClassName="w-full" menuClassName={menuClass}
        value={province?.fullName ?? ""} options={provinces.map(region => ({ value: region.fullName, label: region.name }))} onValueChange={choose} />
      <Select ariaLabel="주소 시·군·구" onClick={showSelectedOption} placeholder="시·군·구" disabled={!districts.length}
        className={selectClass} boxClassName="w-full" menuClassName={menuClass}
        value={district?.fullName ?? ""} options={districts.map(region => ({ value: region.fullName, label: region.name }))} onValueChange={choose} />
    </div>
    {regions && !provinces.length && <p className="mt-2 text-sm text-grayscale-600">
      지역 목록을 불러오지 못했어요. 주소를 직접 입력할 수 있어요.{" "}
      <button type="button" className="underline" onClick={() => { setRegions(null); setAttempt(n => n + 1); }}>지역 다시 불러오기</button>
    </p>}
    <details className="group/address open:mt-2">
      <summary className={`absolute right-0 -top-[30px] cursor-pointer list-none text-sm leading-[22px] text-grayscale-600 underline ${province && !rest
        ? "opacity-0 group-hover/regions:opacity-100 group-focus-within/regions:opacity-100 group-open/address:opacity-100 [@media(hover:none)]:opacity-100"
        : ""}`}>주소 직접 입력</summary>
      <div className="grid gap-2">
        <input aria-label="우편번호" maxLength={10} className={fieldClass} placeholder="우편번호" value={draft.zipCode} onChange={e => onChange({ ...draft, zipCode: e.target.value })} />
        <input aria-label="기본 주소" maxLength={500} className={fieldClass} placeholder="기본 주소" value={draft.baseAddress} onChange={e => onChange({ ...draft, baseAddress: e.target.value })} />
        <input aria-label="상세 주소" maxLength={500} className={fieldClass} placeholder="상세 주소" value={draft.detailAddress} onChange={e => onChange({ ...draft, detailAddress: e.target.value })} />
      </div>
    </details>
  </div>;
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

// 목록을 열면 선택한 항목의 바로 앞 항목까지 보이게 한다.
function showSelectedOption(event: React.MouseEvent<HTMLDivElement>) {
  const root = event.currentTarget;
  queueMicrotask(() => {
    const selected = root.querySelector<HTMLButtonElement>('[role="option"][aria-selected="true"]');
    const first = root.querySelector<HTMLButtonElement>('[role="option"]');
    if (selected?.parentElement && first) {
      selected.parentElement.scrollTop = selected.offsetTop - first.offsetTop - selected.offsetHeight;
    }
  });
}

function OpeningDatePicker({ draft, onChange }: { readonly draft: BasicInformationDraft; readonly onChange: (draft: BasicInformationDraft) => void }) {
  // 인증 전 회사는 서버가 개업일을 받지 않는다. 인증 회사는 개업일을 비울 수 없다.
  if (draft.verificationStatus === "UNVERIFIED") return <p className={`${fieldClass} flex items-center text-grayscale-500`}>사업자 인증을 마친 뒤 개업일을 입력할 수 있어요.</p>;
  const clearable = draft.verificationStatus !== "VERIFIED";
  const thisYear = new Date().getFullYear();
  const years = Array.from({ length: thisYear - 1900 + 1 }, (_, i) => String(thisYear - i));
  const lastDay = daysInMonth(draft.openingYear, draft.openingMonth);
  // 연·월을 바꿔 없는 날짜가 되면 일을 비워 다시 고르게 한다.
  const keepDay = (year: string, month: string) => Number(draft.openingDay) <= daysInMonth(year, month) ? draft.openingDay : "";
  return <div className={`grid gap-2 ${clearable ? "grid-cols-[1fr_1fr_1fr_auto]" : "grid-cols-3"}`}>
    <Select ariaLabel="개업 연도" onClick={showSelectedOption} placeholder="연도" className={selectClass} boxClassName="w-full" menuClassName={menuClass} value={draft.openingYear} options={years.map(v => ({ value: v, label: `${v}년`, menuLabel: v }))} onValueChange={v => onChange({ ...draft, openingYear: v, openingDay: keepDay(v, draft.openingMonth) })} />
    <Select ariaLabel="개업 월" onClick={showSelectedOption} placeholder="월" className={selectClass} boxClassName="w-full" menuClassName={menuClass} value={draft.openingMonth} options={Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: `${i + 1}월` }))} onValueChange={v => onChange({ ...draft, openingMonth: v, openingDay: keepDay(draft.openingYear, v) })} />
    <Select ariaLabel="개업 일" onClick={showSelectedOption} placeholder="일" className={selectClass} boxClassName="w-full" menuClassName={menuClass} value={draft.openingDay} options={Array.from({ length: lastDay }, (_, i) => ({ value: String(lastDay - i), label: `${lastDay - i}일`, menuLabel: String(lastDay - i) }))} onValueChange={v => onChange({ ...draft, openingDay: v })} />
    {clearable ? <ActionButton tone="secondary" className="h-12" onClick={() => onChange({ ...draft, openingYear: "", openingMonth: "", openingDay: "" })}>비우기</ActionButton> : null}
  </div>;
}

function EditorField({ label, children }: { label: string; children: React.ReactNode }) { return <div><p className="mb-2 text-base font-medium leading-[22px]">{label}</p>{children}</div>; }
