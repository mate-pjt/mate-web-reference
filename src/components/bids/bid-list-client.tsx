"use client";

import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useRouter } from "@/lib/fixture-aware-router";

import { Select } from "@/components/ui/select";
import {
  personalBidNoticeFilterFields,
  type BidRegionOption,
  type PersonalBidNoticeFilterValues,
  type PublicBidListQuery,
  type PublicBidListResult,
  type PublicBidListUrlState,
} from "@/data/bids/contracts";
import {
  canShowCompanyFilterImport,
  type PersonalBidFilterControllerState,
} from "@/features/bids/personal-filter-controller";
import { resolveBidFilterInteraction } from "@/features/bids/bid-filter-interaction";
import {
  emptyExplicitPersonalBidNoticeFilter,
  defaultPublicBidListSort,
  mergePersonalFilter,
  readPublicBidListUrlState,
  serializePublicBidListUrlState,
} from "@/features/bids/personal-filter-state";
import { usePersonalBidFilter } from "@/features/bids/use-personal-bid-filter";
import { useNoticeAnalyses } from "@/features/bid-analysis/use-notice-analyses";
import { buildPublicBidListQuery } from "@/features/bids/personal-filter-state";
import { serializePublicBidListQuery } from "@/data/bids/query";

import { BidFilterToolbar } from "./bid-filter-toolbar";
import { BidListEmpty } from "./bid-list-empty";
import { BidListSearch, shouldDimBidFilters } from "./bid-list-search";
import { publicBidViewCopy } from "./bid-list-presentation";
import { BidListTable } from "./bid-list-table";
import { BidViewSelector } from "./bid-view-selector";

const pageSizeOptions = [
  { label: "10개씩 표시", value: "10" },
  { label: "20개씩 표시", value: "20" },
  { label: "30개씩 표시", value: "30" },
] as const;

type BidListClientProps = {
  readonly initialQuery: PublicBidListQuery;
  readonly initialResult: PublicBidListResult;
  readonly initialUrlState: PublicBidListUrlState;
  readonly regionError: boolean;
  readonly regions: readonly BidRegionOption[];
};

export function BidListClient({
  initialQuery,
  initialResult,
  initialUrlState,
  regionError,
  regions,
}: BidListClientProps) {
  const [searchActive, setSearchActive] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const currentSearch = searchParams.toString();
  const matched = searchParams.get("matched") === "1";
  const [importedFilter, setImportedFilter] = useState<string>();
  const { controller, state } = usePersonalBidFilter({
    currentSearch,
    initialQuery,
    initialResult,
    initialUrlState,
  });
  const filter = mergePersonalFilter(
    state.urlState.explicitFilter,
    state.committed,
  );
  const copy = publicBidViewCopy(state.urlState.view);
  const listHref = hrefFor(pathname, state.listUrlState, matched);
  const interaction = resolveBidFilterInteraction(state);
  const totalPages = Math.max(1, state.listResult.totalPages);
  // AI 투찰가는 목록이 나온 뒤에 따로 읽는다. 실패해도 목록은 그대로 두고 값만 비운다.
  const signedIn = state.sessionStatus === "authenticated";
  const forecasts = useNoticeAnalyses(state.listResult, [...new Set(state.listResult.items.map((bid) => bid.id))]);

  // 브라우저 뒤로가기·앞으로가기로 URL이 바뀌면 같은 controller가 최신 요청만 반영한다.
  useEffect(() => {
    const next = readPublicBidListUrlState(
      new URLSearchParams(currentSearch),
    );
    void controller.setUrlState(next);
  }, [controller, currentSearch]);

  async function navigate(next: PublicBidListUrlState, nextMatched = matched) {
    try { serializePublicBidListQuery(buildPublicBidListQuery(next, state.committed)); }
    catch { await controller.setUrlState(next); return; }
    window.history.pushState(null, "", hrefFor(pathname, next, nextMatched));
    await controller.setUrlState(next);
  }

  function updateUrl(
    updates: Partial<Pick<PublicBidListUrlState, "view" | "sort" | "keyword" | "page" | "size">>,
    nextMatched = matched,
  ) {
    return navigate({ ...state.urlState, ...updates }, nextMatched);
  }

  async function saveFilter(draft: PersonalBidNoticeFilterValues) {
    if (interaction.persistsPersonalFilter) {
      const succeeded = await controller.save(draft);
      if (succeeded) replaceUrl(pathname, controller.getState().urlState);
      return succeeded;
    }
    await navigate({
      ...state.urlState,
      page: 1,
      explicitFilter: {
        fields: personalBidNoticeFilterFields,
        filter: draft,
      },
    });
    return true;
  }

  async function resetFilter(clearKeyword = false) {
    if (interaction.persistsPersonalFilter) {
      const succeeded = await controller.reset(clearKeyword);
      if (succeeded) {
        const current = controller.getState().urlState;
        if (current.successfulBidAmountMin !== undefined || current.successfulBidAmountMax !== undefined) {
          await navigate({ ...current, successfulBidAmountMin: undefined, successfulBidAmountMax: undefined });
        } else replaceUrl(pathname, current);
      }
      return;
    }
    await navigate({
      ...state.urlState,
      successfulBidAmountMin: undefined,
      successfulBidAmountMax: undefined,
      keyword: clearKeyword ? undefined : state.urlState.keyword,
      page: 1,
      explicitFilter: {
        fields: personalBidNoticeFilterFields,
        filter: emptyExplicitPersonalBidNoticeFilter().filter,
      },
    });
  }

  const statusMessage = operationLabel(state.pendingOperation) ??
    (state.listStatus === "loading"
      ? "공고 목록을 새 조건으로 불러오고 있어요."
      : undefined);
  const errorMessage = personalErrorMessage(state) ??
    (regionError
      ? "지역 목록을 불러오지 못해 지역 필터를 사용할 수 없어요."
      : undefined);

  return (
    <div className="w-full bg-white px-[30px] pb-[30px] pt-[30px]">
      <section className="w-full">
        <div className="p-2">
          <BidViewSelector
            matched={matched}
            onMatchedSelect={() => {
              if (state.sessionStatus !== "authenticated") { router.push("/auth?returnTo=" + encodeURIComponent("/bids?matched=1")); return; }
              void navigate({ ...state.urlState, view: "ALL", sort: defaultPublicBidListSort("ALL"), keyword: undefined, page: 1, explicitFilter: emptyExplicitPersonalBidNoticeFilter() }, true);
            }}
            onValueChange={(view) => void updateUrl({
              view,
              sort: defaultPublicBidListSort(view),
              page: 1,
            }, false)}
            value={state.urlState.view}
          />
          <p className="mt-[10px] text-lg font-medium leading-[25px] text-grayscale-600">
            전국의 모든 입찰공고를 한눈에, 사장님께 꼭 필요한 정보만 골라 정리했어요!
          </p>
        </div>

        <div className={`mt-4 min-h-[38px] ${matched ? "invisible" : ""}`}>
          <BidFilterToolbar
            canImportCompany={canShowCompanyFilterImport(state) && importedFilter !== JSON.stringify(filter)}
            dimmed={shouldDimBidFilters({
              view: state.listView,
              searchActive,
              hasSearchResults: Boolean(state.listUrlState.keyword) && state.listResult.items.length > 0,
            })}
            disabled={interaction.inputDisabled}
            errorMessage={errorMessage}
            filter={filter}
            onImportCompany={async () => {
              const succeeded = await controller.importCompany();
              if (succeeded) { const latest = controller.getState(); setImportedFilter(JSON.stringify(mergePersonalFilter(latest.urlState.explicitFilter, latest.committed))); replaceUrl(pathname, latest.urlState); }
            }}
            onResetAll={resetFilter}
            onSave={saveFilter}
            resultAmountMin={state.urlState.successfulBidAmountMin}
            resultAmountMax={state.urlState.successfulBidAmountMax}
            onSaveResultAmount={async (min, max) => { await navigate({ ...state.urlState, successfulBidAmountMin: min ?? undefined, successfulBidAmountMax: max ?? undefined, page: 1 }); return true; }}
            pendingLabel={statusMessage}
            persistsPersonalFilter={interaction.persistsPersonalFilter}
            regions={regions}
            view={state.urlState.view}
          />
        </div>

        {state.sessionStatus === "authenticated" && state.personalStatus === "error" && (
          <div className="mt-4 flex items-center justify-between rounded-[10px] bg-red-50 px-4 py-3 text-red-600 type-body-7" role="alert">
            <span>개인 필터를 불러오지 못했어요. 공개 목록은 계속 볼 수 있어요.</span>
            <button
              className="font-semibold underline"
              onClick={() => void controller.retryPersonalFilter()}
              type="button"
            >
              다시 시도
            </button>
          </div>
        )}

        <div className={`mt-[30px] flex flex-wrap items-center justify-end gap-2 ${matched ? "invisible" : ""}`}>
          <BidListSearch
            query={state.effectiveQuery}
            items={state.listStatus === "ready" ? state.listResult.items : []}
            onActiveChange={setSearchActive}
            initialValue={state.urlState.keyword ?? ""}
            key={state.urlState.keyword ?? ""}
            onSearch={(keyword) => void updateUrl({
              keyword: keyword || undefined,
              page: 1,
            })}
            placeholder={copy.searchPlaceholder}
          />
          <Select
            className={searchActive ? "opacity-40" : ""}
            align="right"
            ariaLabel="페이지당 공고 수"
            closeOnFocusOutside
            boxClassName="w-[107px] justify-between"
            disabled={state.listResult.totalCount <= 10}
            menuClassName="w-[132px]"
            onValueChange={(value) => void updateUrl({
              page: 1,
              size: Number(value) as PublicBidListUrlState["size"],
            })}
            options={pageSizeOptions}
            size="xs"
            value={String(state.urlState.size)}
          />
        </div>

        {state.listStatus === "error" && (
          <div className="mt-4 flex items-center justify-between rounded-[10px] bg-red-50 px-4 py-3 text-red-600 type-body-7" role="alert">
            <span>공고 목록을 불러오지 못했어요. 기존 결과는 그대로 유지했어요.</span>
            <button
              className="font-semibold underline"
              onClick={() => void controller.retryList()}
              type="button"
            >
              다시 시도
            </button>
          </div>
        )}
        {forecasts.failed && (
          <div className="mt-4 flex items-center justify-between rounded-[10px] bg-red-50 px-4 py-3 text-red-600 type-body-7" role="alert">
            <span>AI 투찰가를 불러오지 못했어요. 공고 목록은 그대로 볼 수 있어요.</span>
            <button className="font-semibold underline" onClick={forecasts.retry} type="button">다시 시도</button>
          </div>
        )}

        <div
          aria-busy={state.listStatus === "loading"}
          className={`mt-6 transition-opacity ${searchActive ? "opacity-40" : state.listStatus === "loading" ? "opacity-60" : "opacity-100"}`}
        >
          {matched && state.sessionStatus !== "authenticated" ? (
            <div className="min-h-[600px] py-40 text-center">
              {state.sessionStatus === "loading" ? <p role="status">로그인 상태를 확인하고 있어요.</p> : <><p className="mb-4 text-lg font-bold">로그인하고 맞춤 입찰공고를 확인해 보세요.</p><button type="button" className="rounded-xl bg-primary-400 px-6 py-3 font-semibold text-white" onClick={() => router.push("/auth?returnTo=" + encodeURIComponent("/bids?matched=1"))}>로그인하기</button></>}
            </div>
          ) : matched && (!state.committed || state.personalStatus === "error") ? (
            <div className="min-h-[600px] py-40 text-center" role="status">{state.personalStatus === "error" ? "맞춤 필터를 불러온 뒤 공고를 확인할 수 있어요." : "내 맞춤 필터를 불러오고 있어요."}</div>
          ) : state.listResult.items.length > 0 ? (
            <BidListTable
              analyses={signedIn ? forecasts.analyses : undefined}
              bids={state.listResult.items}
              plainFirstRow={state.listView === "RESULT" && (searchActive || Boolean(state.listUrlState.keyword))}
              listHref={listHref}
              onPageChange={(page) => void updateUrl({ page })}
              onReset={() => void resetFilter(true)}
              resetDisabled={interaction.inputDisabled}
              page={state.listResult.page}
              totalPages={totalPages}
              totalResults={state.listResult.totalCount}
              view={state.listView}
              showPagination={totalPages > 1}
            />
          ) : (
            <BidListEmpty />
          )}
        </div>
      </section>
    </div>
  );
}

function hrefFor(pathname: string, state: PublicBidListUrlState, matched = false): string {
  const values = serializePublicBidListUrlState(state);
  if (matched) values.set("matched", "1");
  if (pathname.startsWith("/preview/live/") && typeof window !== "undefined") {
    const scenario = new URLSearchParams(window.location.search).get("state");
    if (scenario) values.set("state", scenario);
  }
  const params = values.toString();
  return params ? `${pathname}?${params}` : pathname;
}

function replaceUrl(pathname: string, state: PublicBidListUrlState) {
  const next = hrefFor(pathname, state, new URLSearchParams(window.location.search).get("matched") === "1");
  const current = `${window.location.pathname}${window.location.search}`;
  if (current !== next) window.history.replaceState(null, "", next);
}

function operationLabel(operation: "save" | "reset" | "import-company" | null) {
  if (operation === "save") return "개인 필터를 저장하고 있어요.";
  if (operation === "reset") return "개인 필터를 초기화하고 있어요.";
  if (operation === "import-company") return "회사 정보로 필터를 만들고 있어요.";
  return undefined;
}

function personalErrorMessage(state: PersonalBidFilterControllerState) {
  if (state.conflict) {
    return "다른 곳에서 필터가 먼저 변경됐어요. 최신 저장값을 불러왔고, 방금 입력한 값은 자동 저장하지 않았어요.";
  }
  if (
    state.pendingOperation === null &&
    state.personalError &&
    state.personalStatus !== "error"
  ) {
    return "필터 변경을 저장하지 못했어요.";
  }
  return undefined;
}
