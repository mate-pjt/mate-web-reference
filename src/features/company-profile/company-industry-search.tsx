"use client";

import { useId, useState, type KeyboardEvent } from "react";

import { CheckIcon, SearchIcon } from "@/components/icons";
import { SearchInput } from "@/components/ui/input";
import type { IndustrySearchItemResponse } from "@/data/company-onboarding/api-types";
import type { CompanyPrimaryIndustry } from "@/data/company-profile/api-types";

type Industry = CompanyPrimaryIndustry & Partial<Pick<IndustrySearchItemResponse, "categoryCodes">>;
export type IndustrySearch = (keyword: string) => Promise<readonly Industry[]>;

type Filter = { label: string; matches: (item: Industry) => boolean };

function inCategory(item: Industry, code: string) {
  return item.categoryCodes?.includes(code) ?? false;
}

// 서버가 한 분류로 제공하는 업종은 해당 묶음 안에서만 이름으로 좁힌다.
const groups: Filter[] = [
  { label: "종합", matches: item => inCategory(item, "GENERAL_CONSTRUCTION") },
  { label: "전문", matches: item => inCategory(item, "SPECIALTY_CONSTRUCTION") },
  ...["전기", "통신", "소방"].map(label => ({
    label, matches: (item: Industry) => inCategory(item, "ELECTRIC_COMM_FIRE") && item.name.includes(label),
  })),
  { label: "문화재", matches: item => inCategory(item, "FOREST_LANDSCAPE_HERITAGE") && item.name.includes("문화재") },
];
const all: Filter = { label: "전체", matches: () => true };
const filters: Filter[] = [all, ...groups, { label: "기타", matches: item => !groups.some(group => group.matches(item)) }];

type SearchState = {
  keyword: string;
  filter: Filter;
  panel: { status: "idle" | "loading" | "failed" }
    | { status: "menu"; active: number }
    | { status: "results"; items: readonly Industry[] };
};

const initial: SearchState = { keyword: "", filter: all, panel: { status: "idle" } };

export function CompanyIndustrySearch({ industries, onSearch, onAdd }: {
  readonly industries: readonly CompanyPrimaryIndustry[];
  readonly onSearch?: IndustrySearch;
  readonly onAdd: (industry: CompanyPrimaryIndustry) => void;
}) {
  const listId = useId();
  const [state, setState] = useState(initial);
  const { keyword, filter, panel } = state;
  const open = panel.status === "menu";

  async function search(selection: Filter) {
    if (!onSearch) return;
    const request: SearchState = { keyword, filter: selection, panel: { status: "loading" } };
    setState(request);
    try {
      const items = (await onSearch(keyword.trim())).filter(selection.matches);
      // 입력이나 선택을 바꾸기 전에 보낸 요청의 결과는 버린다.
      setState(current => current === request ? { ...request, panel: { status: "results", items } } : current);
    } catch {
      setState(current => current === request ? { ...request, panel: { status: "failed" } } : current);
    }
  }

  function showMenu() {
    setState(current => current.keyword.trim() ? current : {
      ...current, panel: { status: "menu", active: filters.indexOf(current.filter) },
    });
  }

  function closeMenu() {
    if (open) setState({ ...state, panel: { status: "idle" } });
  }

  function navigate(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      closeMenu();
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (event.repeat || panel.status === "loading") return;
      if (open) void search(filters[panel.active]);
      else if (keyword.trim()) void search(all);
      else showMenu();
    } else if (!keyword.trim() && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
      event.preventDefault();
      const index = open ? panel.active : filters.indexOf(filter);
      const active = (index + (event.key === "ArrowDown" ? 1 : -1) + filters.length) % filters.length;
      setState({ ...state, panel: { status: "menu", active } });
      document.getElementById(`${listId}-${active}`)?.scrollIntoView?.({ block: "nearest" });
    }
  }

  return <div>
    <div className="relative">
      <SearchInput aria-label="주력업종 검색" disabled={!onSearch} showSearchIcon={false}
        role="combobox" aria-expanded={open} aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? `${listId}-${panel.active}` : undefined}
        className="h-[50px]! w-full! rounded-xl! border-transparent pl-[39px]! focus-within:border-primary-400 [&>input]:text-base [&>input]:font-medium"
        placeholder="업종을 검색하고 추가해요." value={keyword}
        onFocus={showMenu} onClick={showMenu} onBlur={closeMenu} onKeyDown={navigate}
        onValueChange={value => setState({
          ...initial, keyword: value,
          panel: value.trim() ? { status: "idle" } : { status: "menu", active: 0 },
        })} />
      <button type="button" className="absolute inset-y-0 left-0 flex w-10 items-center justify-end pr-1 text-grayscale-500 enabled:text-primary-400"
        aria-label="검색" disabled={!keyword.trim() || !onSearch || panel.status === "loading"} onClick={() => void search(all)}>
        <SearchIcon className="size-5" />
      </button>
      {open && <div id={listId} role="listbox" aria-label="업종 대분류"
        className="absolute top-full z-10 mt-2 w-full rounded-lg border border-grayscale-200 bg-white p-[7px] text-sm font-medium leading-5 text-grayscale-700"
        onMouseDown={event => event.preventDefault()}>
        {filters.map((option, index) => {
          const selected = filter === option;
          return <button key={option.label} id={`${listId}-${index}`} type="button" tabIndex={-1} role="option"
            aria-selected={selected} onClick={() => void search(option)}
            className={`flex h-9 w-full items-center justify-between rounded-lg p-2 ${selected ? "bg-primary-100 text-primary-400" : index === panel.active ? "bg-grayscale-100" : "hover:bg-grayscale-50"}`}>
            {option.label}
            {selected && <CheckIcon aria-hidden className="size-4" />}
          </button>;
        })}
      </div>}
    </div>
    {panel.status === "loading" && <p role="status" className="mt-2 text-sm">검색 중…</p>}
    {panel.status === "failed" && <p role="alert" className="mt-2 text-sm text-danger">
      업종을 검색하지 못했어요. <button type="button" className="underline" onClick={() => void search(filter)}>다시 시도</button>
    </p>}
    {panel.status === "results" && <ul aria-label="업종 검색 결과" className="mt-2 max-h-48 overflow-y-auto rounded-lg border border-grayscale-200">
      {panel.items.length ? panel.items.map(item => {
        const added = industries.some(i => i.code === item.code);
        return <li key={item.code} className="flex items-center justify-between gap-3 border-b border-grayscale-100 px-3 py-2 text-sm last:border-b-0">
          <span>{item.name} ({item.code})</span>
          <button type="button" disabled={added} className="rounded-md border border-grayscale-200 px-3 py-1 disabled:text-grayscale-400"
            onClick={() => { onAdd(item); setState(initial); }}>{added ? "추가됨" : `${item.name} 추가`}</button>
        </li>;
      }) : <li className="px-3 py-2 text-sm text-grayscale-500">검색 결과가 없어요.</li>}
    </ul>}
  </div>;
}
