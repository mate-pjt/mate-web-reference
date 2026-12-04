import type {
  BidIndustryOption,
  BidRegionOption,
  PersonalBidNoticeFilterSnapshot,
  PublicBidListResult,
  PublicBidListView,
} from "./contracts";
import type { PublicBidListRow } from "@/types/bid";

const bidTypes = ["CONSTRUCTION", "SERVICE", "GOODS"] as const;
const noticeStatuses = ["NORMAL", "MODIFIED", "CANCELLED", "REBID"] as const;
const progressStates = ["UPCOMING", "OPEN", "CLOSED", "RESULT_AVAILABLE", "CANCELLED"] as const;
const contractMethods = ["GENERAL", "LIMITED", "NOMINATION", "PRIVATE"] as const;
const enrichmentStatuses = ["UNKNOWN", "HAS_ROWS", "NO_ROWS", "FETCH_FAILED"] as const;
const regionMappingStatuses = [
  "MATCHED_EXACT",
  "MATCHED_BY_NORMALIZATION",
  "MATCHED_BY_ALIAS",
  "NEEDS_REVIEW",
  "UNMATCHED",
] as const;
const basePublicationStatuses = ["UNCHECKED", "PUBLISHED", "RECHECK_EXHAUSTED"] as const;
const aValueStatuses = [
  "WAITING_BASE_AMOUNT",
  "APPLICABILITY_UNKNOWN",
  "NOT_APPLICABLE",
  "PUBLISHED",
  "RECONCILIATION_REQUIRED",
  "RECHECK_EXHAUSTED",
] as const;
const lowerBoundStatuses = ["PROVIDED", "NOT_PROVIDED"] as const;
const industryReferenceStatuses = ["ACTIVE", "LEGACY_COMPATIBLE", "UNMAPPED"] as const;
const industrySources = ["NOTICE_API", "INDUSTRY_MASTER"] as const;
const resultStatuses = [
  "NOT_PUBLISHED",
  "OPENED",
  "AWARD_PENDING",
  "AWARDED",
  "UNSUCCESSFUL",
  "REBID",
] as const;
const collectionStatuses = [
  "NOT_REQUESTED",
  "PENDING",
  "PROCESSING",
  "SUCCEEDED",
  "PARTIALLY_FAILED",
  "FAILED",
] as const;
const collectionReasonCodes = [
  "NO_COLLECTION_REQUEST",
  "WAITING_FOR_SOURCE",
  "WAITING_FOR_RETRY",
  "SOURCE_PROCESSING",
  "COLLECTION_COMPLETED",
  "CURRENT_RESULT_NOT_CONFIRMED",
  "ITEM_PROCESSING_PARTIALLY_FAILED",
  "EXTERNAL_COLLECTION_FAILED",
  "SOURCE_PROCESSING_FAILED",
  "UPSTREAM_SKIPPED",
  "COLLECTION_ABORTED",
] as const;
const collectionFreshness = ["NO_SUCCESS", "CURRENT", "STALE"] as const;
const rowKinds = ["NOTICE", "CLASSIFICATION"] as const;
const personalFilterSources = ["SAVED", "COMPANY_DEFAULT", "EMPTY_DEFAULT"] as const;
const personalDateTypes = ["BID_BEGIN", "PARTICIPATION_DEADLINE", "BID_CLOSE"] as const;
const personalAmountTypes = ["BASE_PRICE", "ESTIMATED_PRICE"] as const;
const jointContracts = ["ALL", "REQUIRED", "AVAILABLE"] as const;
const localDatePattern = /^\d{4}-\d{2}-\d{2}$/;

export class BidApiMappingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BidApiMappingError";
  }
}

export function mapPublicBidListResponse(
  input: unknown,
  requestedView: PublicBidListView,
): PublicBidListResult {
  const page = readRecord(input, "bid notice page");
  const apiPage = readInteger(page, "page", 0);
  const size = readInteger(page, "size", 1);
  const totalCount = readInteger(page, "totalElements", 0);
  const totalPages = readInteger(page, "totalPages", 0);
  const items = readArray(page, "items").map((item, index) =>
    mapBidNoticeRow(item, requestedView, index),
  );

  return {
    items,
    page: apiPage + 1,
    size,
    totalCount,
    totalPages,
    hasNext: readBoolean(page, "hasNext"),
  };
}

export function mapRegionMetadataResponse(input: unknown): readonly BidRegionOption[] {
  const payload = readRecord(input, "region metadata payload");
  return readArray(payload, "items").map((item, index) => {
    const region = readRecord(item, `regions[${index}]`);
    return {
      code: readString(region, "code"),
      name: readString(region, "name"),
      fullName: readString(region, "fullName"),
      parentCode: readNullableString(region, "parentCode"),
      depth: readInteger(region, "depth", 1),
    };
  });
}

export function mapIndustrySearchResponse(input: unknown): readonly BidIndustryOption[] {
  const payload = readRecord(input, "industry search payload");
  const items = readArray(payload, "items").map((item, index) => {
    const industry = readRecord(item, `industries[${index}]`);
    return {
      code: readString(industry, "code"),
      name: readString(industry, "name"),
      classificationCode: readNullableString(industry, "classificationCode"),
      classificationName: readNullableString(industry, "classificationName"),
      categoryCodes: readArray(industry, "categoryCodes").map((value, categoryIndex) =>
        assertString(value, `industries[${index}].categoryCodes[${categoryIndex}]`),
      ),
    };
  });
  const totalCount = readInteger(payload, "totalCount", 0);
  if (totalCount !== items.length) {
    throw new BidApiMappingError("industry totalCount does not match items length");
  }
  return items;
}

export function mapPersonalBidNoticeFilterResponse(
  input: unknown,
): PersonalBidNoticeFilterSnapshot {
  const payload = readRecord(input, "personal bid notice filter");
  const source = readEnum(payload, "source", personalFilterSources);
  const version = readNullableInteger(payload, "version", 1);
  if (source === "SAVED" && version === null) {
    throw new BidApiMappingError("saved personal filter requires version");
  }
  if (source !== "SAVED" && version !== null) {
    throw new BidApiMappingError("default personal filter must not have version");
  }

  const filter = readRecord(payload.filter, "personal bid notice filter values");
  return {
    source,
    version,
    canImportCompany: readBoolean(payload, "canImportCompany"),
    filter: {
      bidTypes: readEnumArray(filter, "bidTypes", bidTypes),
      regionCodes: readStringArray(filter, "regionCodes"),
      industryCodes: readStringArray(filter, "industryCodes"),
      contractMethods: readEnumArray(filter, "contractMethods", contractMethods),
      dateType: readNullableEnum(filter, "dateType", personalDateTypes),
      dateFrom: readNullableLocalDate(filter, "dateFrom"),
      dateTo: readNullableLocalDate(filter, "dateTo"),
      amountType: readNullableEnum(filter, "amountType", personalAmountTypes),
      amountMin: readNullableInteger(filter, "amountMin", 0),
      amountMax: readNullableInteger(filter, "amountMax", 0),
      regionOnly: readBoolean(filter, "regionOnly"),
      jointContract: readEnum(filter, "jointContract", jointContracts),
    },
  };
}

export function buildClassificationDisplayTitle(
  noticeName: string,
  row: PublicBidListRow["row"],
): string {
  if (row.kind === "CLASSIFICATION" && row.knownClassificationCount >= 2) {
    return `${noticeName} [${row.bidClsfcNo}분류]`;
  }
  return noticeName;
}

function mapBidNoticeRow(
  input: unknown,
  requestedView: PublicBidListView,
  index: number,
): PublicBidListRow {
  const item = readRecord(input, `items[${index}]`);
  const id = readInteger(item, "id", 1);
  const noticeName = readString(item, "noticeName");
  const row = mapListRow(item.row, requestedView, index);
  const resultSummary = mapResultSummary(item.resultSummary, index);
  if (
    requestedView === "RESULT" &&
    (resultSummary === null || resultSummary.status === "NOT_PUBLISHED")
  ) {
    throw new BidApiMappingError(
      `items[${index}].resultSummary must be a published result for RESULT`,
    );
  }

  return {
    rowKey: `${id}:${row.kind}:${row.bidClsfcNo ?? "NOTICE"}`,
    id,
    noticeNumber: readString(item, "bidNtceNo"),
    noticeOrder: readString(item, "bidNtceOrd"),
    noticeName,
    displayTitle: buildClassificationDisplayTitle(noticeName, row),
    bidType: readEnum(item, "bidType", bidTypes),
    status: readEnum(item, "status", noticeStatuses),
    progressState: readEnum(item, "progressState", progressStates),
    noticePublishedAt: readNullableString(item, "noticePublishedAt"),
    qualificationRegistrationDeadlineAt: readNullableString(
      item,
      "bidQualificationRegistrationDeadlineAt",
    ),
    contractMethod: readNullableEnum(item, "contractMethod", contractMethods),
    noticeAgencyName: readNullableString(item, "noticeAgencyName"),
    demandAgencyName: readNullableString(item, "demandAgencyName"),
    bidBeginAt: readNullableString(item, "bidBeginAt"),
    bidCloseAt: readNullableString(item, "bidCloseAt"),
    openAt: readNullableString(item, "openAt"),
    budgetAmount: readNullableNumber(item, "budgetAmount"),
    estimatedPrice: readNullableNumber(item, "estimatedPrice"),
    legacyBasePrice: readNullableNumber(item, "basePrice"),
    baseAmountPublicationStatus: readEnum(
      item,
      "baseAmountPublicationStatus",
      basePublicationStatuses,
    ),
    baseAmountCollectionState: mapCollectionState(
      item.baseAmountCollectionState,
      `items[${index}].baseAmountCollectionState`,
    ),
    aValueAcquisitionStatus: readEnum(item, "aValueAcquisitionStatus", aValueStatuses),
    lowerBoundRate: readNullableNumber(item, "lowerBoundRate"),
    lowerBoundRateStatus: readEnum(item, "lowerBoundRateStatus", lowerBoundStatuses),
    participationRegionStatus: readEnum(
      item,
      "participationRegionStatus",
      enrichmentStatuses,
    ),
    participationRegionCount: readInteger(item, "participationRegionCount", 0),
    participationRegionCollectionState: mapCollectionState(
      item.participationRegionCollectionState,
      `items[${index}].participationRegionCollectionState`,
    ),
    participationRegionDisplayName: readNullableString(
      item,
      "participationRegionDisplayName",
    ),
    participationRegions: mapParticipationRegions(item, index),
    representativeIndustry: mapRepresentativeIndustry(item.representativeIndustry, index),
    industryCount: readInteger(item, "industryCount", 0),
    licenseLimitStatus: readNullableEnum(
      item,
      "licenseLimitStatus",
      enrichmentStatuses,
    ),
    licenseLimitCollectionState: mapCollectionState(
      item.licenseLimitCollectionState,
      `items[${index}].licenseLimitCollectionState`,
    ),
    resultSummary,
    row,
  };
}

function mapListRow(
  input: unknown,
  requestedView: PublicBidListView,
  index: number,
): PublicBidListRow["row"] {
  if (input === null || input === undefined) {
    throw new BidApiMappingError(`items[${index}].row is required for ${requestedView}`);
  }
  const row = readRecord(input, `items[${index}].row`);
  const kind = readEnum(row, "kind", rowKinds);
  const bidClsfcNo = readNullableString(row, "bidClsfcNo");
  const knownClassificationCount = readInteger(row, "knownClassificationCount", 0);

  if (kind === "NOTICE" && bidClsfcNo !== null) {
    throw new BidApiMappingError(`items[${index}].row NOTICE must not have bidClsfcNo`);
  }
  if (kind === "NOTICE" && knownClassificationCount !== 0) {
    throw new BidApiMappingError(
      `items[${index}].row NOTICE must have knownClassificationCount 0`,
    );
  }
  if (kind === "CLASSIFICATION" && (!bidClsfcNo || knownClassificationCount < 1)) {
    throw new BidApiMappingError(
      `items[${index}].row CLASSIFICATION requires bidClsfcNo and a positive count`,
    );
  }

  return {
    kind,
    bidClsfcNo,
    knownClassificationCount,
    baseAmount: readNullableNumber(row, "baseAmount"),
  };
}

function mapParticipationRegions(item: Record<string, unknown>, itemIndex: number) {
  return readArray(item, "participationRegions").map((input, regionIndex) => {
    const region = readRecord(
      input,
      `items[${itemIndex}].participationRegions[${regionIndex}]`,
    );
    return {
      name: readString(region, "name"),
      rawRegionName: readString(region, "rawRegionName"),
      mappingStatus: readEnum(region, "mappingStatus", regionMappingStatuses),
    };
  });
}

function mapRepresentativeIndustry(input: unknown, itemIndex: number) {
  if (input === null || input === undefined) return null;
  const industry = readRecord(input, `items[${itemIndex}].representativeIndustry`);
  return {
    code: readNullableString(industry, "code"),
    name: readString(industry, "name"),
    mappedToMaster: readBoolean(industry, "mappedToMaster"),
    referenceStatus: readEnum(industry, "referenceStatus", industryReferenceStatuses),
    sources: readArray(industry, "sources").map((source, sourceIndex) =>
      assertEnum(
        source,
        industrySources,
        `items[${itemIndex}].representativeIndustry.sources[${sourceIndex}]`,
      ),
    ),
  };
}

function mapResultSummary(input: unknown, itemIndex: number) {
  if (input === null || input === undefined) return null;
  const result = readRecord(input, `items[${itemIndex}].resultSummary`);
  const first = result.openingFirstPlace == null ? null : readRecord(result.openingFirstPlace, `items[${itemIndex}].resultSummary.openingFirstPlace`);
  return {
    bidResultId: readInteger(result, "bidResultId", 1),
    rebidNo: readString(result, "rebidNo"),
    status: readEnum(result, "status", resultStatuses),
    plannedOpenAt: readNullableString(result, "plannedOpenAt"),
    actualOpenAt: readNullableString(result, "actualOpenAt"),
    winnerName: readNullableString(result, "winnerName"),
    openingFirstPlace: first === null ? null : { companyName: readNullableString(first, "companyName"), bidRate: readNullableNumber(first, "bidRate") },
    successfulBidAmount: readNullableNumber(result, "successfulBidAmount"),
    successfulBidRate: readNullableNumber(result, "successfulBidRate"),
    participantCount: readNullableInteger(result, "participantCount", 0),
  };
}

function mapCollectionState(input: unknown, context: string) {
  if (input === null || input === undefined) return null;
  const state = readRecord(input, context);
  return {
    status: readEnum(state, "status", collectionStatuses),
    reasonCode: readEnum(state, "reasonCode", collectionReasonCodes),
    freshness: readEnum(state, "freshness", collectionFreshness),
    lastAttemptedAt: readNullableString(state, "lastAttemptedAt"),
    lastSuccessfulAt: readNullableString(state, "lastSuccessfulAt"),
    sourceVersionAt: readNullableString(state, "sourceVersionAt"),
  };
}

function readRecord(input: unknown, context: string): Record<string, unknown> {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new BidApiMappingError(`${context} must be an object`);
  }
  return input as Record<string, unknown>;
}

function readArray(record: Record<string, unknown>, key: string): readonly unknown[] {
  const value = record[key];
  if (!Array.isArray(value)) throw new BidApiMappingError(`${key} must be an array`);
  return value;
}

function readStringArray(
  record: Record<string, unknown>,
  key: string,
): readonly string[] {
  return readArray(record, key).map((value, index) =>
    assertString(value, `${key}[${index}]`),
  );
}

function readEnumArray<const T extends readonly string[]>(
  record: Record<string, unknown>,
  key: string,
  values: T,
): readonly T[number][] {
  return readArray(record, key).map((value, index) =>
    assertEnum(value, values, `${key}[${index}]`),
  );
}

function readString(record: Record<string, unknown>, key: string): string {
  return assertString(record[key], key);
}

function assertString(value: unknown, context: string): string {
  if (typeof value !== "string") throw new BidApiMappingError(`${context} must be a string`);
  return value;
}

function readNullableString(record: Record<string, unknown>, key: string): string | null {
  const value = record[key];
  if (value === null) return null;
  return assertString(value, key);
}

function readNullableLocalDate(
  record: Record<string, unknown>,
  key: string,
): string | null {
  const value = readNullableString(record, key);
  if (value !== null && !localDatePattern.test(value)) {
    throw new BidApiMappingError(`${key} must use YYYY-MM-DD`);
  }
  return value;
}

function readBoolean(record: Record<string, unknown>, key: string): boolean {
  const value = record[key];
  if (typeof value !== "boolean") throw new BidApiMappingError(`${key} must be a boolean`);
  return value;
}

function readInteger(
  record: Record<string, unknown>,
  key: string,
  minimum: number,
): number {
  const value = record[key];
  if (!Number.isSafeInteger(value) || (value as number) < minimum) {
    throw new BidApiMappingError(`${key} must be an integer greater than or equal to ${minimum}`);
  }
  return value as number;
}

function readNullableInteger(
  record: Record<string, unknown>,
  key: string,
  minimum: number,
): number | null {
  if (record[key] === null) return null;
  return readInteger(record, key, minimum);
}

function readNullableNumber(record: Record<string, unknown>, key: string): number | null {
  const value = record[key];
  if (value === null) return null;
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new BidApiMappingError(`${key} must be a finite number or null`);
  }
  return value;
}

function readEnum<const T extends readonly string[]>(
  record: Record<string, unknown>,
  key: string,
  values: T,
): T[number] {
  return assertEnum(record[key], values, key);
}

function readNullableEnum<const T extends readonly string[]>(
  record: Record<string, unknown>,
  key: string,
  values: T,
): T[number] | null {
  if (record[key] === null) return null;
  return assertEnum(record[key], values, key);
}

function assertEnum<const T extends readonly string[]>(
  value: unknown,
  values: T,
  context: string,
): T[number] {
  if (typeof value !== "string" || !values.includes(value)) {
    throw new BidApiMappingError(`${context} has an unsupported value`);
  }
  return value as T[number];
}
