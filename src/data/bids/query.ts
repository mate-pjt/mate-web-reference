import { contractMethods } from "./contract-methods.ts";
import type { PublicBidListQuery } from "./contracts";

const supportedPageSizes = new Set([10, 20, 30]);
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const supportedViews = new Set(["ALL", "CLOSING_SOON", "RESULT"]);
const supportedDateTypes = new Set([
  "BID_BEGIN",
  "PARTICIPATION_DEADLINE",
  "BID_CLOSE",
]);
const supportedAmountTypes = new Set(["BASE_PRICE", "ESTIMATED_PRICE"]);
const supportedJointContracts = new Set(["ALL", "REQUIRED", "AVAILABLE"]);
const supportedBidTypes = new Set(["CONSTRUCTION", "SERVICE", "GOODS"]);
const supportedContractMethods = new Set<string>(contractMethods);

export function serializePublicBidListQuery(
  query: PublicBidListQuery,
): URLSearchParams {
  validateQuery(query);

  const params = new URLSearchParams({
    view: query.view,
    regionOnly: String(query.regionOnly),
    jointContract: query.jointContract,
    page: String(query.page - 1),
    size: String(query.size),
  });
  // 일반 목록의 게시일 최신순은 서버 기본값을 사용해 이전 버전에서도 요청이 거절되지 않게 한다.
  if (query.sort !== "noticePublishedAt,desc") params.set("sort", query.sort);

  appendOptional(params, "keyword", query.keyword?.trim());
  appendValues(params, "bidTypes", query.bidTypes);
  appendValues(params, "regionCodes", query.regionCodes);
  appendValues(params, "industryCodes", query.industryCodes);
  appendValues(params, "contractMethods", query.contractMethods);
  if (query.view !== "RESULT") appendOptional(params, "dateType", query.dateType);
  appendOptional(params, "dateFrom", query.dateFrom);
  appendOptional(params, "dateTo", query.dateTo);
  appendOptional(params, "amountType", query.amountType);
  appendOptionalNumber(params, "amountMin", query.amountMin);
  appendOptionalNumber(params, "amountMax", query.amountMax);
  appendOptionalNumber(params, "successfulBidAmountMin", query.successfulBidAmountMin);
  appendOptionalNumber(params, "successfulBidAmountMax", query.successfulBidAmountMax);

  return params;
}

function validateQuery(query: PublicBidListQuery) {
  validateEnum("view", query.view, supportedViews);
  validateSort(query);
  validateOptionalEnum("dateType", query.dateType, supportedDateTypes);
  validateOptionalEnum("amountType", query.amountType, supportedAmountTypes);
  validateEnum("jointContract", query.jointContract, supportedJointContracts);
  validateEnumValues("bidTypes", query.bidTypes, supportedBidTypes);
  validateEnumValues(
    "contractMethods",
    query.contractMethods,
    supportedContractMethods,
  );
  if (!Number.isSafeInteger(query.page) || query.page < 1) {
    throw new TypeError("page must be a positive integer");
  }
  if (!supportedPageSizes.has(query.size)) {
    throw new TypeError("size must be one of 10, 20, or 30");
  }
  if (query.regionOnly && query.regionCodes.length === 0) {
    throw new TypeError("regionOnly requires at least one region code");
  }
  if (query.view === "RESULT" && query.dateType) {
    throw new TypeError("RESULT must not include dateType");
  }
  if (
    query.view === "CLOSING_SOON" &&
    (query.dateType || query.dateFrom || query.dateTo)
  ) {
    throw new TypeError("CLOSING_SOON uses its fixed three-day window");
  }
  if (query.view !== "RESULT" && (query.dateFrom || query.dateTo) && !query.dateType) {
    throw new TypeError("dateType is required when a date range is set");
  }
  validateDate("dateFrom", query.dateFrom);
  validateDate("dateTo", query.dateTo);
  if (query.dateFrom && query.dateTo && query.dateFrom > query.dateTo) {
    throw new TypeError("dateFrom cannot be after dateTo");
  }
  if ((query.amountMin !== undefined || query.amountMax !== undefined) && !query.amountType) {
    throw new TypeError("amountType is required when an amount range is set");
  }
  validateAmount("amountMin", query.amountMin);
  validateAmount("amountMax", query.amountMax);
  validateAmount("successfulBidAmountMin", query.successfulBidAmountMin);
  validateAmount("successfulBidAmountMax", query.successfulBidAmountMax);
  if (query.view !== "RESULT" && (query.successfulBidAmountMin !== undefined || query.successfulBidAmountMax !== undefined)) throw new TypeError("successful bid amount requires RESULT");
  if (query.successfulBidAmountMin !== undefined && query.successfulBidAmountMax !== undefined && query.successfulBidAmountMin > query.successfulBidAmountMax) throw new TypeError("successfulBidAmountMin cannot be greater than successfulBidAmountMax");
  if (
    query.amountMin !== undefined &&
    query.amountMax !== undefined &&
    query.amountMin > query.amountMax
  ) {
    throw new TypeError("amountMin cannot be greater than amountMax");
  }
}

function validateSort(query: PublicBidListQuery) {
  if (query.view === "RESULT") {
    if (query.sort !== "openAt,desc") {
      throw new TypeError("RESULT only supports openAt,desc sort");
    }
    return;
  }
  if (query.view === "ALL" && query.sort === "noticePublishedAt,desc") return;
  if (query.sort !== "bidCloseAt,asc") {
    throw new TypeError("sort has an unsupported value for view");
  }
}

function validateEnum(name: string, value: string, supported: ReadonlySet<string>) {
  if (!supported.has(value)) throw new TypeError(`${name} has an unsupported value`);
}

function validateOptionalEnum(
  name: string,
  value: string | undefined,
  supported: ReadonlySet<string>,
) {
  if (value !== undefined) validateEnum(name, value, supported);
}

function validateEnumValues(
  name: string,
  values: readonly string[],
  supported: ReadonlySet<string>,
) {
  values.forEach((value) => validateEnum(name, value, supported));
}

function validateDate(name: string, value?: string) {
  if (value !== undefined && !datePattern.test(value)) {
    throw new TypeError(`${name} must use YYYY-MM-DD`);
  }
}

function validateAmount(name: string, value?: number) {
  if (value !== undefined && (!Number.isSafeInteger(value) || value < 0)) {
    throw new TypeError(`${name} must be a non-negative safe integer`);
  }
}

function appendValues(
  params: URLSearchParams,
  name: string,
  values: readonly string[],
) {
  [...new Set(values)].sort().forEach((value) => params.append(name, value));
}

function appendOptional(
  params: URLSearchParams,
  name: string,
  value?: string,
) {
  if (value) params.set(name, value);
}

function appendOptionalNumber(
  params: URLSearchParams,
  name: string,
  value?: number,
) {
  if (value !== undefined) params.set(name, String(value));
}
