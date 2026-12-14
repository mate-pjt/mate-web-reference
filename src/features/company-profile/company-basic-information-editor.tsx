"use client";

import { useEffect, useState, type ReactNode } from "react";
import { CloseIcon, DownArrowIcon, InfoIcon } from "@/components/icons";
import Image from "@/components/ui/figma-image";
import { ActionButton, fieldClass } from "@/components/ui/reference-controls";
import { Select } from "@/components/ui/select";
import { loadBidRegions } from "@/data/bids/browser-reader";
import type { BidRegionOption } from "@/data/bids/contracts";
import { addIndustry, daysInMonth, removeIndustry, type BasicInformationDraft } from "@/data/company-profile/basic-information";

import { CompanyIndustrySearch, type IndustrySearch } from "./company-industry-search";
export type { IndustrySearch };
type EditorProps = { draft: BasicInformationDraft; onChange: (draft: BasicInformationDraft) => void };
const menuClass = "max-h-[304px] w-full overflow-y-auto rounded-lg! py-[7px]! [&>button]:font-medium!";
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
        <EditorField label="주소">
          {preview ? <PreviewAddressEditor draft={draft} onChange={onChange} /> : <AddressEditor draft={draft} onChange={onChange} />}
        </EditorField>
        {telephone}
        <OpeningDatePicker draft={draft} onChange={onChange} preview={preview} />
      </div>
    </EditorCard>
  </>;
}

function IndustryPicker({ draft, onChange, onSearch }: EditorProps & { onSearch?: IndustrySearch }) {
  const [initialPrimary] = useState(draft.primaryIndustryCode);
  return <>
    <CompanyIndustrySearch industries={draft.industries} onSearch={onSearch} onAdd={item => onChange(addIndustry(draft, item))} />
    <ul aria-label="보유 업종" className="h-[402px] space-y-2 overflow-y-auto">
      {[...draft.industries].sort((a, b) => Number(b.code === initialPrimary) - Number(a.code === initialPrimary)).map(item => {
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

function PreviewAddressEditor({ draft, onChange }: EditorProps) {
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

function OpeningDatePicker({ draft, onChange, preview }: EditorProps & { preview: boolean }) {
  const [showDay, setShowDay] = useState(!draft.openingDay);
  if (!preview && draft.verificationStatus === "UNVERIFIED") return <EditorField label="개업일"><UnverifiedOpeningDate draft={draft} /></EditorField>;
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
      <Select ariaLabel="개업 연도" placeholder="연도" className={selectClass} boxClassName="w-full" menuClassName={menuClass} onClick={showSelectedOption} value={draft.openingYear} options={years.map(v => ({ value: v, label: `${v}년`, menuLabel: v }))} onValueChange={v => change(v, draft.openingMonth)} />
      <Select ariaLabel="개업 월" placeholder="월" className={selectClass} boxClassName="w-full" menuClassName={menuClass} onClick={showSelectedOption} value={draft.openingMonth} options={Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: `${i + 1}월` }))} onValueChange={v => change(draft.openingYear, v)} />
      {displayDay && <Select ariaLabel="개업 일" placeholder="일" className={selectClass} boxClassName="w-full" menuClassName={menuClass} onClick={showSelectedOption} value={draft.openingDay} options={Array.from({ length: lastDay }, (_, i) => ({ value: String(lastDay - i), label: `${lastDay - i}일`, menuLabel: String(lastDay - i) }))} onValueChange={v => onChange({ ...draft, openingDay: v })} />}
      {clearable && displayDay && <ActionButton tone="secondary" className="h-12" onClick={() => onChange({ ...draft, openingYear: "", openingMonth: "", openingDay: "" })}>비우기</ActionButton>}
    </div>
  </EditorField>;
}
