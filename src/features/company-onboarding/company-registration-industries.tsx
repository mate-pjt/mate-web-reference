"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AddIcon, CheckIcon, CloseIcon, RightArrowIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import Image from "@/components/ui/figma-image";
import { FigmaToast } from "@/components/ui/figma-page";
import Link from "@/components/ui/fixture-link";
import { SearchInput } from "@/components/ui/input";
import { ReferenceDialog } from "@/components/ui/reference-dialog";
import { searchIndustries } from "@/data/company-onboarding/client";
import { industryTarget, type RegistrationIndustries, type RegistrationIndustry } from "@/data/company-onboarding/registration-industries";
import { CompanyRegistrationStep } from "./company-registration-step";
import "./company-registration-industries.css";

// 등록 요청에서 허용하는 보유 업종 수
const industryLimit = 100;

export function CompanyRegistrationIndustries({ accessToken, companyName, currentCompany, draft, onBack, onChange, onConfirm }: {
  accessToken: string;
  companyName: string;
  currentCompany: { requirePrimaryChoice: boolean; capabilityCode?: string } | null;
  draft: RegistrationIndustries;
  onBack: () => void;
  onChange: (next: RegistrationIndustries) => void;
  onConfirm: (next: RegistrationIndustries) => void;
}) {
  const [searching, setSearching] = useState(false);
  const [catalog, setCatalog] = useState<readonly RegistrationIndustry[] | "loading" | "failed" | null>(null);
  const [undo, setUndo] = useState<{ message: string; previous: RegistrationIndustries } | null>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const list = useRef<HTMLUListElement>(null);
  const { items, primaryIndustryCode } = draft;
  const primary = items.find(item => item.code === primaryIndustryCode);
  const importedCount = items.filter(item => item.imported).length;
  const imported = importedCount > 0;
  const empty = !items.length;
  const full = items.length >= industryLimit;
  const valid = !!primary && items.length <= industryLimit && items.every(item => item.code.length > 0 && item.code.length <= 20);

  useEffect(() => {
    if (!undo) return;
    if (undo.previous.items.length < items.length && list.current) list.current.scrollTop = list.current.scrollHeight;
    const timer = setTimeout(() => setUndo(null), 5000);
    return () => clearTimeout(timer);
  }, [undo, items.length]);

  async function openSearch() {
    setSearching(true);
    if (catalog && catalog !== "failed") return;
    setCatalog("loading");
    try {
      const result = await searchIndustries(accessToken, "");
      setCatalog(result.items);
    } catch {
      setCatalog("failed");
    }
  }

  function change(next: RegistrationIndustries, message: string) {
    setError("");
    setUndo({ message, previous: draft });
    onChange(next);
  }

  function remove(code: string) {
    const remaining = items.filter(item => item.code !== code);
    const replacement = currentCompany?.requirePrimaryChoice ? null : remaining[0]?.code ?? null;
    change({
      items: remaining,
      primaryIndustryCode: code === primaryIndustryCode ? replacement : primaryIndustryCode,
    }, currentCompany ? "이번 인증에서 제외했어요!" : "삭제했어요!");
  }

  async function confirm() {
    if (!valid || checking) return;
    // 주력을 바꿔도 조회한 실적은 원래 업종에 저장한다. 코드만 있는 업종은 먼저 식별자를 확인한다.
    const missing = items.filter(item =>
      (item === primary || item.code === currentCompany?.capabilityCode) && !industryTarget(item));
    if (!missing.length) return onConfirm(draft);
    setChecking(true);
    setError("");
    setUndo(null);
    try {
      let confirmed = items;
      for (const industry of missing) {
        const result = await searchIndustries(accessToken, industry.code);
        const match = industryTarget(result.items.find(item => item.code === industry.code));
        if (!match) {
          const label = industry === primary ? "주력 업종" : "실적 업종";
          setError(label + "의 식별정보를 확인하지 못했어요. 다시 선택해 주세요.");
          return;
        }
        confirmed = confirmed.map(item => item === industry ? { ...item, ...match } : item);
      }
      onConfirm({ ...draft, items: confirmed });
    } catch {
      setError("업종을 확인하지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setChecking(false);
    }
  }

  const question = <>{companyName}는<br />어떤 업종으로 입찰에 참여하시나요?</>;
  const title = empty ? question : <>
    <span className={imported ? "" : "hidden [[data-company-entry=my]_&]:inline"}>{imported ? "불러온" : "찾은"} {companyName}의<br />업종이 맞나요?</span>
    {!imported && <span className="[[data-company-entry=my]_&]:hidden">{question}</span>}
  </>;
  return <div data-searching={searching || undefined} data-registration-industries={empty ? "empty" : items.length > 3 ? "long" : "listed"}>
    <CompanyRegistrationStep title={title} bodyHeight={620} onBack={onBack} disabled={checking}
      actions={<Button size="lg" className="h-16 w-full" disabled={!valid || checking} onClick={confirm}>다음</Button>}>
      <fieldset disabled={checking} className="min-w-0">
        <legend className="flex h-5 gap-1 text-sm font-semibold leading-5 text-grayscale-600">
          {!empty && <>{imported ? "불러온" : "선택한"} 업종<span className="text-primary-400">
            <span className="[[data-company-entry=my]_&]:hidden">{items.length}</span>
            <span className="hidden [[data-company-entry=my]_&]:inline">{importedCount || items.length}</span>
          </span></>}
        </legend>
        {empty ? <button type="button" aria-label="업종을 직접 추가해 주세요." className="industry-empty mt-4 flex items-center gap-4 rounded-2xl border-2 border-dashed border-grayscale-200 text-left" onClick={openSearch}>
          <span className="grid size-8 shrink-0 place-items-center"><AddIcon className="size-[27px] rounded-full bg-grayscale-100 p-1 text-grayscale-600" /></span>
          <span><strong className="block text-lg leading-[25px]">업종을 직접 추가해 주세요.</strong>
            <span className="industry-description">업종을 추가해야 맞춤 입찰공고를 찾아드릴 수 있어요.</span></span>
        </button> : <>
          <ul ref={list} aria-label="보유 업종" className="mt-4 space-y-2 scrollbar-none">
            {items.map(item => {
              const selected = item.code === primaryIndustryCode;
              return <li key={item.code} className={`flex items-center gap-4 rounded-2xl ${selected ? "industry-primary" : ""}`}>
                <button type="button" aria-label={item.name + " 주력 업종으로 지정"} aria-pressed={selected}
                  className="flex min-w-0 flex-1 items-center gap-4 text-left"
                  onClick={() => !selected && change({ items, primaryIndustryCode: item.code }, "주력 업종을 변경했어요!")}>
                  <Image unoptimized alt="" className="shrink-0" src={selected ? "/icon/24dp/check_circle.svg" : "/icon/24dp/check_circle_unselected.svg"} width={32} height={32} />
                  <span className="min-w-0 flex-1 break-words"><strong className="block text-base leading-[22px] [[data-company-entry=my]_&]:text-lg [[data-company-entry=my]_&]:leading-[25px]">{item.name}</strong>
                    <span className="industry-description">{item.imported ? "나라장터에서 불러왔어요" : "직접 추가한 업종"}</span></span>
                  <span className={`shrink-0 rounded-md px-2 py-1 text-sm font-semibold leading-5 ${selected ? "bg-[#f6faff] text-primary-400" : "bg-grayscale-50 text-grayscale-800"}`}>{selected ? "주력" : "보유"} 업종</span>
                </button>
                <button type="button" aria-label={item.name + (currentCompany ? " 이번 인증에서 제외" : " 삭제")} className="shrink-0 text-grayscale-600 hover:text-grayscale-800" onClick={() => remove(item.code)}><CloseIcon className="size-6" /></button>
              </li>;
            })}
          </ul>
          {full ? <p role="status" className="mt-4 text-center text-sm">업종은 {industryLimit}개까지 선택할 수 있어요.</p> : <>
            <button type="button" onClick={openSearch} className="mt-6 hidden h-16 w-full items-center justify-center gap-2 rounded-2xl bg-grayscale-50 text-lg font-bold text-grayscale-600 [[data-company-entry=my]_&]:flex"><AddIcon className="size-6" />업종 직접 추가</button>
            <div className="mt-4 flex items-center justify-center text-sm font-medium text-grayscale-800 [[data-company-entry=my]_&]:hidden">찾는 업종이 없나요?<button type="button" onClick={openSearch} className="flex h-8 items-center gap-1 px-3 font-semibold text-[#2562b9]">업종 추가하기<AddIcon className="size-4" /></button></div>
          </>}
        </>}
        {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
      </fieldset>
    </CompanyRegistrationStep>
    {searching && createPortal(<IndustrySearch catalog={catalog} onRetry={openSearch} selected={items} onClose={() => setSearching(false)} onAdd={item => {
      setSearching(false);
      if (!full && !items.some(entry => entry.code === item.code)) {
        const nextPrimary = primaryIndustryCode ?? (currentCompany?.requirePrimaryChoice ? null : item.code);
        change({ items: [...items, item], primaryIndustryCode: nextPrimary }, "보유 업종으로 추가했어요!");
      }
    }} />, document.body)}
    {undo && !searching && createPortal(<FigmaToast className="z-[71]! w-max min-w-[min(266px,95vw)] max-w-[95vw] bg-[#212529]! max-sm:bottom-28! max-sm:text-sm">{undo.message}
      <button type="button" className="ml-2 flex h-[38px] shrink-0 items-center gap-1 px-[9px] text-base font-semibold text-[#bfd8fc]" onClick={() => { onChange(undo.previous); setUndo(null); setError(""); }}>되돌리기<RightArrowIcon className="size-4" /></button>
    </FigmaToast>, document.body)}
  </div>;
}

function IndustrySearch({ catalog, onRetry, selected, onClose, onAdd }: {
  catalog: readonly RegistrationIndustry[] | "loading" | "failed" | null;
  onRetry: () => void;
  selected: readonly RegistrationIndustry[];
  onClose: () => void;
  onAdd: (industry: RegistrationIndustry) => void;
}) {
  const [keyword, setKeyword] = useState("");
  const normalize = (value: string) => value.replace(/[\s·ㆍ∙]/g, "").toLowerCase();
  const query = normalize(keyword);
  const selectedOrder = new Map(selected.map((item, index) => [item.code, index]));
  const rank = (item: RegistrationIndustry) => selectedOrder.get(item.code.trim()) ?? selected.length;
  const matches = catalog && typeof catalog !== "string"
    ? catalog.filter(item => normalize(item.name).includes(query) || normalize(item.code).includes(query))
      .sort((a, b) => rank(a) - rank(b))
    : null;
  return <ReferenceDialog variant="form" panelClassName="max-w-[528px]! rounded-[20px]! inset-ring inset-ring-grayscale-200 [--grayscale-900:#343a40] [&>button]:text-grayscale-700" title={"어떤 업종을\n추가할까요?"} onClose={onClose}>
    <SearchInput aria-label="업종 검색" placeholder="업종명을 검색해 보세요." value={keyword} onValueChange={setKeyword} className="h-[50px]! w-full! rounded-xl! border-none px-4! [&_svg]:size-5 [&_input]:text-base [&_input]:font-medium" />
    <div className="mt-4 h-96 space-y-2 overflow-y-auto scrollbar-none">
      {catalog === "failed" ? <button type="button" onClick={onRetry}>업종을 불러오지 못했어요. 다시 시도하기</button>
        : !matches ? <p role="status">업종을 불러오고 있어요.</p>
        : matches.length === 0 ? <div className="flex h-full flex-col items-center justify-center text-center">
          <Image unoptimized src="/images/alarms/no-result.png" alt="" width={80} height={80} />
          <div role="status" className="mt-4">
            <p className="text-lg font-bold leading-[25px] text-grayscale-900">찾는 업종이 없나요?</p>
            <p className="mt-2 text-sm font-medium leading-5 text-grayscale-600">다른 이름으로 찾아 보세요.<br />계속 없다면 고객센터가 도와 드릴게요!</p>
          </div>
          <Link href="/qna" target="_blank" rel="noopener noreferrer" className="mt-6 flex h-8 items-center gap-1 px-3 text-sm font-medium leading-5 text-[#2562b9]">
            문의하기<RightArrowIcon aria-hidden className="size-4" />
          </Link>
        </div>
        : matches.map(item => {
          const code = item.code.trim();
          const added = selectedOrder.has(code);
          return <button type="button" key={code} disabled={added || !code || code.length > 20 || !industryTarget(item)}
            aria-label={item.name + (added ? " 추가됨" : " 추가")} onClick={() => onAdd({ ...item, code })}
            className="flex w-full items-center justify-between rounded-lg p-4 text-left font-semibold leading-[22px] text-grayscale-700 enabled:hover:bg-grayscale-50 disabled:text-grayscale-500">
            {item.name}{added && <CheckIcon className="size-5 shrink-0" />}
          </button>;
        })}
    </div>
  </ReferenceDialog>;
}
