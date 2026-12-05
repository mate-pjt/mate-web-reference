import { BidApiMappingError } from "./api-mapper";
import type {
  BidAttachmentListApiResponse,
  BidBaseAmountSectionApiResponse,
  BidConstructionCapabilityApiResponse,
  BidNoticeCorrectionRoundListApiResponse,
  BidPurchaseItemSectionApiResponse,
  BidResultSectionApiResponse,
  PublicBidDetailApiResponse,
  RelatedBidNoticeApiResponse,
} from "./detail-api-types";

export function mapPublicBidDetailResponse(input: unknown): PublicBidDetailApiResponse {
  const payload = readRecord(input, "bid detail");
  readPositiveInteger(payload, "id");
  readRecord(payload.classificationContext, "bid detail classificationContext");
  readRecord(payload.sourceKey, "bid detail sourceKey");
  readRecord(payload.header, "bid detail header");
  readRecord(payload.amount, "bid detail amount");
  readRecord(payload.procedure, "bid detail procedure");
  readRecord(payload.agencies, "bid detail agencies");
  readRecord(payload.eligibility, "bid detail eligibility");
  readRecord(payload.jointSupply, "bid detail jointSupply");
  readRecord(payload.schedule, "bid detail schedule");
  readRecord(payload.originalNotice, "bid detail originalNotice");
  return payload as unknown as PublicBidDetailApiResponse;
}

export function mapBidAttachmentListResponse(input: unknown): BidAttachmentListApiResponse {
  const payload = readRecord(input, "bid attachments");
  readPositiveInteger(payload, "bidNoticeId");
  readArray(payload, "attachments");
  return payload as unknown as BidAttachmentListApiResponse;
}

export function mapBidBaseAmountSectionResponse(input: unknown): BidBaseAmountSectionApiResponse {
  const payload = readRecord(input, "bid base amounts");
  readPositiveInteger(payload, "bidNoticeId");
  readRecord(payload.sectionCollectionState, "bid base amount collection state");
  readArray(payload, "items");
  return payload as unknown as BidBaseAmountSectionApiResponse;
}

export function mapBidPurchaseItemSectionResponse(input: unknown): BidPurchaseItemSectionApiResponse {
  const payload = readRecord(input, "bid purchase items");
  readPositiveInteger(payload, "bidNoticeId");
  readRecord(payload.sectionCollectionState, "bid purchase item collection state");
  readRecord(payload.summary, "bid purchase item summary");
  readArray(payload, "items");
  return payload as unknown as BidPurchaseItemSectionApiResponse;
}

export function mapBidConstructionCapabilityResponse(input: unknown): BidConstructionCapabilityApiResponse {
  const payload = readRecord(input, "bid construction capability limits");
  readPositiveInteger(payload, "bidNoticeId");
  readArray(payload, "limits");
  return payload as unknown as BidConstructionCapabilityApiResponse;
}

export function mapBidResultSectionResponse(input: unknown): BidResultSectionApiResponse {
  const payload = readRecord(input, "bid results");
  readPositiveInteger(payload, "bidNoticeId");
  readRecord(payload.sectionCollectionState, "bid result collection state");
  readArray(payload, "results");
  readArray(payload, "classificationStates");
  return payload as unknown as BidResultSectionApiResponse;
}

export function mapBidNoticeCorrectionRoundListResponse(input: unknown): BidNoticeCorrectionRoundListApiResponse {
  const payload = readRecord(input, "bid notice correction rounds");
  for (const item of readArray(payload, "items")) {
    const round = readRecord(item, "bid notice correction round");
    readPositiveInteger(round, "bidNoticeId");
    if (typeof round.bidNtceOrd !== "string") throw new BidApiMappingError("bidNtceOrd must be a string");
    if (typeof round.current !== "boolean") throw new BidApiMappingError("current must be a boolean");
  }
  return payload as unknown as BidNoticeCorrectionRoundListApiResponse;
}

export function mapRelatedBidNoticeResponse(input: unknown): RelatedBidNoticeApiResponse {
  const payload = readRecord(input, "related bid notices");
  readArray(payload, "items");
  return payload as unknown as RelatedBidNoticeApiResponse;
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

function readPositiveInteger(record: Record<string, unknown>, key: string): number {
  const value = record[key];
  if (!Number.isSafeInteger(value) || (value as number) < 1) {
    throw new BidApiMappingError(`${key} must be a positive integer`);
  }
  return value as number;
}
