import type {
  PublicBidAmountType,
  PublicBidDateType,
  PublicBidJointContract,
  PublicBidType,
  PublicContractMethod,
} from "./contracts";

export type BidApiCommonResponse<T> = {
  readonly isSuccess: boolean;
  readonly data?: T;
  readonly code?: string;
  readonly message?: string;
  readonly traceId?: string;
  readonly retryAfterSeconds?: number;
};

export type BidNoticeListApiResponse = {
  readonly items: readonly BidNoticeSummaryApiResponse[];
  readonly page: number;
  readonly size: number;
  readonly totalElements: number;
  readonly totalPages: number;
  readonly hasNext: boolean;
};

export type BidNoticeSummaryApiResponse = {
  readonly id: number;
  readonly bidNtceNo: string;
  readonly bidNtceOrd: string;
  readonly noticeName: string;
  readonly bidType: PublicBidType;
  readonly status: "NORMAL" | "MODIFIED" | "CANCELLED" | "REBID";
  readonly progressState:
    | "UPCOMING"
    | "OPEN"
    | "CLOSED"
    | "RESULT_AVAILABLE"
    | "CANCELLED";
  readonly noticePublishedAt: string | null;
  readonly bidQualificationRegistrationDeadlineAt: string | null;
  readonly contractMethod: PublicContractMethod | null;
  readonly noticeAgencyName: string | null;
  readonly demandAgencyName: string | null;
  readonly bidBeginAt: string | null;
  readonly bidCloseAt: string | null;
  readonly openAt: string | null;
  readonly budgetAmount: number | null;
  readonly estimatedPrice: number | null;
  readonly basePrice: number | null;
  readonly baseAmountPublicationStatus:
    | "UNCHECKED"
    | "PUBLISHED"
    | "RECHECK_EXHAUSTED";
  readonly baseAmountCollectionState: BidNoticeSectionCollectionStateApiResponse | null;
  readonly aValueAcquisitionStatus:
    | "WAITING_BASE_AMOUNT"
    | "APPLICABILITY_UNKNOWN"
    | "NOT_APPLICABLE"
    | "PUBLISHED"
    | "RECONCILIATION_REQUIRED"
    | "RECHECK_EXHAUSTED";
  readonly lowerBoundRate: number | null;
  readonly lowerBoundRateStatus: "PROVIDED" | "NOT_PROVIDED";
  readonly participationRegionStatus:
    | "UNKNOWN"
    | "HAS_ROWS"
    | "NO_ROWS"
    | "FETCH_FAILED";
  readonly participationRegionCount: number;
  readonly participationRegionCollectionState: BidNoticeSectionCollectionStateApiResponse | null;
  readonly participationRegionDisplayName: string | null;
  readonly participationRegions: readonly ParticipationRegionApiResponse[];
  readonly representativeIndustry: IndustrySummaryApiResponse | null;
  readonly industryCount: number;
  readonly licenseLimitStatus:
    | "UNKNOWN"
    | "HAS_ROWS"
    | "NO_ROWS"
    | "FETCH_FAILED"
    | null;
  readonly licenseLimitCollectionState: BidNoticeSectionCollectionStateApiResponse | null;
  readonly resultSummary: BidNoticeResultSummaryApiResponse | null;
  readonly row: BidNoticeListRowApiResponse | null;
};

export type BidNoticeListRowApiResponse = {
  readonly kind: "NOTICE" | "CLASSIFICATION";
  readonly bidClsfcNo: string | null;
  readonly knownClassificationCount: number;
  readonly baseAmount: number | null;
};

export type ParticipationRegionApiResponse = {
  readonly name: string;
  readonly rawRegionName: string;
  readonly mappingStatus:
    | "MATCHED_EXACT"
    | "MATCHED_BY_NORMALIZATION"
    | "MATCHED_BY_ALIAS"
    | "NEEDS_REVIEW"
    | "UNMATCHED";
};

export type IndustrySummaryApiResponse = {
  readonly code: string | null;
  readonly name: string;
  readonly mappedToMaster: boolean;
  readonly referenceStatus: "ACTIVE" | "LEGACY_COMPATIBLE" | "UNMAPPED";
  readonly sources: readonly ("NOTICE_API" | "INDUSTRY_MASTER")[];
};

export type BidNoticeResultSummaryApiResponse = {
  readonly bidResultId: number;
  readonly rebidNo: string;
  readonly status:
    | "NOT_PUBLISHED"
    | "OPENED"
    | "AWARD_PENDING"
    | "AWARDED"
    | "UNSUCCESSFUL"
    | "REBID";
  readonly plannedOpenAt: string | null;
  readonly actualOpenAt: string | null;
  readonly winnerName: string | null;
  readonly openingFirstPlace?: { readonly companyName: string | null; readonly bidRate: number | null } | null;
  readonly successfulBidAmount: number | null;
  readonly successfulBidRate: number | null;
  readonly participantCount: number | null;
};

export type BidNoticeSectionCollectionStateApiResponse = {
  readonly status:
    | "NOT_REQUESTED"
    | "PENDING"
    | "PROCESSING"
    | "SUCCEEDED"
    | "PARTIALLY_FAILED"
    | "FAILED";
  readonly reasonCode:
    | "NO_COLLECTION_REQUEST"
    | "WAITING_FOR_SOURCE"
    | "WAITING_FOR_RETRY"
    | "SOURCE_PROCESSING"
    | "COLLECTION_COMPLETED"
    | "CURRENT_RESULT_NOT_CONFIRMED"
    | "ITEM_PROCESSING_PARTIALLY_FAILED"
    | "EXTERNAL_COLLECTION_FAILED"
    | "SOURCE_PROCESSING_FAILED"
    | "UPSTREAM_SKIPPED"
    | "COLLECTION_ABORTED";
  readonly freshness: "NO_SUCCESS" | "CURRENT" | "STALE";
  readonly lastAttemptedAt: string | null;
  readonly lastSuccessfulAt: string | null;
  readonly sourceVersionAt: string | null;
};

export type RegionMetadataListApiResponse = {
  readonly items: readonly RegionMetadataApiResponse[];
};

export type RegionMetadataApiResponse = {
  readonly code: string;
  readonly name: string;
  readonly fullName: string;
  readonly parentCode: string | null;
  readonly depth: number;
};

export type IndustrySearchApiResponse = {
  readonly items: readonly IndustryApiResponse[];
  readonly totalCount: number;
};

export type IndustryApiResponse = {
  readonly code: string;
  readonly name: string;
  readonly classificationCode: string | null;
  readonly classificationName: string | null;
  readonly categoryCodes: readonly string[];
};

export type PersonalBidNoticeFilterSource =
  | "SAVED"
  | "COMPANY_DEFAULT"
  | "EMPTY_DEFAULT";

export type PersonalBidNoticeFilterApiResponse = {
  readonly source: PersonalBidNoticeFilterSource;
  readonly version: number | null;
  readonly canImportCompany: boolean;
  readonly filter: PersonalBidNoticeFilterValuesApiResponse;
};

export type PersonalBidNoticeFilterValuesApiResponse = {
  readonly bidTypes: readonly PublicBidType[];
  readonly regionCodes: readonly string[];
  readonly industryCodes: readonly string[];
  readonly contractMethods: readonly PublicContractMethod[];
  readonly dateType: PublicBidDateType | null;
  readonly dateFrom: string | null;
  readonly dateTo: string | null;
  readonly amountType: PublicBidAmountType | null;
  readonly amountMin: number | null;
  readonly amountMax: number | null;
  readonly regionOnly: boolean;
  readonly jointContract: PublicBidJointContract;
};

export type SavePersonalBidNoticeFilterApiRequest = {
  readonly expectedVersion: number | null;
  readonly filter: PersonalBidNoticeFilterValuesApiResponse;
};

export type PersonalBidNoticeFilterVersionApiRequest = {
  readonly expectedVersion: number | null;
};
