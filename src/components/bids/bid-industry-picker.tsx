"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";

import { CheckIcon, SearchIcon } from "@/components/icons";
import { IndustryChip } from "@/components/ui/chip";
import { SearchInput } from "@/components/ui/input";
import { loadBidIndustryCategories, type searchBidIndustries } from "@/data/bids/browser-reader";
import type { BidIndustryOption } from "@/data/bids/contracts";
import { industryFilters, type IndustryFilter } from "@/lib/industry-filters";

type Option = Pick<BidIndustryOption, "code" | "name">;
type Props = {
  readonly codes: readonly string[];
  readonly labels: Readonly<Record<string, string>>;
  readonly search: typeof searchBidIndustries;
  readonly onSelect: (option: Option) => void;
  readonly onRemove: (code: string) => void;
};

type Choices<T> = { status: "loading" | "failed" } | { status: "ready"; items: readonly T[] };

export function BidIndustryPicker({ codes, labels, search, onSelect, onRemove }: Props) {
  const inputArea = useRef<HTMLDivElement>(null);
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  // 대분류 미선택과 ‘전체’를 선택해 업종 전체를 조회하는 경우를 구분한다.
  const [category, setCategory] = useState<IndustryFilter>();
  const [categories, setCategories] = useState<Choices<IndustryFilter>>({ status: "loading" });
  const [results, setResults] = useState<Choices<Option>>({ status: "loading" });
  const [active, setActive] = useState(-1);
  const [retry, setRetry] = useState(0);
  const showCategories = !query.trim() && !category;
  const choices = showCategories ? categories : results;
  const items = choices.status === "ready" ? choices.items : [];

  useEffect(() => {
    const abort = new AbortController();
    void loadBidIndustryCategories(abort.signal).then(rows => {
      if (abort.signal.aborted) return;
      setCategories({
        status: "ready",
        items: industryFilters.filter(filter => !filter.categoryCode ||
          rows.some(row => row.displayMode === "VISIBLE" && row.code === filter.categoryCode)),
      });
    }).catch(() => {
      if (!abort.signal.aborted) setCategories({ status: "failed" });
    });
    return () => abort.abort();
  }, [retry]);

  useEffect(() => {
    if (!open || showCategories) return;
    const abort = new AbortController();
    const timer = window.setTimeout(() => {
      void search(query, abort.signal, category?.categoryCode).then(items => {
        if (!abort.signal.aborted) setResults({ status: "ready", items: category ? items.filter(category.matches) : items });
      }).catch(() => {
        if (!abort.signal.aborted) setResults({ status: "failed" });
      });
    }, 250);
    return () => {
      window.clearTimeout(timer);
      abort.abort();
    };
  }, [open, query, category, showCategories, search, retry]);

  function change(value: string, nextCategory?: IndustryFilter) {
    setOpen(true);
    setQuery(value);
    setCategory(nextCategory);
    setActive(-1);
    setResults({ status: "loading" });
  }

  function close() {
    setOpen(false);
    setActive(-1);
  }

  function choose(item: Option | IndustryFilter) {
    if ("matches" in item) {
      change("", item);
      return;
    }
    onSelect(item);
    setQuery("");
    setCategory(undefined);
    close();
    inputArea.current?.querySelector("input")?.blur();
  }

  function focusSearch() {
    inputArea.current?.querySelector("input")?.focus();
  }

  function navigate(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter" && open && items[active]) {
      event.preventDefault();
      choose(items[active]);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      if (!items.length) return;
      const next = event.key === "ArrowDown" ? (active + 1) % items.length : (active <= 0 ? items.length : active) - 1;
      setActive(next);
      document.getElementById(`${listId}-${next}`)?.scrollIntoView?.({ block: "nearest" });
    }
  }

  const placeholder = codes.length > 1 ? "업종 검색..." : "업종 검색";
  return (
    <>
      <div
        ref={inputArea}
        className="group relative h-9"
        onKeyDown={event => {
          if (event.key !== "Escape" || !open || event.nativeEvent.isComposing) return;
          event.preventDefault();
          event.stopPropagation();
          focusSearch();
          close();
        }}
        onBlur={event => {
          if (!event.currentTarget.contains(event.relatedTarget)) close();
        }}
      >
        <SearchInput
          aria-label="업종 검색"
          role="combobox"
          aria-autocomplete="list"
          aria-controls={open ? listId : undefined}
          aria-expanded={open}
          aria-activedescendant={open && items[active] ? `${listId}-${active}` : undefined}
          className="!w-full !border-0 [&>input]:text-sm [&>input]:font-medium [&>input]:leading-5"
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onKeyDown={navigate}
          onValueChange={value => change(value, category)}
          placeholder={placeholder}
          value={query}
          variant="popup"
        />
        {!query && (
          <span aria-hidden className="pointer-events-none absolute inset-y-0 left-3 hidden items-center gap-1 bg-grayscale-50 text-sm font-medium text-grayscale-500 group-focus-within:flex">
            <SearchIcon className="size-4" />{placeholder}
          </span>
        )}
        {open && (
          <div
            className="absolute top-[46px] z-10 w-full rounded-lg border border-grayscale-200 bg-white text-sm font-medium leading-5 text-grayscale-700"
            onMouseDown={event => event.preventDefault()}
          >
            {category && (
              <button type="button" className="w-full px-[15px] pt-3 text-left text-grayscale-600" onClick={() => {
                focusSearch();
                change("");
              }}>
                {category.label} · 대분류 다시 선택
              </button>
            )}
            <div
              id={listId}
              role="listbox"
              aria-label={showCategories ? "업종 대분류" : "업종 검색 결과"}
              aria-busy={choices.status === "loading"}
              className={`overflow-y-auto p-[7px] ${showCategories ? "max-h-[302px]" : "max-h-[322px]"}`}
              onMouseLeave={() => setActive(-1)}
            >
              {items.map((item, index) => {
                const selected = "code" in item && codes.includes(item.code);
                const highlighted = selected || index === active;
                return (
                  <button
                    key={"code" in item ? item.code : item.label}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    id={`${listId}-${index}`}
                    tabIndex={-1}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => choose(item)}
                    className={`flex w-full items-start rounded-lg p-2 text-left ${highlighted ? "bg-primary-100 text-primary-400" : ""}`}
                  >
                    <span className="min-w-0 flex-1 translate-y-px break-words">{"code" in item ? item.name : item.label}</span>
                    {highlighted && <CheckIcon aria-hidden className="mt-0.5 size-4 shrink-0" />}
                  </button>
                );
              })}
            </div>
            {choices.status === "loading" && <p role="status" className="px-4 pb-4">검색 중...</p>}
            {choices.status === "ready" && !items.length && <p role="status" className="px-4 pb-4">검색 결과가 없어요.</p>}
            {choices.status === "failed" && (
              <p role="status" className="px-4 pb-4">
                {showCategories ? "대분류를 불러오지 못했어요. 전체 업종 검색은 사용할 수 있어요." : "업종을 불러오지 못했어요."}
                <button type="button" className="ml-1 underline" onClick={() => {
                  focusSearch();
                  if (showCategories) setCategories({ status: "loading" });
                  else setResults({ status: "loading" });
                  setRetry(count => count + 1);
                }}>다시 시도</button>
              </p>
            )}
          </div>
        )}
      </div>
      {codes.length > 0 && <SelectedIndustries codes={codes} labels={labels} onRemove={onRemove} searchOpen={open} />}
    </>
  );
}

function SelectedIndustries({ codes, labels, onRemove, searchOpen }: Pick<Props, "codes" | "labels" | "onRemove"> & { readonly searchOpen: boolean }) {
  const container = useRef<HTMLDivElement>(null);
  const hovered = useRef<HTMLSpanElement | null>(null);
  const [tip, setTip] = useState<{ name: string; left: number; anchor: { top: number } | { bottom: number } }>();

  function updateTip() {
    const list = container.current;
    if (!list) return;
    const focused = list.querySelector("button:focus")?.parentElement;
    for (const chip of [hovered.current, focused]) {
      const text = chip?.querySelector("span");
      if (!chip || !text || text.scrollWidth <= text.clientWidth) continue;
      const area = list.getBoundingClientRect();
      const item = chip.getBoundingClientRect();
      if (item.bottom <= area.top || item.top >= area.bottom) continue;

      // 목록 아래쪽에서는 말풍선이 초기화와 저장 버튼을 덮지 않도록 위로 연다.
      const anchor = item.top > area.top + area.height / 2
        ? { bottom: area.bottom - item.top + 4 }
        : { top: item.bottom - area.top + 4 };
      setTip({ name: text.textContent, left: item.left - area.left, anchor });
      return;
    }
    setTip(undefined);
  }

  useLayoutEffect(() => {
    if (!container.current?.contains(hovered.current)) hovered.current = null;
    updateTip();
  }, [codes]);

  return (
    <div ref={container} className="relative mt-4">
      <div className="flex max-h-[136px] flex-wrap gap-2 overflow-y-auto" onScroll={updateTip}>
        {codes.map(code => {
          const name = labels[code] ?? `업종 ${code}`;
          return (
            <IndustryChip
              key={code}
              className="max-w-full [&>span]:translate-y-px [&>span]:truncate"
              removeLabel={name + " 삭제"}
              onRemove={() => onRemove(code)}
              onFocus={updateTip}
              onBlur={updateTip}
              onMouseEnter={event => { hovered.current = event.currentTarget; updateTip(); }}
              onMouseLeave={() => { hovered.current = null; updateTip(); }}
            >
              {name}
            </IndustryChip>
          );
        })}
      </div>
      {!searchOpen && tip && (
        <span role="tooltip" style={{ ...tip.anchor, left: tip.left }}
          className="pointer-events-none absolute z-10 w-max max-w-[min(432px,calc(100vw-48px))] break-words rounded-lg border border-grayscale-200 bg-white px-[5px] pt-1.5 pb-1 text-xs font-medium leading-[17px] text-grayscale-700">
          {tip.name}
        </span>
      )}
    </div>
  );
}
