import { contractMethods as supportedContractMethods, contractMethodsForView } from "../../data/bids/contract-methods.ts";
import type {
  ExplicitPersonalBidNoticeFilter,
  PersonalBidNoticeFilterField,
  PersonalBidNoticeFilterSnapshot,
  PersonalBidNoticeFilterValues,
  PublicBidListQuery,
  PublicBidListSort,
  PublicBidListUrlState,
} from "../../data/bids/contracts";
import { serializePublicBidListQuery } from "../../data/bids/query.ts";

const views = new Set(["ALL", "CLOSING_SOON", "RESULT"]);
const bidTypes = new Set(["CONSTRUCTION", "SERVICE", "GOODS"]);
const contractMethods = new Set<string>(supportedContractMethods);
const dateTypes = new Set(["BID_BEGIN", "PARTICIPATION_DEADLINE", "BID_CLOSE"]);
const amountTypes = new Set(["BASE_PRICE", "ESTIMATED_PRICE"]);
const jointContracts = new Set(["ALL", "REQUIRED", "AVAILABLE"]);
const pageSizes = new Set([10, 20, 30]);
const localDatePattern = /^\d{4}-\d{2}-\d{2}$/;

export type PersonalFilterOperation = "save" | "reset" | "import-company";

export type PersonalFilterConflict = {
  readonly operation: PersonalFilterOperation;
  /** save 충돌 때 사용자가 입력했던 값이다. 자동 재저장하지 않는다. */
  readonly draft: PersonalBidNoticeFilterValues | null;
  /** 409 뒤 GET으로 확인한 최신 서버 snapshot이다. */
  readonly latest: PersonalBidNoticeFilterSnapshot | null;
};

export function emptyPersonalBidNoticeFilter(): PersonalBidNoticeFilterValues {
  return {
    bidTypes: [],
    regionCodes: [],
    industryCodes: [],
    contractMethods: [],
    dateType: null,
    dateFrom: null,
    dateTo: null,
    amountType: null,
    amountMin: null,
    amountMax: null,
    regionOnly: false,
    jointContract: "ALL",
  };
}

export function emptyExplicitPersonalBidNoticeFilter(): ExplicitPersonalBidNoticeFilter {
  return { fields: [], filter: emptyPersonalBidNoticeFilter() };
}

export function clearExplicitPersonalBidNoticeFilters(
  url: PublicBidListUrlState,
): PublicBidListUrlState {
  return {
    ...url,
    page: 1,
    explicitFilter: emptyExplicitPersonalBidNoticeFilter(),
  };
}

export function readPublicBidListUrlState(
  params: URLSearchParams,
): PublicBidListUrlState {
  const filter = cloneFilter(emptyPersonalBidNoticeFilter());
  const fields: PersonalBidNoticeFilterField[] = [];

  readExplicitArray(params, "bidTypes", bidTypes, filter, fields);
  readExplicitStringArray(params, "regionCodes", filter, fields);
  readExplicitStringArray(params, "industryCodes", filter, fields);
  readExplicitArray(params, "contractMethods", contractMethods, filter, fields);
  readExplicitNullableEnum(params, "dateType", dateTypes, filter, fields);
  readExplicitDate(params, "dateFrom", filter, fields);
  readExplicitDate(params, "dateTo", filter, fields);
  readExplicitNullableEnum(params, "amountType", amountTypes, filter, fields);
  readExplicitAmount(params, "amountMin", filter, fields);
  readExplicitAmount(params, "amountMax", filter, fields);
  readExplicitBoolean(params, "regionOnly", filter, fields);
  readExplicitEnum(params, "jointContract", jointContracts, filter, fields);

  const view = params.get("view") || "ALL";
  assertSupported("view", view, views);
  const sort = params.get("sort") || defaultPublicBidListSort(
    view as PublicBidListUrlState["view"],
  );
  assertSortForView(view as PublicBidListUrlState["view"], sort);
  const page = readPositiveInteger(params.get("page"), 1, "page");
  const size = readPositiveInteger(params.get("size"), 10, "size");
  if (!pageSizes.has(size)) throw new TypeError("size has an unsupported value");

  return {
    view: view as PublicBidListUrlState["view"],
    sort: sort as PublicBidListSort,
    keyword: params.get("keyword")?.trim() || undefined,
    successfulBidAmountMin: readResultAmount(params, "successfulBidAmountMin"),
    successfulBidAmountMax: readResultAmount(params, "successfulBidAmountMax"),
    page,
    size: size as PublicBidListUrlState["size"],
    explicitFilter: { fields, filter },
  };
}

/** URL에 실제로 존재한 필드만 개인 snapshot 위에 덮는다. */
export function mergePersonalFilter(
  explicit: ExplicitPersonalBidNoticeFilter,
  snapshot: PersonalBidNoticeFilterSnapshot | null,
): PersonalBidNoticeFilterValues {
  const merged = cloneFilter(snapshot?.filter ?? emptyPersonalBidNoticeFilter());

  for (const field of explicit.fields) {
    assignFilterField(merged, field, explicit.filter[field]);
  }

  return merged;
}

export function buildPublicBidListQuery(
  url: PublicBidListUrlState,
  snapshot: PersonalBidNoticeFilterSnapshot | null,
): PublicBidListQuery {
  const filter = mergePersonalFilter(url.explicitFilter, snapshot);
  const appliesDateFilter = url.view === "ALL";
  return {
    view: url.view,
    sort: url.sort,
    keyword: url.keyword,
    bidTypes: filter.bidTypes,
    regionCodes: filter.regionCodes,
    industryCodes: filter.industryCodes,
    contractMethods: contractMethodsForView(url.view, filter.contractMethods),
    dateType: appliesDateFilter ? filter.dateType ?? undefined : undefined,
    dateFrom: url.view === "CLOSING_SOON" ? undefined : filter.dateFrom ?? undefined,
    dateTo: url.view === "CLOSING_SOON" ? undefined : filter.dateTo ?? undefined,
    amountType: filter.amountMin === null && filter.amountMax === null ? undefined : filter.amountType ?? undefined,
    amountMin: filter.amountMin ?? undefined,
    amountMax: filter.amountMax ?? undefined,
    successfulBidAmountMin: url.view === "RESULT" ? url.successfulBidAmountMin : undefined,
    successfulBidAmountMax: url.view === "RESULT" ? url.successfulBidAmountMax : undefined,
    regionOnly: filter.regionOnly,
    jointContract: filter.jointContract,
    page: url.page,
    size: url.size,
  };
}

/**
 * Backend 개인 기본값은 URL에 쓰지 않는다. 공유·뒤로가기 복원에 필요한
 * URL 전용 값과 사용자가 실제로 명시한 필드만 직렬화한다.
 */
export function serializePublicBidListUrlState(
  url: PublicBidListUrlState,
): URLSearchParams {
  const params = new URLSearchParams();
  if (url.view !== "ALL") params.set("view", url.view);
  params.set("sort", url.sort);
  if (url.keyword) params.set("keyword", url.keyword);
  if (url.view === "RESULT" && url.successfulBidAmountMin !== undefined) params.set("successfulBidAmountMin", String(url.successfulBidAmountMin));
  if (url.view === "RESULT" && url.successfulBidAmountMax !== undefined) params.set("successfulBidAmountMax", String(url.successfulBidAmountMax));
  if (url.page !== 1) params.set("page", String(url.page));
  if (url.size !== 10) params.set("size", String(url.size));

  for (const field of url.explicitFilter.fields) {
    const value = field === "contractMethods"
      ? contractMethodsForView(url.view, url.explicitFilter.filter.contractMethods)
      : url.explicitFilter.filter[field];
    appendExplicitFilter(params, field, value);
  }
  return params;
}

export function defaultPublicBidListSort(
  view: PublicBidListUrlState["view"],
): PublicBidListSort {
  if (view === "ALL") return "noticePublishedAt,desc";
  return view === "RESULT" ? "openAt,desc" : "bidCloseAt,asc";
}

function assertSortForView(
  view: PublicBidListUrlState["view"],
  sort: string,
) {
  const supported = sort === defaultPublicBidListSort(view) ||
    (view === "ALL" && sort === "bidCloseAt,asc");
  if (!supported) throw new TypeError("sort has an unsupported value for view");
}

export function samePublicBidListQuery(
  left: PublicBidListQuery,
  right: PublicBidListQuery,
): boolean {
  return serializePublicBidListQuery(left).toString() ===
    serializePublicBidListQuery(right).toString();
}

function cloneFilter(
  filter: PersonalBidNoticeFilterValues,
): MutablePersonalBidNoticeFilterValues {
  return {
    ...filter,
    bidTypes: [...filter.bidTypes],
    regionCodes: [...filter.regionCodes],
    industryCodes: [...filter.industryCodes],
    contractMethods: [...filter.contractMethods],
  };
}

type MutablePersonalBidNoticeFilterValues = {
  -readonly [Key in keyof PersonalBidNoticeFilterValues]:
    PersonalBidNoticeFilterValues[Key] extends readonly (infer Item)[]
      ? Item[]
      : PersonalBidNoticeFilterValues[Key];
};

function assignFilterField<Key extends PersonalBidNoticeFilterField>(
  target: MutablePersonalBidNoticeFilterValues,
  field: Key,
  value: PersonalBidNoticeFilterValues[Key],
) {
  // 이 대입 한 곳만 URL 명시 필드의 서로 다른 타입을 공통 처리한다.
  target[field] = (Array.isArray(value) ? [...value] : value) as
    MutablePersonalBidNoticeFilterValues[Key];
}

function appendExplicitFilter<Key extends PersonalBidNoticeFilterField>(
  params: URLSearchParams,
  field: Key,
  value: PersonalBidNoticeFilterValues[Key],
) {
  if (Array.isArray(value)) {
    if (value.length === 0) params.set(field, "");
    else value.forEach((item) => params.append(field, String(item)));
    return;
  }
  params.set(field, value === null ? "" : String(value));
}

function readExplicitArray<
  Key extends "bidTypes" | "contractMethods",
>(
  params: URLSearchParams,
  field: Key,
  supported: ReadonlySet<string>,
  filter: MutablePersonalBidNoticeFilterValues,
  fields: PersonalBidNoticeFilterField[],
) {
  if (!params.has(field)) return;
  const values = params.getAll(field).filter(Boolean);
  values.forEach((value) => assertSupported(field, value, supported));
  assignFilterField(filter, field, values as PersonalBidNoticeFilterValues[Key]);
  fields.push(field);
}

function readExplicitStringArray<
  Key extends "regionCodes" | "industryCodes",
>(
  params: URLSearchParams,
  field: Key,
  filter: MutablePersonalBidNoticeFilterValues,
  fields: PersonalBidNoticeFilterField[],
) {
  if (!params.has(field)) return;
  assignFilterField(filter, field, params.getAll(field).filter(Boolean));
  fields.push(field);
}

function readExplicitNullableEnum<
  Key extends "dateType" | "amountType",
>(
  params: URLSearchParams,
  field: Key,
  supported: ReadonlySet<string>,
  filter: MutablePersonalBidNoticeFilterValues,
  fields: PersonalBidNoticeFilterField[],
) {
  if (!params.has(field)) return;
  const value = params.get(field) || null;
  if (value !== null) assertSupported(field, value, supported);
  assignFilterField(filter, field, value as PersonalBidNoticeFilterValues[Key]);
  fields.push(field);
}

function readExplicitEnum<Key extends "jointContract">(
  params: URLSearchParams,
  field: Key,
  supported: ReadonlySet<string>,
  filter: MutablePersonalBidNoticeFilterValues,
  fields: PersonalBidNoticeFilterField[],
) {
  if (!params.has(field)) return;
  const value = params.get(field) || "ALL";
  assertSupported(field, value, supported);
  assignFilterField(filter, field, value as PersonalBidNoticeFilterValues[Key]);
  fields.push(field);
}

function readExplicitDate<Key extends "dateFrom" | "dateTo">(
  params: URLSearchParams,
  field: Key,
  filter: MutablePersonalBidNoticeFilterValues,
  fields: PersonalBidNoticeFilterField[],
) {
  if (!params.has(field)) return;
  const value = params.get(field) || null;
  if (value !== null && !localDatePattern.test(value)) {
    throw new TypeError(`${field} must use YYYY-MM-DD`);
  }
  assignFilterField(filter, field, value);
  fields.push(field);
}

function readExplicitAmount<Key extends "amountMin" | "amountMax">(
  params: URLSearchParams,
  field: Key,
  filter: MutablePersonalBidNoticeFilterValues,
  fields: PersonalBidNoticeFilterField[],
) {
  if (!params.has(field)) return;
  const raw = params.get(field);
  const value = raw ? Number(raw) : null;
  if (value !== null && (!Number.isSafeInteger(value) || value < 0)) {
    throw new TypeError(`${field} must be a non-negative safe integer`);
  }
  assignFilterField(filter, field, value);
  fields.push(field);
}

function readExplicitBoolean<Key extends "regionOnly">(
  params: URLSearchParams,
  field: Key,
  filter: MutablePersonalBidNoticeFilterValues,
  fields: PersonalBidNoticeFilterField[],
) {
  if (!params.has(field)) return;
  const raw = params.get(field);
  if (raw !== "true" && raw !== "false" && raw !== "") {
    throw new TypeError(`${field} must be true or false`);
  }
  assignFilterField(filter, field, raw === "true");
  fields.push(field);
}

function readPositiveInteger(
  raw: string | null,
  fallback: number,
  field: string,
): number {
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new TypeError(`${field} must be a positive integer`);
  }
  return value;
}

function readResultAmount(params: URLSearchParams, name: string): number | undefined {
  const raw = params.get(name);
  if (raw === null || raw === "") return undefined;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 0) throw new TypeError(`${name} must be a non-negative safe integer`);
  return value;
}

function assertSupported(
  field: string,
  value: string,
  supported: ReadonlySet<string>,
) {
  if (!supported.has(value)) throw new TypeError(`${field} has an unsupported value`);
}
