"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { DownArrowIcon } from "@/components/icons";
import { SearchInput } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { BidApiError } from "@/data/bids/api-client";
import { searchBidIndustries } from "@/data/bids/browser-reader";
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
};

const bidTypeOptions: readonly {
  readonly label: string;
  readonly value: PublicBidType;
}[] = [
  { value: "CONSTRUCTION", label: "공사" },
  { value: "SERVICE", label: "용역" },
  { value: "GOODS", label: "물품" },
];

const contractOptions: readonly {
  readonly label: string;
  readonly value: PublicContractMethod;
}[] = [
  { value: "GENERAL", label: "일반경쟁" },
  { value: "LIMITED", label: "제한경쟁" },
  { value: "NOMINATION", label: "지명경쟁" },
  { value: "PRIVATE", label: "수의계약" },
];

const dateTypeOptions = [
  { value: "BID_BEGIN", label: "입찰개시일" },
  { value: "PARTICIPATION_DEADLINE", label: "참가마감" },
  { value: "BID_CLOSE", label: "입찰마감" },
] as const;

const amountTypeOptions = [
  { value: "BASE_PRICE", label: "기초금액" },
  { value: "ESTIMATED_PRICE", label: "추정가격" },
] as const;

const amountPresetOptions = [
  { label: "~1억", min: null, max: 99_999_999 },
  { label: "1~5억", min: 100_000_000, max: 499_999_999 },
  { label: "5~10억", min: 500_000_000, max: 999_999_999 },
  { label: "10~50억", min: 1_000_000_000, max: 4_999_999_999 },
  { label: "50억 이상", min: 5_000_000_000, max: null },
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
}: BidFilterToolbarProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [openFilter, setOpenFilter] = useState<FilterKey>();
  const [draft, setDraft] = useState(filter);
  const [industryQuery, setIndustryQuery] = useState("");
  const [industryOptions, setIndustryOptions] = useState<readonly BidIndustryOption[]>([]);
  const [industryLabels, setIndustryLabels] = useState<Record<string, string>>({});
  const [industryLoading, setIndustryLoading] = useState(false);
  const [industryError, setIndustryError] = useState(false);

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
    if (openFilter !== "industryCodes" || !industryQuery.trim()) return;
    const abort = new AbortController();
    const timer = window.setTimeout(() => {
      setIndustryLoading(true);
      setIndustryError(false);
      void searchBidIndustries(industryQuery, abort.signal)
        .then((options) => {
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
  }, [industryQuery, openFilter]);

  const regionByCode = useMemo(
    () => new Map(regions.map((region) => [region.code, region])),
    [regions],
  );
  const selectedRegion = draft.regionCodes[0]
    ? regionByCode.get(draft.regionCodes[0])
    : undefined;
  const currentRegion = filter.regionCodes[0]
    ? regionByCode.get(filter.regionCodes[0])
    : undefined;

  function open(name?: FilterKey) {
    if (disabled) return;
    if (name) setDraft(cloneFilter(filter));
    setIndustryQuery("");
    setIndustryOptions([]);
    setIndustryLoading(false);
    setIndustryError(false);
    setOpenFilter(name);
  }

  function updateIndustryQuery(value: string) {
    setIndustryQuery(value);
    if (value.trim()) return;
    setIndustryOptions([]);
    setIndustryLoading(false);
    setIndustryError(false);
  }

  async function save() {
    if (disabled) return;
    if (await onSave(draft)) setOpenFilter(undefined);
  }

  return (
    <div ref={rootRef}>
      <div className="flex flex-wrap items-center gap-2">
        <FilterSlot
          active={filter.bidTypes.length > 0}
          disabled={disabled}
          label={summarizeValues(filter.bidTypes, bidTypeOptions, "공고 유형")}
          name="bidTypes"
          onOpen={open}
          open={openFilter}
        >
          <ChoicePanel
            options={bidTypeOptions}
            selected={draft.bidTypes}
            onChange={(value) => setDraft({
              ...draft,
              bidTypes: toggleSelected(draft.bidTypes, value as PublicBidType),
            })}
            onReset={() => setDraft({ ...draft, bidTypes: [] })}
            onSave={save}
            saveLabel={persistsPersonalFilter ? "저장" : "적용"}
          />
        </FilterSlot>

        <FilterSlot
          active={filter.regionCodes.length > 0 || filter.regionOnly || filter.jointContract !== "ALL"}
          disabled={disabled}
          label={currentRegion?.fullName ?? "지역"}
          name="region"
          onOpen={open}
          open={openFilter}
        >
          <Panel title="지역">
            <Select
              ariaLabel="지역 선택"
              boxClassName="w-full justify-between"
              className="w-full"
              menuClassName="max-h-64 w-full overflow-y-auto"
              onValueChange={(code) => setDraft({
                ...draft,
                regionCodes: code ? [code] : [],
                regionOnly: code ? draft.regionOnly : false,
              })}
              options={regions.map((region) => ({
                label: region.fullName,
                value: region.code,
              }))}
              placeholder="시 · 도 · 시군구 선택"
              size="xs"
              value={selectedRegion?.code}
            />
            <label className="mt-4 flex items-center justify-between text-grayscale-700 type-body-7">
              선택한 지역 업체만
              <input
                checked={draft.regionOnly}
                disabled={draft.regionCodes.length === 0}
                onChange={(event) => setDraft({ ...draft, regionOnly: event.target.checked })}
                type="checkbox"
              />
            </label>
            <p className="mt-5 text-grayscale-700 type-body-7">공동도급여부</p>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {(["ALL", "REQUIRED", "AVAILABLE"] as const).map((value) => (
                <ChoiceButton
                  key={value}
                  selected={draft.jointContract === value}
                  onClick={() => setDraft({ ...draft, jointContract: value })}
                >
                  {{ ALL: "전체", REQUIRED: "의무", AVAILABLE: "가능" }[value]}
                </ChoiceButton>
              ))}
            </div>
            <PanelActions
              onReset={() => setDraft({
                ...draft,
                regionCodes: [],
                regionOnly: false,
                jointContract: "ALL",
              })}
              onSave={save}
              saveLabel={persistsPersonalFilter ? "저장" : "적용"}
            />
          </Panel>
        </FilterSlot>

        <FilterSlot
          active={filter.industryCodes.length > 0}
          disabled={disabled}
          label={filter.industryCodes.length > 0 ? `업종 ${filter.industryCodes.length}개` : "업종"}
          name="industryCodes"
          onOpen={open}
          open={openFilter}
        >
          <Panel title="업종">
            <SearchInput
              className="w-full"
              onClear={() => updateIndustryQuery("")}
              onValueChange={updateIndustryQuery}
              placeholder="업종명으로 검색"
              value={industryQuery}
              variant="popup"
            />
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
            <div className="mt-3 max-h-28 overflow-y-auto rounded-[8px]">
              {industryLoading && <p className="px-3 py-2 text-grayscale-500 type-body-7">검색 중...</p>}
              {industryError && <p className="px-3 py-2 text-red-500 type-body-7">업종을 불러오지 못했어요.</p>}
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
              onReset={() => setDraft({ ...draft, industryCodes: [] })}
              onSave={save}
              saveLabel={persistsPersonalFilter ? "저장" : "적용"}
            />
          </Panel>
        </FilterSlot>

        <FilterSlot
          active={filter.contractMethods.length > 0}
          disabled={disabled}
          label={summarizeValues(filter.contractMethods, contractOptions, "계약방법")}
          name="contractMethods"
          onOpen={open}
          open={openFilter}
        >
          <ChoicePanel
            options={contractOptions}
            selected={draft.contractMethods}
            onChange={(value) => setDraft({
              ...draft,
              contractMethods: toggleSelected(
                draft.contractMethods,
                value as PublicContractMethod,
              ),
            })}
            onReset={() => setDraft({ ...draft, contractMethods: [] })}
            onSave={save}
            saveLabel={persistsPersonalFilter ? "저장" : "적용"}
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
            <Panel title="기간">
            {view !== "RESULT" && (
              <div className="grid grid-cols-3 gap-1 rounded-[8px] bg-grayscale-50 p-1">
                {dateTypeOptions.map((option) => (
                  <ChoiceButton
                    key={option.value}
                    selected={draft.dateType === option.value}
                    onClick={() => setDraft({ ...draft, dateType: option.value })}
                  >
                    {option.label}
                  </ChoiceButton>
                ))}
              </div>
            )}
            {view === "RESULT" && (
              <p className="rounded-[8px] bg-grayscale-50 px-3 py-2 text-grayscale-700 type-body-7">개찰일</p>
            )}
            <div className="mt-3 grid grid-cols-4 gap-1">
              {([1, 3, 6, 12] as const).map((months) => (
                <ChoiceButton
                  key={months}
                  selected={false}
                  onClick={() => setDraft({
                    ...draft,
                    ...dateRangeFromToday(months),
                    dateType: draft.dateType ?? "BID_CLOSE",
                  })}
                >
                  {months === 12 ? "1년" : `${months}개월`}
                </ChoiceButton>
              ))}
            </div>
            <div className="mt-4 flex items-center gap-2">
              <DateInput
                ariaLabel="기간 시작일"
                value={draft.dateFrom ?? ""}
                onChange={(value) => setDraft({
                  ...draft,
                  dateFrom: value || null,
                  dateType: draft.dateType ?? "BID_CLOSE",
                })}
              />
              <span>~</span>
              <DateInput
                ariaLabel="기간 종료일"
                value={draft.dateTo ?? ""}
                onChange={(value) => setDraft({
                  ...draft,
                  dateTo: value || null,
                  dateType: draft.dateType ?? "BID_CLOSE",
                })}
              />
            </div>
            <PanelActions
              onReset={() => setDraft({
                ...draft,
                dateType: null,
                dateFrom: null,
                dateTo: null,
              })}
              onSave={save}
              saveLabel={persistsPersonalFilter ? "저장" : "적용"}
            />
            </Panel>
          </FilterSlot>
        )}

        <FilterSlot
          active={Boolean(filter.amountMin !== null || filter.amountMax !== null)}
          disabled={disabled}
          label={amountLabel(filter)}
          name="amount"
          onOpen={open}
          open={openFilter}
        >
          <Panel title="금액">
            <div className="grid grid-cols-2 gap-1 rounded-[8px] bg-grayscale-50 p-1">
              {amountTypeOptions.map((option) => (
                <ChoiceButton
                  key={option.value}
                  selected={draft.amountType === option.value}
                  onClick={() => setDraft({ ...draft, amountType: option.value })}
                >
                  {option.label}
                </ChoiceButton>
              ))}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {amountPresetOptions.map((preset) => (
                <ChoiceButton
                  key={preset.label}
                  selected={
                    draft.amountMin === preset.min &&
                    draft.amountMax === preset.max
                  }
                  onClick={() => setDraft({
                    ...draft,
                    amountType: draft.amountType ?? "BASE_PRICE",
                    amountMin: preset.min,
                    amountMax: preset.max,
                  })}
                >
                  {preset.label}
                </ChoiceButton>
              ))}
            </div>
            <div className="mt-4 flex items-center gap-2">
              <AmountInput
                ariaLabel="최소 금액"
                value={draft.amountMin}
                onChange={(value) => setDraft({
                  ...draft,
                  amountMin: value,
                  amountType: draft.amountType ?? "BASE_PRICE",
                })}
              />
              <span>~</span>
              <AmountInput
                ariaLabel="최대 금액"
                value={draft.amountMax}
                onChange={(value) => setDraft({
                  ...draft,
                  amountMax: value,
                  amountType: draft.amountType ?? "BASE_PRICE",
                })}
              />
            </div>
            <PanelActions
              onReset={() => setDraft({
                ...draft,
                amountType: null,
                amountMin: null,
                amountMax: null,
              })}
              onSave={save}
              saveLabel={persistsPersonalFilter ? "저장" : "적용"}
            />
          </Panel>
        </FilterSlot>

        <button
          className="ml-1 text-primary-500 underline underline-offset-2 disabled:cursor-not-allowed disabled:opacity-40 type-body-7"
          disabled={disabled}
          onClick={() => void onResetAll()}
          type="button"
        >
          필터 초기화 ↻
        </button>
        {canImportCompany && (
          <button
            className="rounded-[8px] border border-primary-200 px-3 py-2 text-primary-500 disabled:cursor-not-allowed disabled:opacity-40 type-body-7"
            disabled={disabled}
            onClick={() => void onImportCompany()}
            type="button"
          >
            회사 정보로 필터 가져오기
          </button>
        )}
      </div>
      {(pendingLabel || errorMessage) && (
        <p className={`mt-3 type-body-7 ${errorMessage ? "text-red-500" : "text-grayscale-500"}`} role={errorMessage ? "alert" : "status"}>
          {errorMessage ?? pendingLabel}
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
}: {
  readonly active: boolean;
  readonly children: React.ReactNode;
  readonly disabled: boolean;
  readonly label: string;
  readonly name: FilterKey;
  readonly onOpen: (name?: FilterKey) => void;
  readonly open?: FilterKey;
}) {
  const expanded = open === name;
  return (
    <div className="relative">
      <button
        aria-expanded={expanded}
        className={`flex h-9 min-w-[72px] items-center justify-center gap-1 rounded-[8px] px-[10px] outline-none type-body-2 focus-visible:ring-2 focus-visible:ring-primary-400 ${expanded || active ? "bg-primary-100 text-primary-500" : "bg-grayscale-50 text-grayscale-700 hover:bg-grayscale-100"}`}
        disabled={disabled}
        onClick={() => onOpen(expanded ? undefined : name)}
        type="button"
      >
        <span className="max-w-48 truncate">{label}</span>
        <DownArrowIcon aria-hidden className="size-4 shrink-0" focusable="false" />
      </button>
      {expanded && (
        <div className="absolute left-0 top-[calc(100%+12px)] z-30">
          {children}
        </div>
      )}
    </div>
  );
}

function Panel({ children, title }: { readonly children: React.ReactNode; readonly title: string }) {
  return (
    <div className="w-[340px] rounded-[16px] border border-grayscale-200 bg-white p-6 shadow-[var(--shadow-floating)]">
      <p className="mb-4 text-grayscale-800 type-heading-8">{title}</p>
      {children}
    </div>
  );
}

function ChoicePanel({
  onChange,
  onReset,
  onSave,
  options,
  saveLabel,
  selected,
}: {
  readonly onChange: (value: string) => void;
  readonly onReset: () => void;
  readonly onSave: () => Promise<void>;
  readonly options: readonly { readonly label: string; readonly value: string }[];
  readonly saveLabel: string;
  readonly selected: readonly string[];
}) {
  return (
    <Panel title="선택">
      <div className="grid gap-2">
        {options.map((option) => (
          <ChoiceButton
            key={option.value}
            selected={selected.includes(option.value)}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </ChoiceButton>
        ))}
      </div>
      <PanelActions onReset={onReset} onSave={onSave} saveLabel={saveLabel} />
    </Panel>
  );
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
      className={`rounded-[8px] border px-3 py-2 type-body-7 ${selected ? "border-primary-300 bg-primary-100 text-primary-500" : "border-grayscale-200 bg-white text-grayscale-700 hover:bg-grayscale-50"}`}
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
  saveLabel,
}: {
  readonly onReset: () => void;
  readonly onSave: () => Promise<void>;
  readonly saveLabel: string;
}) {
  return (
    <div className="mt-6 flex justify-end gap-2">
      <button className="px-4 py-2 text-grayscale-500 type-body-7" onClick={onReset} type="button">초기화</button>
      <button className="rounded-[8px] bg-primary-400 px-5 py-2 text-white type-body-7" onClick={() => void onSave()} type="button">{saveLabel}</button>
    </div>
  );
}

function DateInput({ ariaLabel, onChange, value }: { readonly ariaLabel: string; readonly onChange: (value: string) => void; readonly value: string }) {
  return <input aria-label={ariaLabel} className="min-w-0 flex-1 rounded-[8px] border border-grayscale-200 px-2 py-2 type-body-7" onChange={(event) => onChange(event.target.value)} type="date" value={value} />;
}

function AmountInput({ ariaLabel, onChange, value }: { readonly ariaLabel: string; readonly onChange: (value: number | null) => void; readonly value: number | null }) {
  return <input aria-label={ariaLabel} className="min-w-0 flex-1 rounded-[8px] border border-grayscale-200 px-2 py-2 type-body-7" min="0" onChange={(event) => onChange(event.target.value ? Number(event.target.value) : null)} placeholder="금액" type="number" value={value ?? ""} />;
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
  return `${type} · ${filter.dateFrom ?? ""} ~ ${filter.dateTo ?? ""}`;
}

function amountLabel(filter: PersonalBidNoticeFilterValues): string {
  if (filter.amountMin === null && filter.amountMax === null) return "금액";
  const type = amountTypeOptions.find((option) => option.value === filter.amountType)?.label ?? "금액";
  return `${type} · ${filter.amountMin?.toLocaleString("ko-KR") ?? "0"} ~ ${filter.amountMax?.toLocaleString("ko-KR") ?? ""}원`;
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
