"use client";

import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";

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

import { BidFilterToolbar } from "./bid-filter-toolbar";
import { BidListEmpty } from "./bid-list-empty";
import { BidListSearch } from "./bid-list-search";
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
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentSearch = searchParams.toString();
  const { controller, state } = usePersonalBidFilter({
    initialQuery,
    initialResult,
    initialUrlState,
  });
  const filter = mergePersonalFilter(
    state.urlState.explicitFilter,
    state.committed,
  );
  const copy = publicBidViewCopy(state.urlState.view);
  const listHref = hrefFor(pathname, state.listUrlState);
  const interaction = resolveBidFilterInteraction(state);
  const totalPages = Math.max(1, state.listResult.totalPages);

  // 브라우저 뒤로가기·앞으로가기로 URL이 바뀌면 같은 controller가 최신 요청만 반영한다.
  useEffect(() => {
    const next = readPublicBidListUrlState(
      new URLSearchParams(currentSearch),
    );
    void controller.setUrlState(next);
  }, [controller, currentSearch]);

  async function navigate(next: PublicBidListUrlState) {
    window.history.pushState(null, "", hrefFor(pathname, next));
    await controller.setUrlState(next);
  }

  function updateUrl(
    updates: Partial<Pick<PublicBidListUrlState, "view" | "sort" | "keyword" | "page" | "size">>,
  ) {
    return navigate({ ...state.urlState, ...updates });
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
      if (succeeded) replaceUrl(pathname, controller.getState().urlState);
      return;
    }
    await navigate({
      ...state.urlState,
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
            onValueChange={(view) => void updateUrl({
              view,
              sort: defaultPublicBidListSort(view),
              page: 1,
            })}
            value={state.urlState.view}
          />
          <p className="mt-2 text-grayscale-600 type-heading-10">
            {copy.description}
          </p>
        </div>

        <div className="mt-[18px]">
          <BidFilterToolbar
            canImportCompany={canShowCompanyFilterImport(state)}
            disabled={interaction.inputDisabled}
            errorMessage={errorMessage}
            filter={filter}
            onImportCompany={async () => {
              const succeeded = await controller.importCompany();
              if (succeeded) replaceUrl(pathname, controller.getState().urlState);
            }}
            onResetAll={resetFilter}
            onSave={saveFilter}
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

        <div className="mt-8 flex flex-wrap items-center justify-end gap-2">
          <BidListSearch
            initialValue={state.urlState.keyword ?? ""}
            key={state.urlState.keyword ?? ""}
            onSearch={(keyword) => void updateUrl({
              keyword: keyword || undefined,
              page: 1,
            })}
            placeholder={copy.searchPlaceholder}
          />
          <Select
            align="right"
            ariaLabel="페이지당 공고 수"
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

        <div
          aria-busy={state.listStatus === "loading"}
          className={`mt-6 transition-opacity ${state.listStatus === "loading" ? "opacity-60" : "opacity-100"}`}
        >
          {state.listResult.items.length > 0 ? (
            <BidListTable
              bids={state.listResult.items}
              listHref={listHref}
              onPageChange={(page) => void updateUrl({ page })}
              onReset={() => void resetFilter(true)}
              page={state.listResult.page}
              totalPages={totalPages}
              totalResults={state.listResult.totalCount}
              view={state.listView}
            />
          ) : (
            <BidListEmpty />
          )}
        </div>
      </section>
    </div>
  );
}

function hrefFor(pathname: string, state: PublicBidListUrlState): string {
  const params = serializePublicBidListUrlState(state).toString();
  return params ? `${pathname}?${params}` : pathname;
}

function replaceUrl(pathname: string, state: PublicBidListUrlState) {
  const next = hrefFor(pathname, state);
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
