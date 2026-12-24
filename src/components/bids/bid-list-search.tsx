"use client";

import { useEffect, useRef, useState } from "react";
import { loadPublicBidList } from "@/data/bids/browser-reader";
import type { PublicBidListQuery } from "@/data/bids/contracts";
import type { PublicBidListRow } from "@/types/bid";
import { LimitIcon } from "@/components/icons";
import { SearchInput, type SearchInputProps } from "@/components/ui/input";

const historyKey = "mate-public-bid-search-history";
const maxKeywordLength = 100;
type BidListSearchProps = {
  readonly initialValue: string;
  readonly query: PublicBidListQuery;
  readonly items: readonly PublicBidListRow[];
  readonly onSearch: (query: string) => void;
  readonly placeholder?: string;
  readonly onActiveChange?: (active: boolean) => void;
};

export function shouldDimBidFilters({ view, searchActive, hasSearchResults }: {
  readonly view: PublicBidListQuery["view"];
  readonly searchActive: boolean;
  readonly hasSearchResults: boolean;
}) {
  return searchActive || (view !== "ALL" && hasSearchResults);
}

function suggestions(keyword: string, query: PublicBidListQuery, rows: readonly PublicBidListRow[]) {
  const normalized = keyword.toLowerCase();
  const found = new Map([[normalized, keyword]]);
  for (const row of rows) {
    const terms = [row.noticeName, row.noticeNumber, row.noticeAgencyName, row.demandAgencyName];
    if (query.view === "RESULT") terms.push(row.resultSummary?.openingFirstPlace?.companyName ?? null);
    for (const term of terms) {
      if (!term) continue;
      for (const word of term.split(/[\s()[\]{},·/]+/u)) {
        const key = word.toLowerCase();
        if (word.length <= maxKeywordLength && key.includes(normalized) && !found.has(key)) found.set(key, word);
        if (found.size === 3) return [...found.values()];
      }
    }
  }
  return [...found.values()];
}

export function BidSearchInput(props: SearchInputProps) {
  return <SearchInput {...props} aria-label="입찰공고 검색" maxLength={maxKeywordLength}
    className="h-9 w-full !border-0 [&_input]:!leading-5" variant="popup" />;
}

export function BidSearchMenu({ choices, recent, onChoose }: {
  readonly choices: readonly string[];
  readonly recent: boolean;
  readonly onChoose: (text: string) => void;
}) {
  if (!choices.length) return null;
  return <div aria-label={recent ? "최근 검색어" : "추천 검색어"}
    className="absolute top-[calc(100%+10px)] z-30 w-full rounded-lg border border-grayscale-200 bg-white p-[7px] text-sm font-medium leading-5 text-grayscale-700">
    {choices.map(item => <button type="button" key={item}
      className="flex h-9 w-full items-center gap-2 px-2 text-left hover:bg-grayscale-50" onClick={() => onChoose(item)}>
      {recent && <LimitIcon className="size-4 shrink-0 text-grayscale-500" />}
      <span className="truncate">{item}</span>
    </button>)}
  </div>;
}

function BidSuggestions({ keyword, query, items, onChoose }: {
  readonly keyword: string;
  readonly query: PublicBidListQuery;
  readonly items: readonly PublicBidListRow[];
  readonly onChoose: (text: string) => void;
}) {
  const [extra, setExtra] = useState<{ query: PublicBidListQuery; items: readonly PublicBidListRow[] }>();
  const current = suggestions(keyword, query, items);
  const filled = current.length === 3;

  useEffect(() => {
    if (filled) return;
    const request = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const result = await loadPublicBidList({ ...query, keyword, page: 1, size: 10 }, request.signal);
        if (!request.signal.aborted) setExtra({ query, items: result.items });
      } catch {
        // 추가 조회가 실패해도 입력값과 현재 목록으로 검색을 계속할 수 있다.
      }
    }, 250);
    return () => { clearTimeout(timer); request.abort(); };
  }, [filled, keyword, query]);

  const choices = extra?.query === query ? suggestions(keyword, query, [...items, ...extra.items]) : current;
  return <BidSearchMenu choices={choices} recent={false} onChoose={onChoose} />;
}

export function BidListSearch({ query, items, initialValue, onSearch, placeholder, onActiveChange }: BidListSearchProps) {
  const [value, setValue] = useState(initialValue);
  const [open, setOpen] = useState(false);
  const [history, setHistory] = useState<string[]>([]);
  const root = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!open) return;
    onActiveChange?.(true);
    const close = (event: PointerEvent | FocusEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("focusin", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("focusin", close);
      onActiveChange?.(false);
    };
  }, [open, onActiveChange]);
  function focus() {
    try {
      const stored: unknown = JSON.parse(sessionStorage.getItem(historyKey) ?? "[]");
      if (Array.isArray(stored)) setHistory(stored.filter((item): item is string => typeof item === "string" && item.trim().length > 0 && item.length <= maxKeywordLength).slice(0, 5));
    } catch { /* Storage may be unavailable; search still works. */ }
    setOpen(true);
  }
  function submit(text = value) {
    const keyword = text.trim();
    if (keyword) {
      const next = [keyword, ...history.filter(item => item !== keyword)].slice(0, 5);
      setHistory(next);
      try { sessionStorage.setItem(historyKey, JSON.stringify(next)); } catch { /* Optional local history. */ }
    }
    setValue(keyword); setOpen(false); onSearch(keyword);
  }
  const keyword = value.trim();
  return <form ref={root} className="relative w-[300px]" onSubmit={event => { event.preventDefault(); submit(); }} onKeyDown={event => { if (event.key === "Escape") setOpen(false); }}>
    <BidSearchInput onValueChange={text => { setValue(text); setOpen(true); }} onFocus={focus} onClick={() => setOpen(true)} onClear={() => submit("")} placeholder={placeholder ?? "공고명, 공고번호, 발주기관으로 찾기"} value={value} />
    {open && (keyword
      ? <BidSuggestions key={keyword} keyword={keyword} query={query} items={items} onChoose={submit} />
      : <BidSearchMenu choices={history} recent onChoose={submit} />)}
  </form>;
}
