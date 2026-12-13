"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import Image from "@/components/ui/figma-image";
import { DateField } from "@/components/ui/date-field";
import { DownArrowIcon, CheckIcon, InfoIcon, ResetIcon } from "@/components/icons";
import { SearchInput } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { BidApiError } from "@/data/bids/api-client";
import { contractMethodsForView, contractOptionsForView } from "@/data/bids/contract-methods";
import { validateBidFilter } from "@/data/bids/filter-validation";
import { searchBidIndustries, loadBidIndustryCategories, type BidIndustryCategory } from "@/data/bids/browser-reader";
import type {
  BidIndustryOption,
  BidRegionOption,
  PersonalBidNoticeFilterValues,
  PublicBidListView,
  PublicBidType,
  PublicContractMethod,
} from "@/data/bids/contracts";

type FilterKey =
  | "bidTypes"
  | "region"
  | "industryCodes"
  | "contractMethods"
  | "date"
  | "amount";

type BidFilterToolbarProps = {
  readonly canImportCompany: boolean;
  readonly disabled: boolean;
  readonly errorMessage?: string;
  readonly filter: PersonalBidNoticeFilterValues;
  readonly onImportCompany: () => Promise<void>;
  readonly onResetAll: () => Promise<void>;
  readonly onSave: (filter: PersonalBidNoticeFilterValues) => Promise<boolean>;
  readonly pendingLabel?: string;
  readonly persistsPersonalFilter: boolean;
  readonly regions: readonly BidRegionOption[];
  readonly view: PublicBidListView;
  readonly industrySearch?: typeof searchBidIndustries;
  readonly resultAmountMin?: number;
  readonly resultAmountMax?: number;
  readonly onSaveResultAmount?: (min: number | null, max: number | null) => Promise<boolean>;
};

const bidTypeOptions: readonly {
  readonly label: string;
  readonly value: PublicBidType;
}[] = [
  { value: "CONSTRUCTION", label: "공사" },
  { value: "SERVICE", label: "용역" },
  { value: "GOODS", label: "물품" },
];

const dateTypeOptions = [
  { value: "BID_BEGIN", label: "입찰개시일" },
  { value: "PARTICIPATION_DEADLINE", label: "참가마감" },
  { value: "BID_CLOSE", label: "입찰마감" },
] as const;

const amountTypeOptions = [
  { value: "ESTIMATED_PRICE", label: "추정가격" },
  { value: "BASE_PRICE", label: "기초금액" },
] as const;

const amountPresetOptions = [
  { label: "~ 1억 원 미만", min: null, max: 99_999_999 },
  { label: "1억 원 ~ 5억 원", min: 100_000_000, max: 499_999_999 },
  { label: "5억  원 ~ 10억  원", min: 500_000_000, max: 999_999_999 },
  { label: "10억원 ~ 50억  원", min: 1_000_000_000, max: 4_999_999_999 },
  { label: "50억  원 이상", min: 5_000_000_000, max: null },
] as const;

export function BidFilterToolbar({
  canImportCompany,
  disabled,
  errorMessage,
  filter,
  onImportCompany,
  onResetAll,
  onSave,
  pendingLabel,
  persistsPersonalFilter,
  regions,
  view,
  industrySearch = searchBidIndustries,
  resultAmountMin,
  resultAmountMax,
  onSaveResultAmount,
}: BidFilterToolbarProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [openFilter, setOpenFilter] = useState<FilterKey>();
  const [draft, setDraft] = useState(filter);
  const [amountCleared, setAmountCleared] = useState(false);
  // 최초 표시와 저장한 제한 해제는 모두 빈 범위다. 일반 금액과 낙찰금액은 따로 기억한다.
  const savedAmountCleared = useRef({ personal: false, result: false });
  const amountScope = view === "RESULT" ? "result" : "personal";
  const [industryQuery, setIndustryQuery] = useState("");
  const [industryFocused, setIndustryFocused] = useState(false);
  const [industryOptions, setIndustryOptions] = useState<readonly BidIndustryOption[]>([]);
  const [industryLabels, setIndustryLabels] = useState<Record<string, string>>({});
  const [industryLoading, setIndustryLoading] = useState(false);
  const [industryError, setIndustryError] = useState(false);
  const [validationError, setValidationError] = useState("");
  const [industryCategory, setIndustryCategory] = useState("");
  const [industryCategories, setIndustryCategories] = useState<readonly BidIndustryCategory[]>([]);
  const [categoryError, setCategoryError] = useState(false);
  const [industryAttempt, setIndustryAttempt] = useState(0);
  const committedIndustryCodes = filter.industryCodes.join(",");
  useEffect(() => {
    if (!committedIndustryCodes) return;
    const controller = new AbortController();
    // The metadata endpoint returns all active industries without a keyword.
    // Saved filters contain codes, so resolve names before the popup is opened.
    void industrySearch("", controller.signal).then(options => {
      if (!controller.signal.aborted) setIndustryLabels(current => ({
        ...current,
        ...Object.fromEntries(options.map(option => [option.code, option.name])),
      }));
    }).catch(() => { /* Keep the selected codes visible if metadata is unavailable. */ });
    return () => controller.abort();
  }, [committedIndustryCodes, industrySearch]);
  useEffect(() => {
    if (openFilter !== "industryCodes") return;
    const controller = new AbortController();
    void loadBidIndustryCategories(controller.signal).then(rows => {
      if (!controller.signal.aborted) { setIndustryCategories(rows.filter(row => row.displayMode === "VISIBLE")); setCategoryError(false); }
    }).catch(() => { if (!controller.signal.aborted) setCategoryError(true); });
    return () => controller.abort();
  }, [openFilter, industryAttempt]);

  useEffect(() => {
    if (!openFilter) return;
    function closeOnPointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) {
        setOpenFilter(undefined);
      }
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setOpenFilter(undefined);
    }
    document.addEventListener("pointerdown", closeOnPointerDown);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnPointerDown);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [openFilter]);

  useEffect(() => {
    if (openFilter !== "industryCodes") return;
    const abort = new AbortController();
    const timer = window.setTimeout(() => {
      setIndustryLoading(true);
      setIndustryError(false);
      void industrySearch(industryQuery, abort.signal, industryCategory || undefined)
        .then((options) => {
          if (abort.signal.aborted) return;
          setIndustryOptions(options);
          setIndustryLabels((current) => ({
            ...current,
            ...Object.fromEntries(options.map((option) => [option.code, option.name])),
          }));
        })
        .catch((error: unknown) => {
          if (!isAbort(error)) {
            setIndustryError(true);
          }
        })
        .finally(() => {
          if (!abort.signal.aborted) setIndustryLoading(false);
        });
    }, 250);
    return () => {
      window.clearTimeout(timer);
      abort.abort();
    };
  }, [industryQuery, openFilter, industrySearch, industryCategory, industryAttempt]);

  const regionByCode = useMemo(
    () => new Map(regions.map((region) => [region.code, region])),
    [regions],
  );
  const selectedRegion = draft.regionCodes[0]
    ? regionByCode.get(draft.regionCodes[0])
    : undefined;
  const selectedProvince = selectedRegion?.parentCode ? regionByCode.get(selectedRegion.parentCode) : selectedRegion;
  const currentRegion = filter.regionCodes[0]
    ? regionByCode.get(filter.regionCodes[0])
    : undefined;
  // The source's initial construction selection is the default list state.
  // Keep reset available once the user applies any additional condition.
  const contractOptions = contractOptionsForView(view);
  const appliedMethods = contractMethodsForView(view, filter.contractMethods);
  const draftMethods = contractMethodsForView(view, draft.contractMethods);
  const hasResettableFilter = filter.bidTypes.some(type => type !== "CONSTRUCTION") ||
    filter.regionCodes.length > 0 || filter.industryCodes.length > 0 ||
    appliedMethods.length > 0 || filter.regionOnly || filter.jointContract !== "ALL" ||
    filter.dateType !== null || filter.dateFrom !== null || filter.dateTo !== null ||
    filter.amountMin !== null || filter.amountMax !== null ||
    (view === "RESULT" && (resultAmountMin !== undefined || resultAmountMax !== undefined));
  const resultAmountOpen = view === "RESULT" && openFilter === "amount";
  const filterToSave = normalizeAmount(openFilter, draft);
  const draftChanged = resultAmountOpen
    ? draft.amountMin !== (resultAmountMin ?? null) || draft.amountMax !== (resultAmountMax ?? null)
    : JSON.stringify(filterToSave) !== JSON.stringify(normalizeAmount(openFilter, filter));
  const actionState = {
    saveDescription: persistsPersonalFilter && !(resultAmountOpen && onSaveResultAmount)
      ? "개인 필터에 저장합니다."
      : "현재 주소에만 조건을 반영합니다.",
    saveDisabled: disabled || (!draftChanged && !validateBidFilter(filterToSave)),
    resetDisabled: disabled || (!draftChanged && !(resultAmountOpen ? resultAmountMin !== undefined || resultAmountMax !== undefined : hasResettableGroup(openFilter, { ...draft, contractMethods: draftMethods }))),
  };

  function editAmount(
    amountMin: number | null,
    amountMax: number | null,
    amountType: PersonalBidNoticeFilterValues["amountType"] = draft.amountType ?? "ESTIMATED_PRICE",
  ) {
    setAmountCleared(amountMin === null && amountMax === null);
    setDraft({ ...draft, amountType, amountMin, amountMax });
  }

  function open(name?: FilterKey) {
    if (disabled) return;
    if (name) {
      const next: PersonalBidNoticeFilterValues = name === "amount" && view === "RESULT"
        ? { ...cloneFilter(filter), amountType: "BASE_PRICE", amountMin: resultAmountMin ?? null, amountMax: resultAmountMax ?? null }
        : cloneFilter(filter);
      if (name === "amount") setAmountCleared(savedAmountCleared.current[amountScope] && next.amountMin === null && next.amountMax === null);
      setDraft(next);
    }
    setValidationError("");
    setIndustryQuery("");
    setIndustryFocused(false);
    setIndustryOptions([]);
    setIndustryLoading(false);
    setIndustryError(false);
    setOpenFilter(name);
  }

  function changeContractMethod(value: string) {
    const next = value === "ALL"
      ? draft.contractMethods.filter(method => !draftMethods.includes(method))
      : toggleSelected(draft.contractMethods, value as PublicContractMethod);
    // 같은 항목을 다시 골랐다면 저장된 순서까지 복원한다.
    const unchanged = next.length === filter.contractMethods.length &&
      next.every(method => filter.contractMethods.includes(method));
    setDraft({ ...draft, contractMethods: unchanged ? filter.contractMethods : next });
  }

  function updateIndustryQuery(value: string) {
    setIndustryQuery(value);
    if (value.trim()) return;
    setIndustryOptions([]);
    setIndustryLoading(false);
    setIndustryError(false);
  }

  async function save() {
    if (actionState.saveDisabled) return;
    const validation = validateBidFilter(filterToSave);
    if (validation) { setValidationError(validation); return; }
    setValidationError("");
    try {
      const saved = resultAmountOpen && onSaveResultAmount ? await onSaveResultAmount(draft.amountMin, draft.amountMax) : await onSave(filterToSave);
      if (!saved) return;
      if (openFilter === "amount") savedAmountCleared.current[amountScope] = amountCleared;
      setOpenFilter(undefined);
    } catch { setValidationError("조건을 적용하지 못했어요. 입력값을 확인하고 다시 시도해 주세요."); }
  }

  return (
    <div ref={rootRef}>
      <div className="flex flex-wrap items-center gap-2">
        {canImportCompany && (
          <button
            className="relative mr-[9px] flex h-9 w-[98px] items-center justify-center gap-1 rounded-lg bg-[#222529] text-base font-semibold leading-[22px] text-white disabled:cursor-not-allowed disabled:opacity-40"
            title="회사 정보로 필터 가져오기"
            disabled={disabled}
            onClick={() => void onImportCompany()}
            type="button"
          >
            <Image src="/icon/figma/fit.png" width={16} height={16} alt="" unoptimized /><span className="min-w-[46px]">내 맞춤</span>
            <span aria-hidden className="pointer-events-none absolute -right-[9px] top-3 h-3 w-px bg-grayscale-200" />
          </button>
        )}
        <FilterSlot
          active={filter.bidTypes.length > 0}
          disabled={disabled}
          label={summarizeValues(filter.bidTypes, bidTypeOptions, "공고 유형")}
          name="bidTypes"
          onOpen={open}
          open={openFilter}
        >
          <ChoicePanel
            {...actionState}
            options={bidTypeOptions}
            selected={draft.bidTypes}
            onChange={(value) => setDraft({
              ...draft,
              bidTypes: toggleSelected(draft.bidTypes, value as PublicBidType),
            })}
            onReset={() => setDraft({ ...draft, bidTypes: [] })}
            onSave={save}
          />
        </FilterSlot>

        <FilterSlot
          active={filter.regionCodes.length > 0 || filter.regionOnly || filter.jointContract !== "ALL"}
          disabled={disabled}
          label={currentRegion?.fullName ?? "지역"}
          name="region"
          panelOffset={view === "ALL" ? "" : "ml-0.5"}
          onOpen={open}
          open={openFilter}
        >
          <Panel title="지역" minHeight={400} titleAction={<label className="flex items-center gap-2 text-sm font-medium text-grayscale-600">지역 업체만<input className="size-5 appearance-none rounded-[5px] border border-grayscale-200 bg-grayscale-100 checked:border-primary-400 checked:bg-primary-400" checked={draft.regionOnly} disabled={draft.regionCodes.length === 0} onChange={event => setDraft({ ...draft, regionOnly: event.target.checked })} type="checkbox" /></label>}>
            <Select ariaLabel="시·도 선택" boxClassName="w-full justify-between" className="w-full [&>button]:justify-between" menuClassName="max-h-64 w-full overflow-y-auto" size="xs" value={selectedProvince?.code ?? "all-regions"} placeholder="시 · 도 · 전체 선택" options={[{ label: "전국", value: "" }, ...regions.filter(region => region.parentCode === null).map(region => ({ label: region.name, value: region.code }))]} onValueChange={code => setDraft({ ...draft, regionCodes: code ? [code] : [], regionOnly: code ? draft.regionOnly : false })} />
            <Select ariaLabel="시·군·구 선택" boxClassName="w-full justify-between" className="mt-2 w-full [&>button]:justify-between" menuClassName="max-h-64 w-full overflow-y-auto" size="xs" disabled={!selectedProvince} value={selectedRegion?.parentCode ? selectedRegion.code : "all-districts"} placeholder="시 · 군 · 구 선택" options={[{ label: "전체", value: "" }, ...regions.filter(region => region.parentCode === selectedProvince?.code).map(region => ({ label: region.name, value: region.code }))]} onValueChange={code => setDraft({ ...draft, regionCodes: code ? [code] : selectedProvince ? [selectedProvince.code] : [] })} />
            <h3 className="mb-4 mt-6 text-base font-bold leading-5 text-grayscale-800">공동도급 여부</h3>
            <div className="grid grid-cols-3 gap-2">
              {(["ALL", "REQUIRED", "AVAILABLE"] as const).map((value) => (
                <ChoiceButton
                  key={value}
                  selected={draft.jointContract === value && (draftChanged || filter.jointContract !== "ALL")}
                  onClick={() => setDraft({ ...draft, jointContract: value })}
                >
                  {{ ALL: "전체", REQUIRED: "의무", AVAILABLE: "가능" }[value]}
                </ChoiceButton>
              ))}
            </div>
            <PanelActions
              {...actionState}
              onReset={() => setDraft({
                ...draft,
                regionCodes: [],
                regionOnly: false,
                jointContract: "ALL",
              })}
              onSave={save}
            />
          </Panel>
        </FilterSlot>

        <FilterSlot
          active={filter.industryCodes.length > 0}
          disabled={disabled}
          label={filter.industryCodes.length > 0 ? filter.industryCodes.map(code => industryLabels[code] ?? `업종 ${code}`).join(", ") : "업종"}
          name="industryCodes"
          onOpen={open}
          open={openFilter}
        >
          <Panel title="업종">
            <SearchInput
              className="w-full"
              onClear={() => updateIndustryQuery("")}
              onFocus={() => setIndustryFocused(true)}
              onValueChange={updateIndustryQuery}
              placeholder="업종 검색"
              value={industryQuery}
              variant="popup"
            />
            <label className={`mt-3 text-sm ${industryFocused || industryQuery.trim() || industryCategory ? "block" : "hidden"}`}>업종 대분류<select aria-label="업종 대분류" className="mt-1 w-full rounded-lg border border-grayscale-200 p-2" value={industryCategory} onChange={event => setIndustryCategory(event.target.value)}><option value="">전체</option>{industryCategories.map(category => <option key={category.code} value={category.code}>{category.name} ({category.industryCount})</option>)}</select></label>
            {categoryError && (industryFocused || industryQuery.trim() || industryCategory) ? <p role="status" className="mt-2 text-xs">대분류를 불러오지 못했어요. 전체 업종 검색은 사용할 수 있어요.<button className="ml-1 underline" onClick={() => setIndustryAttempt(v => v + 1)}>다시 시도</button></p> : null}
            {draft.industryCodes.length > 0 && (
              <div className="mt-3 flex max-h-20 flex-wrap gap-2 overflow-y-auto">
                {draft.industryCodes.map((code) => (
                  <button
                    className="rounded-full bg-primary-100 px-3 py-1 text-primary-500 type-body-7"
                    key={code}
                    onClick={() => setDraft({
                      ...draft,
                      industryCodes: draft.industryCodes.filter((item) => item !== code),
                    })}
                    type="button"
                  >
                    {industryLabels[code] ?? code} ×
                  </button>
                ))}
              </div>
            )}
            <div className={`mt-3 max-h-28 overflow-y-auto rounded-[8px] ${industryFocused || industryQuery.trim() || industryCategory ? "" : "hidden"}`}>
              {industryLoading && <p className="px-3 py-2 text-grayscale-500 type-body-7">검색 중...</p>}
              {industryError && <p className="px-3 py-2 text-red-500 type-body-7">업종을 불러오지 못했어요.<button className="ml-1 underline" onClick={() => setIndustryAttempt(v => v + 1)}>다시 시도</button></p>}
              {industryOptions.map((option) => (
                <button
                  className="flex w-full justify-between px-3 py-2 text-left hover:bg-grayscale-50 type-body-7"
                  key={option.code}
                  onClick={() => {
                    if (!draft.industryCodes.includes(option.code)) {
                      setDraft({
                        ...draft,
                        industryCodes: [...draft.industryCodes, option.code],
                      });
                    }
                  }}
                  type="button"
                >
                  <span>{option.name}</span>
                  <span className="text-grayscale-500">{option.code}</span>
                </button>
              ))}
            </div>
            <PanelActions
              {...actionState}
              onReset={() => setDraft({ ...draft, industryCodes: [] })}
              onSave={save}
            />
          </Panel>
        </FilterSlot>

        <FilterSlot
          active={appliedMethods.length > 0}
          disabled={disabled}
          label={appliedMethods.length ? `계약방법 · ${summarizeValues(appliedMethods, contractOptions, "계약방법")}` : "계약방법"}
          name="contractMethods"
          panelOffset={view === "ALL" ? "-ml-0.5 -mt-0.5" : "-mt-0.5"}
          onOpen={open}
          open={openFilter}
        >
          <ChoicePanel
            {...actionState}
            options={contractOptions}
            selected={draftMethods}
            onChange={changeContractMethod}
            onReset={() => changeContractMethod("ALL")}
            onSave={save}
          />
        </FilterSlot>

        {view !== "CLOSING_SOON" && (
          <FilterSlot
            active={Boolean(filter.dateFrom || filter.dateTo)}
            disabled={disabled}
            label={dateLabel(filter, view)}
            name="date"
            onOpen={open}
            open={openFilter}
          >
            <Panel title={view === "RESULT" ? "개찰일" : "기간"}>
            {view !== "RESULT" && (
              <div className="flex h-9 shrink-0 rounded-lg bg-grayscale-100 p-0.5">
                {dateTypeOptions.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className={`flex-1 rounded-lg text-sm font-medium ${(draft.dateType ?? "BID_BEGIN") === option.value ? "bg-white text-grayscale-800 shadow-[0_1px_12px_#00000015]" : "text-grayscale-600"}`}
                    onClick={() => setDraft({ ...draft, dateType: option.value })}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            )}
            <div className={`flex items-center gap-1 ${view === "RESULT" ? "" : "mt-6"}`}>
              <DateInput
                ariaLabel="기간 시작일"
                value={draft.dateFrom ?? ""}
                onChange={(value) => setDraft({
                  ...draft,
                  dateFrom: value || null,
                  dateType: draft.dateType ?? "BID_BEGIN",
                })}
              />
              <span className="text-sm font-medium text-grayscale-600">~</span>
              <DateInput
                ariaLabel="기간 종료일"
                value={draft.dateTo ?? ""}
                onChange={(value) => setDraft({
                  ...draft,
                  dateTo: value || null,
                  dateType: draft.dateType ?? "BID_BEGIN",
                })}
              />
            </div>
            <div className="mt-2 grid grid-cols-4 gap-2">
              {([1, 3, 6, 12] as const).map((months) => {
                const range = dateRangeFromToday(months);
                return (
                <ChoiceButton
                  key={months}
                  selected={draft.dateFrom === range.dateFrom && draft.dateTo === range.dateTo}
                  onClick={() => setDraft({
                    ...draft,
                    ...dateRangeFromToday(months),
                    dateType: draft.dateType ?? "BID_BEGIN",
                  })}
                >
                  {months === 12 ? "1년" : `${months}개월`}
                </ChoiceButton>
                );
              })}
            </div>
            <PanelActions
              {...actionState}
              onReset={() => setDraft({
                ...draft,
                dateType: null,
                dateFrom: null,
                dateTo: null,
              })}
              onSave={save}
            />
            </Panel>
          </FilterSlot>
        )}

        <FilterSlot
          active={view === "RESULT" ? resultAmountMin !== undefined || resultAmountMax !== undefined : Boolean(filter.amountMin !== null || filter.amountMax !== null)}
          disabled={disabled}
          label={view === "RESULT" ? resultAmountMin === undefined && resultAmountMax === undefined ? "낙찰금액" : amountLabel({ ...filter, amountType: null, amountMin: resultAmountMin ?? null, amountMax: resultAmountMax ?? null }).replace(/^금액/, "낙찰금액") : amountLabel(filter)}
          name="amount"
          panelOffset={view === "CLOSING_SOON" ? "" : "ml-1"}
          onOpen={open}
          open={openFilter}
        >
          <Panel title={view === "RESULT" ? "낙찰금액" : "금액"} minHeight={view === "RESULT" ? 400 : 460}>
            {view !== "RESULT" && <div className="flex h-9 shrink-0 rounded-lg bg-grayscale-100 p-0.5">
              {amountTypeOptions.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className={`flex-1 rounded-lg text-sm font-medium ${(draft.amountType ?? "ESTIMATED_PRICE") === option.value ? "bg-white text-grayscale-800 shadow-[0_1px_12px_#00000015]" : "text-grayscale-600"}`}
                  onClick={() => setDraft({ ...draft, amountType: option.value })}
                >
                  {option.label}
                </button>
              ))}
            </div>}
            <p className={`flex justify-center gap-2 text-sm font-bold leading-5 ${view === "RESULT" ? "" : "mt-6"}`}>
              {amountCleared ? "금액 제한 없음" : <>
                <span>{draft.amountMin?.toLocaleString("ko-KR") ?? "0"}원</span>
                <span>~</span>
                <span>{draft.amountMax === null && draft.amountMin !== null ? "상한 없음" : `${draft.amountMax?.toLocaleString("ko-KR") ?? "0"}원`}</span>
              </>}
            </p>
            <div className="relative mb-2.5 mt-5 h-4"><div className="absolute left-0 right-0 top-[5px] h-[6px] rounded-full bg-grayscale-200" /><input aria-label="최소 금액 범위" className="bid-range absolute inset-0 w-full" type="range" min="0" max="5000000000" step="10000000" value={Math.min(draft.amountMin ?? 0, 5000000000)} onChange={event => editAmount(Number(event.target.value), draft.amountMax)} /><input aria-label="최대 금액 범위" className="bid-range absolute inset-0 w-full" type="range" min="0" max="5000000000" step="10000000" value={Math.min(draft.amountMax ?? 5000000000, 5000000000)} onChange={event => editAmount(draft.amountMin, Number(event.target.value))} /></div>
            <div className="flex items-center gap-1 rounded-2xl bg-grayscale-50 p-4">
              <AmountInput
                ariaLabel="최소 금액"
                value={draft.amountMin}
                onChange={value => editAmount(value, draft.amountMax)}
              />
              <span className="text-sm font-medium text-grayscale-600">~</span>
              <AmountInput
                ariaLabel="최대 금액"
                value={draft.amountMax}
                onChange={value => editAmount(draft.amountMin, value)}
              />
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2 [&>button:last-child]:col-span-2">
              {amountPresetOptions.map((preset) => (
                <ChoiceButton
                  key={preset.label}
                  selected={
                    draft.amountMin === preset.min &&
                    draft.amountMax === preset.max
                  }
                  onClick={() => editAmount(preset.min, preset.max)}
                >
                  {preset.label}
                </ChoiceButton>
              ))}
            </div>
            <PanelActions
              {...actionState}
              onReset={() => editAmount(null, null, null)}
              onSave={save}
            />
          </Panel>
        </FilterSlot>

        {hasResettableFilter && <button
          className="ml-3 flex h-[38px] items-center gap-1 px-4 text-base font-semibold text-primary-700 underline disabled:cursor-not-allowed disabled:opacity-40"
          disabled={disabled}
          onClick={() => void onResetAll()}
          type="button"
        >
          <span className="min-w-[73px] leading-[22px]">필터 초기화</span><ResetIcon className="size-4" aria-hidden />
        </button>}

      </div>
      {(pendingLabel || errorMessage || validationError) && (
        <p className={`mt-3 type-body-7 ${errorMessage || validationError ? "text-red-500" : "text-grayscale-500"}`} role={errorMessage || validationError ? "alert" : "status"}>
          {validationError || errorMessage || pendingLabel}
        </p>
      )}
    </div>
  );
}

function FilterSlot({
  active,
  children,
  disabled,
  label,
  name,
  onOpen,
  open,
  panelOffset = "",
}: {
  readonly active: boolean;
  readonly children: React.ReactNode;
  readonly disabled: boolean;
  readonly label: string;
  readonly name: FilterKey;
  readonly onOpen: (name?: FilterKey) => void;
  readonly open?: FilterKey;
  readonly panelOffset?: string;
}) {
  const expanded = open === name;
  return (
    <div className="relative">
      <button
        aria-expanded={expanded}
        className={`flex h-9 min-w-[72px] items-center justify-center gap-1 rounded-[8px] px-[10px] outline-none type-body-2 focus-visible:ring-2 focus-visible:ring-primary-400 ${active ? "bg-primary-100 text-primary-400" : "bg-grayscale-50 text-grayscale-800 hover:bg-grayscale-100"}`}
        disabled={disabled}
        onClick={() => onOpen(expanded ? undefined : name)}
        title={label}
        type="button"
      >
        <span className={`max-w-[calc(100vw-100px)] truncate leading-[22px] ${label === "계약방법" || label === "낙찰금액" ? "min-w-14" : label === "개찰일" ? "min-w-[42px]" : ["공사", "용역", "물품", "지역", "업종", "기간", "금액"].includes(label) ? "min-w-7" : ""}`}>{label}</span>
        <DownArrowIcon aria-hidden className="size-4 shrink-0" focusable="false" />
      </button>
      {expanded && (
        <div className={`absolute left-0 top-[calc(100%+10px)] z-30 ${panelOffset}`}>
          {children}
        </div>
      )}
    </div>
  );
}

function Panel({ children, title, titleAction, minHeight = 320 }: { readonly children: React.ReactNode; readonly title: string; readonly titleAction?: React.ReactNode; readonly minHeight?: number }) {
  return (
    <div style={{ minHeight }} className="flex w-[380px] flex-col rounded-2xl border border-grayscale-200 bg-white p-[23px] shadow-[0_4px_30px_0_#00000005]">
      <div className={`mb-4 flex shrink-0 items-center justify-between ${titleAction ? "h-6" : "h-[22px]"}`}><h2 className={`text-base leading-[22px] text-grayscale-800 ${title === "개찰일" ? "font-semibold" : "font-bold"}`}>{title}</h2>{titleAction}</div>
      {children}
    </div>
  );
}

function ChoicePanel({
  onChange,
  onReset,
  onSave,
  options,
  saveDescription,
  selected,
  saveDisabled,
  resetDisabled,
}: {
  readonly onChange: (value: string) => void;
  readonly onReset: () => void;
  readonly onSave: () => Promise<void>;
  readonly options: readonly { readonly label: string; readonly value: string }[];
  readonly saveDescription: string;
  readonly selected: readonly string[];
  readonly saveDisabled: boolean;
  readonly resetDisabled: boolean;
}) {
  const typeChoices = options[0]?.value === "CONSTRUCTION";
  return <div className={`relative flex flex-col rounded-2xl border border-grayscale-200 bg-white p-[23px] shadow-[0_4px_30px_0_#00000005] ${typeChoices ? "min-h-[260px] w-[307px]" : "min-h-[320px] w-[380px]"}`}>
    {typeChoices ? <><div>{options.map((option,index) => <button key={option.value} type="button" className={`flex h-10 w-full items-center gap-2 rounded-lg px-2 text-sm font-bold ${selected.includes(option.value) ? "bg-primary-100 text-primary-400" : "text-grayscale-800"}`} onClick={() => onChange(option.value)}><Image src={`/icon/24dp/${["crane", "service", "purchase"][index]}.svg`} width={24} height={24} alt="" /><span className="flex-1 text-left">{option.label}</span>{selected.includes(option.value) ? <CheckIcon className="size-5" /> : null}</button>)}</div><p className="mt-4 flex items-center gap-1 whitespace-nowrap text-sm font-medium leading-5 text-grayscale-500"><InfoIcon className="size-4 shrink-0" />유형을 변경하면 필터가 초기화될 수 있어요!</p></> : <><h2 className="mb-4 text-base font-bold leading-[22px]">계약방법</h2><Select ariaLabel="계약방법 선택" className="w-full [&>button]:justify-between" boxClassName="w-full justify-between" size="xs" placeholder="계약방법 선택" menuClassName="!w-full !rounded-lg !p-[7px] [&_svg]:size-4 [&_button]:font-medium [&_button>span]:translate-y-px" options={options} value={selected[0] ?? ""} onValueChange={onChange} />{selected.length > 1 ? <p className="mt-2 text-sm text-grayscale-600">{selected.map(value => options.find(option => option.value === value)?.label).join(", ")}</p> : null}</>}
    <PanelActions onReset={onReset} onSave={onSave} saveDescription={saveDescription} saveDisabled={saveDisabled} resetDisabled={resetDisabled} />
  </div>;
}

function ChoiceButton({
  children,
  onClick,
  selected,
}: {
  readonly children: React.ReactNode;
  readonly onClick: () => void;
  readonly selected: boolean;
}) {
  return (
    <button
      className={`h-8 whitespace-pre rounded-[8px] border px-3 text-sm font-medium ${selected ? "border-primary-300 bg-primary-100 text-primary-400" : "border-grayscale-200 bg-white text-grayscale-800 hover:bg-grayscale-50"}`}
      onClick={onClick}
      type="button"
    >
      {children}
    </button>
  );
}

function PanelActions({
  onReset,
  onSave,
  saveDescription,
  saveDisabled,
  resetDisabled,
}: {
  readonly onReset: () => void;
  readonly onSave: () => Promise<void>;
  readonly saveDescription: string;
  readonly saveDisabled: boolean;
  readonly resetDisabled: boolean;
}) {
  return (
    <div className="mt-auto flex justify-end gap-2 pt-3">
      <button className="h-8 min-w-[76px] rounded-lg px-3 text-sm font-medium text-grayscale-800 disabled:opacity-40" disabled={resetDisabled} onClick={onReset} type="button">초기화</button>
      <button className="h-8 min-w-[76px] rounded-lg bg-primary-400 px-5 text-sm font-semibold text-white disabled:opacity-40" disabled={saveDisabled} onClick={() => void onSave()} title={saveDescription} type="button">저장</button>
    </div>
  );
}

function DateInput({ ariaLabel, onChange, value }: { readonly ariaLabel: string; readonly onChange: (value: string) => void; readonly value: string }) {
  return <DateField label={ariaLabel} value={value} onChange={onChange} iconSize={16} className="h-8 min-w-0 flex-1 rounded-lg border border-grayscale-200 px-[11px] text-sm font-medium leading-5 text-grayscale-800" />;
}

function AmountInput({ ariaLabel, onChange, value }: { readonly ariaLabel: string; readonly onChange: (value: number | null) => void; readonly value: number | null }) {
  return <label className="flex h-8 min-w-0 flex-1 items-center gap-1 rounded-lg border border-grayscale-200 bg-white px-3 text-sm font-medium text-grayscale-800"><input aria-label={ariaLabel} className="w-full min-w-0 outline-none placeholder:text-grayscale-700" inputMode="numeric" onChange={(event) => { const digits = event.target.value.replace(/\D/g, ""); onChange(digits ? Number(digits) : null); }} placeholder={ariaLabel.replace(" 금액", "")} value={value === null ? "" : value.toLocaleString("ko-KR")} />원</label>;
}

function cloneFilter(filter: PersonalBidNoticeFilterValues): PersonalBidNoticeFilterValues {
  return {
    ...filter,
    bidTypes: [...filter.bidTypes],
    regionCodes: [...filter.regionCodes],
    industryCodes: [...filter.industryCodes],
    contractMethods: [...filter.contractMethods],
  };
}

// 금액을 지울 때만 종류를 함께 해제한다. 다른 조건을 저장할 때는 기존 금액 기준을 유지한다.
function normalizeAmount(name: FilterKey | undefined, filter: PersonalBidNoticeFilterValues): PersonalBidNoticeFilterValues {
  return name === "amount" && filter.amountMin === null && filter.amountMax === null && filter.amountType !== null
    ? { ...filter, amountType: null }
    : filter;
}

function hasResettableGroup(name: FilterKey | undefined, filter: PersonalBidNoticeFilterValues) {
  switch (name) {
    case "bidTypes": return filter.bidTypes.some(type => type !== "CONSTRUCTION");
    case "region": return filter.regionCodes.length > 0 || filter.regionOnly || filter.jointContract !== "ALL";
    case "industryCodes": return filter.industryCodes.length > 0;
    case "contractMethods": return filter.contractMethods.length > 0;
    case "date": return filter.dateType !== null || filter.dateFrom !== null || filter.dateTo !== null;
    case "amount": return filter.amountMin !== null || filter.amountMax !== null;
    default: return false;
  }
}

function toggleSelected<T extends string>(
  values: readonly T[],
  value: T,
): readonly T[] {
  return values.includes(value)
    ? values.filter((current) => current !== value)
    : [...values, value];
}

function summarizeValues<T extends string>(
  values: readonly T[],
  options: readonly { readonly label: string; readonly value: T }[],
  fallback: string,
): string {
  if (values.length === 0) return fallback;
  const first = options.find((option) => option.value === values[0])?.label ?? values[0];
  return values.length > 1 ? `${first} 외 ${values.length - 1}개` : first;
}

function dateLabel(filter: PersonalBidNoticeFilterValues, view: PublicBidListView): string {
  if (!filter.dateFrom && !filter.dateTo) return view === "RESULT" ? "개찰일" : "기간";
  const type = view === "RESULT"
    ? "개찰일"
    : dateTypeOptions.find((option) => option.value === filter.dateType)?.label ?? "기간";
  const displayDate = (value: string | null) => value?.replace(/^\d{2}(\d{2})-(\d{2})-(\d{2})$/, "$1.$2.$3") ?? "";
  return `${type} · ${displayDate(filter.dateFrom)} ~ ${displayDate(filter.dateTo)}`;
}

function amountLabel(filter: PersonalBidNoticeFilterValues): string {
  if (filter.amountMin === null && filter.amountMax === null) return "금액";
  const type = amountTypeOptions.find((option) => option.value === filter.amountType)?.label ?? "금액";
  if (filter.amountMax !== null && (filter.amountMin === null || filter.amountMin === 0)) return `${type} ${exactFilterAmount(filter.amountMax)} 이하`;
  if (filter.amountMin !== null && filter.amountMax === null) return `${type} ${exactFilterAmount(filter.amountMin)} 이상`;
  return `${type} · ${filter.amountMin?.toLocaleString("ko-KR") ?? "0"} ~ ${filter.amountMax?.toLocaleString("ko-KR") ?? ""}원`;
}

function exactFilterAmount(value: number): string {
  if (value > 0 && value % 100_000_000 === 0) return `${(value / 100_000_000).toLocaleString("ko-KR")}억 원`;
  if (value > 0 && value % 10_000 === 0) return `${(value / 10_000).toLocaleString("ko-KR")}만 원`;
  return `${value.toLocaleString("ko-KR")}원`;
}

function dateRangeFromToday(months: number) {
  const from = new Date();
  const to = new Date(from);
  const originalDay = to.getDate();
  to.setDate(1);
  to.setMonth(to.getMonth() + months);
  const lastDay = new Date(to.getFullYear(), to.getMonth() + 1, 0).getDate();
  to.setDate(Math.min(originalDay, lastDay));
  return { dateFrom: toLocalDate(from), dateTo: toLocalDate(to) };
}

function toLocalDate(value: Date): string {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function isAbort(error: unknown): boolean {
  if (error instanceof DOMException && error.name === "AbortError") return true;
  return error instanceof BidApiError &&
    error.cause instanceof DOMException &&
    error.cause.name === "AbortError";
}
