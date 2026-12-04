"use client";

import { useEffect, useRef, useState } from "react";
import { LimitIcon } from "@/components/icons";
import { SearchInput } from "@/components/ui/input";

const historyKey = "mate-public-bid-search-history";
type BidListSearchProps = {
  readonly initialValue: string;
  readonly onSearch: (query: string) => void;
  readonly placeholder?: string;
  readonly onActiveChange?: (active: boolean) => void;
};

export function BidListSearch({ initialValue, onSearch, placeholder, onActiveChange }: BidListSearchProps) {
  const [value, setValue] = useState(initialValue);
  const [open, setOpen] = useState(false);
  const [history, setHistory] = useState<string[]>([]);
  const root = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) { setOpen(false); onActiveChange?.(false); }
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open, onActiveChange]);
  function focus() {
    try {
      const stored: unknown = JSON.parse(sessionStorage.getItem(historyKey) ?? "[]");
      if (Array.isArray(stored)) setHistory(stored.filter((item): item is string => typeof item === "string" && item.length <= 200).slice(0, 5));
    } catch { /* Storage may be unavailable; search still works. */ }
    setOpen(true); onActiveChange?.(true);
  }
  function submit(query = value) {
    const keyword = query.trim();
    if (keyword) {
      const next = [keyword, ...history.filter(item => item !== keyword)].slice(0, 5);
      setHistory(next);
      try { sessionStorage.setItem(historyKey, JSON.stringify(next)); } catch { /* Optional local history. */ }
    }
    setValue(keyword); setOpen(false); onActiveChange?.(false); onSearch(keyword);
  }
  // Only actual submitted searches are suggested. The API has no autocomplete contract.
  const choices = value.trim() ? history.filter(item => item.includes(value.trim())) : history;
  return <form ref={root} className="relative w-[300px]" onSubmit={event => { event.preventDefault(); submit(); }} onKeyDown={event => { if (event.key === "Escape") { setOpen(false); onActiveChange?.(false); } }}>
    <SearchInput aria-label="입찰공고 검색" className="h-9 w-full focus-within:!border-grayscale-200 [&_input]:text-grayscale-800" onValueChange={text => { setValue(text); setOpen(true); onActiveChange?.(true); }} onFocus={focus} onClear={() => submit("")} placeholder={placeholder ?? "공고명, 공고번호, 발주기관으로 찾기"} value={value} variant="popup" />
    {open && choices.length > 0 ? <div aria-label="최근 검색어" className="absolute top-[calc(100%+10px)] z-30 w-full rounded-lg border border-grayscale-200 bg-white p-[7px] text-sm font-medium leading-5 text-grayscale-800">
      {choices.map(item => <button type="button" key={item} className="flex h-9 w-full items-center gap-2 px-2 text-left hover:bg-grayscale-50" onClick={() => submit(item)}><LimitIcon className="size-4 shrink-0 text-grayscale-500" />{item}</button>)}
    </div> : null}
  </form>;
}
