"use client";
import Image from "@/components/ui/figma-image";
import { useEffect, useRef, useState } from "react";
import { DownArrowIcon, ResetIcon } from "@/components/icons";
import { BidListEmpty } from "@/components/bids/bid-list-empty";
import { BidSearchInput, BidSearchMenu, shouldDimBidFilters } from "@/components/bids/bid-list-search";
import { Select } from "@/components/ui/select";
import { BidListTable } from "@/components/bids/bid-list-table";
import { BidFilterPopover, FilterTrigger, initialBidFilterDraft, selectedBidFilterDraft, type BidFilterDraft } from "@/components/bids/bid-filter-popover";
import { bidFrameState, readFigmaBidRows, type BidFilterName } from "@/data/reference-preview/figma-bids";
import type { PublicBidListView } from "@/data/bids/contracts";

const compactCloseFrames = new Set(["2048:58606", "2105:72919", "2110:9495", "2110:10979", "2110:5513", "2081:2349", "2099:67819", "2085:68009", "2110:11959", "2085:69617", "2110:12162", "2085:70948", "2110:12863", "2075:63269", "2074:63648", "2093:5556", "3003:47410", "2991:111897", "2991:112500", "3140:121033"]);
const previewTerms = ["실내공사", "실내건축"];
const spacedTableFrames = new Set(["2110:8656", "2110:6256"]);
const viewOptions = [{ label: "전체 입찰공고", value: "ALL" }, { label: "곧 마감되는 입찰공고", value: "CLOSING_SOON" }, { label: "개찰 발표 입찰공고", value: "RESULT" }, { label: "나를 위한 맞춤 입찰공고", value: "CUSTOM" }];
export function FigmaBidList({ frameId }: { frameId?: string }) {
  const initial = bidFrameState(frameId);
  const [view, setView] = useState<PublicBidListView>(initial.view), [custom, setCustom] = useState(initial.custom);
  const [value, setValue] = useState<BidFilterDraft>(initial.filtered ? { ...selectedBidFilterDraft, ...(initial.emptyClosing ? { amountType: "낙찰금액" } : {}), ...(initial.search || initial.result || frameId === "2110:12121" ? { region: "전국", district: "", industry: "금속 · 창호 · 지붕 · 건축물 조립" } : {}) } : initialBidFilterDraft);
  const [filtered, setFiltered] = useState(initial.filtered), [matched, setMatched] = useState(initial.matched), [empty, setEmpty] = useState(initial.empty);
  const [open, setOpen] = useState<BidFilterName | undefined>(initial.openFilter), [viewOpen, setViewOpen] = useState(false);
  const [query, setQuery] = useState(initial.typing ? "실내" : initial.result ? "실내공사" : "");
  const [searchOpen, setSearchOpen] = useState(initial.search), [history, setHistory] = useState(initial.history ? ["신축", "공사"] : [] as string[]);
  const [result, setResult] = useState(initial.result), [page, setPage] = useState(1), [size, setSize] = useState(10);
  const rootRef = useRef<HTMLDivElement>(null), searchRef = useRef<HTMLFormElement>(null), viewRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (event: PointerEvent | FocusEvent) => {
      if (!(event.target instanceof Node)) return;
      if (!rootRef.current?.contains(event.target)) setOpen(undefined);
      if (!searchRef.current?.contains(event.target)) setSearchOpen(false);
      if (!viewRef.current?.contains(event.target)) setViewOpen(false);
    };
    const escape = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(undefined); setSearchOpen(false); setViewOpen(false); } };
    document.addEventListener("pointerdown", close);
    document.addEventListener("focusin", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("focusin", close);
      document.removeEventListener("keydown", escape);
    };
  }, []);
  function reset() { setValue(initialBidFilterDraft); setFiltered(false); setMatched(false); setEmpty(false); setResult(false); setQuery(""); setPage(1); }
  function search(text = query.trim()) { setQuery(text); setSearchOpen(false); setResult(Boolean(text)); setEmpty(Boolean(text) && !/실내|대전|공사|R25BK/.test(text)); setHistory(items => text ? [text, ...items.filter(i => i !== text)].slice(0, 5) : items); setPage(1); }
  const keyword = query.trim();
  const dimFilters = !open && shouldDimBidFilters({ view, searchActive: searchOpen, hasSearchResults: result && !empty });
  const choices = keyword ? [keyword, ...previewTerms.filter(text => text !== keyword && text.includes(keyword))] : history;
  const short = initial.height === 1080 || filtered || result;
  const rows = readFigmaBidRows(frameId === "3140:121033" ? 10 : result ? 1 : custom || matched || initial.rematch || (filtered && !initial.search) ? 3 : short ? view === "RESULT" ? 3 : 5 : size, result && view !== "RESULT", custom || matched || initial.rematch, filtered && (!initial.search || view === "RESULT") && (!result || view === "RESULT"));
  const filterNames: BidFilterName[] = view === "CLOSING_SOON" || (view === "RESULT" && filtered) ? ["type", "region", "industry", "contract", "amount"] : ["type", "region", "industry", "contract", "date", "amount"];
  const showExtraFilter = ["2085:69617", "2085:70060"].includes(frameId ?? "");
  const widths: Record<BidFilterName, number | undefined> = { type:72, region: filtered ? value.region === "인천광역시" ? 169 : 68 : 72, industry: filtered ? value.industry === selectedBidFilterDraft.industry ? 208 : 232 : 72, contract:filtered ? 163 : 96, date: filtered ? 266 : view === "RESULT" ? 82 : 72, amount:filtered ? 170 : view === "RESULT" ? 96 : 72 };
  const labels: Record<BidFilterName, string> = {
    type: value.type, region: value.region ? `${value.region} ${value.district}`.trim() : "지역", industry: value.industry || "업종", contract: value.contract ? `계약방법 · ${value.contract}` : "계약방법",
    date: filtered ? `${view === "RESULT" ? "개찰일" : value.dateType} · ${value.from.slice(2).replaceAll("-", ".")} ~ ${value.to.slice(2).replaceAll("-", ".")}` : view === "RESULT" ? "개찰일" : "기간",
    amount: filtered && value.max ? `${view === "RESULT" ? "낙찰금액" : value.amountType} 1억 원 이하` : view === "RESULT" ? "낙찰금액" : "금액",
  };
  return <main data-figma-screen={frameId} className="p-[30px]" style={{ minHeight: `${initial.height - 56}px` }}>
    <div className="p-2"><h1 className="relative inline-flex" ref={viewRef}><button className="flex items-center gap-2 text-[32px] font-bold leading-[45px] text-[#343a40]" aria-expanded={viewOpen} onClick={() => setViewOpen(!viewOpen)}>{viewOptions.find(v => v.value === (custom ? "CUSTOM" : view))?.label}<DownArrowIcon className="size-8" /></button>{viewOpen && <div className="absolute left-0 top-[calc(100%+12px)] z-40 w-[340px] rounded-xl border border-grayscale-200 bg-white p-2 shadow-lg">{viewOptions.map(option => <button className="block w-full rounded-lg p-3 text-left text-lg font-semibold hover:bg-primary-100" key={option.value} onClick={() => { setView(option.value === "CUSTOM" ? "ALL" : option.value as PublicBidListView); setCustom(option.value === "CUSTOM"); setViewOpen(false); reset(); }}>{option.label}</button>)}</div>}</h1><p className="mt-[10px] text-lg font-medium leading-[25px] text-grayscale-600">전국의 모든 입찰공고를 한눈에, 사장님께 꼭 필요한 정보만 골라 정리했어요!</p></div>
    <div className={`mt-4 flex ${filtered ? "h-[38px]" : "h-9"} items-center gap-2 ${dimFilters ? "opacity-40" : ""} ${custom ? "invisible" : ""}`} ref={rootRef}>
      {frameId !== "3140:121033" && !initial.signedOut && !custom && !matched && (!filtered || initial.rematch) && <button className="mr-[9px] flex h-9 w-[98px] items-center justify-center gap-1 rounded-lg bg-grayscale-800 text-base font-semibold text-white" onClick={() => { setValue(selectedBidFilterDraft); setFiltered(true); setMatched(true); setEmpty(false); }}><Image src="/icon/figma/fit.png" width={16} height={16} alt="" unoptimized /> 내 맞춤</button>}
      {filterNames.map(name => <div key={name} className="flex items-center gap-2">{name === "industry" && showExtraFilter && <FilterTrigger width={68} active expanded={false} onClick={() => setOpen(open === "industry" ? undefined : "industry")}>전체</FilterTrigger>}<div className="relative"><FilterTrigger width={widths[name]} compact={filtered && name !== "type" || name === "contract" || view === "RESULT" && (name === "date" || name === "amount")} active={name === "type" || filtered} expanded={open === name} onClick={() => setOpen(open === name ? undefined : name)}>{labels[name]}</FilterTrigger>{open === name && <div style={{left:(name === "amount" && frameId !== "2110:10979") || name === "date" && view === "RESULT" ? 4 : frameId === "2093:5556" ? -2 : 0}} className="absolute top-[calc(100%+10px)] z-30"><BidFilterPopover key={name} name={name} value={value} view={view} onSave={draft => { setValue(draft); setFiltered(true); setMatched(false); setEmpty(false); setOpen(undefined); setPage(1); }} /></div>}</div></div>)}
      {filtered && <button className="ml-3 flex h-[38px] w-[125px] items-center gap-1 px-4 text-base font-semibold text-primary-700 underline" onClick={reset}>필터 초기화<ResetIcon className="size-4" /></button>}
    </div>
    <div className={`${filtered ? "mt-[30px]" : "mt-8"} flex h-9 justify-end gap-2 ${custom ? "invisible" : ""}`}>
      <form className="relative w-[300px]" ref={searchRef} onSubmit={e => { e.preventDefault(); search(); }}>
        <BidSearchInput showSearchIcon={!searchOpen} autoFocus={initial.search}
          placeholder={searchOpen ? "" : view === "RESULT" ? "공고명, 공고번호, 업체명으로 찾기" : "공고명, 공고번호, 발주기관으로 찾기"}
          value={query} onValueChange={text => { setQuery(text); setSearchOpen(true); }} onFocus={() => setSearchOpen(true)} onClick={() => setSearchOpen(true)}
          onClear={() => { setQuery(""); setResult(false); setEmpty(false); }} />
        {searchOpen && <BidSearchMenu choices={choices} recent={!keyword} onChoose={search} />}
      </form>
      <Select ariaLabel="페이지당 공고 수" closeOnFocusOutside className={searchOpen ? "opacity-40" : ""} size="xs" variant="gray" boxClassName={`w-[107px] ${filtered || result ? "!bg-grayscale-100" : "!bg-white"} ${searchOpen || filtered ? "text-grayscale-600!" : "text-grayscale-700!"}`} value={String(size)} options={[10, 20, 30].map(n => ({ label: `${n}개씩 표시`, value: String(n) }))} onValueChange={n => { setSize(Number(n)); setPage(1); }} />
    </div>
    {empty ? <div className="mt-6"><BidListEmpty /></div> : <div className={`mt-6 ${searchOpen ? "opacity-40" : ""}`}><BidListTable plainFirstRow={(view === "RESULT" && filtered) || ["3003:47410", "2991:111897", "2991:112500"].includes(frameId ?? "")} centeredResultCount={["2085:70060", "2110:12395", "2110:12629", "2085:70521"].includes(frameId ?? "")} headerLabels={{ close: ["2085:70060", "2110:12395", "2110:12629", "2085:70521"].includes(frameId ?? "") ? "투찰마감" : compactCloseFrames.has(frameId ?? "") ? "입찰마감" : "입찰 마감", ...(spacedTableFrames.has(frameId ?? "") ? { agency: "발주 기관", contract: "계약 방법", base: "기초 금액(원)", estimated: "추정 가격(원)" } : frameId === "3003:47410" ? { contract: "계약 방법" } : {}) }} bids={rows} detailBasePath="/preview/bids" listHref="/preview/bids" onPageChange={setPage} onReset={reset} page={page} totalPages={short ? 1 : 999} totalResults={result && frameId !== "3131:58887" ? 1 : 2719} view={view} showPagination={!short} /></div>}
  </main>;
}
