import type { PublicContractMethod } from "../data/bids/contracts";
export type BidStatus = "open" | "closing-soon" | "closed";

export type BidKind = "construction" | "service" | "purchase";

export type Bid = {
  readonly id: string;
  readonly noticeNumber: string;
  readonly title: string;
  readonly organization: string;
  readonly category: string;
  readonly kind: BidKind;
  readonly industry: string;
  readonly contractMethod: string;
  readonly region: string;
  readonly budget: number;
  readonly baseAmount: number;
  readonly estimatedPrice: number;
  readonly publishedAt: string;
  readonly bidStartedAt: string;
  readonly closesAt: string;
  readonly openedAt: string;
  readonly winningCompany: string;
  readonly bidRate: number;
  readonly status: BidStatus;
  readonly recommended: boolean;
  readonly summary: string;
  readonly tags: readonly string[];
};

export type BidNoticeStatus = "NORMAL" | "MODIFIED" | "CANCELLED" | "REBID";

export type BidNoticeProgressState =
  | "UPCOMING"
  | "OPEN"
  | "CLOSED"
  | "RESULT_AVAILABLE"
  | "CANCELLED";

export type BidNoticeEnrichmentStatus =
  | "UNKNOWN"
  | "HAS_ROWS"
  | "NO_ROWS"
  | "FETCH_FAILED";

export type ParticipationRegionMappingStatus =
  | "MATCHED_EXACT"
  | "MATCHED_BY_NORMALIZATION"
  | "MATCHED_BY_ALIAS"
  | "NEEDS_REVIEW"
  | "UNMATCHED";

export type BidResultStatus =
  | "NOT_PUBLISHED"
  | "OPENED"
  | "AWARD_PENDING"
  | "AWARDED"
  | "UNSUCCESSFUL"
  | "REBID";

export type BidNoticeSectionCollectionState = {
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

export type PublicBidListRow = {
  readonly rowKey: string;
  readonly id: number;
  readonly noticeNumber: string;
  readonly noticeOrder: string;
  readonly noticeName: string;
  readonly displayTitle: string;
  readonly bidType: "CONSTRUCTION" | "SERVICE" | "GOODS";
  readonly status: BidNoticeStatus;
  readonly progressState: BidNoticeProgressState;
  readonly noticePublishedAt: string | null;
  readonly qualificationRegistrationDeadlineAt: string | null;
  readonly contractMethod: PublicContractMethod | null;
  readonly noticeAgencyName: string | null;
  readonly demandAgencyName: string | null;
  readonly bidBeginAt: string | null;
  readonly bidCloseAt: string | null;
  readonly openAt: string | null;
  readonly budgetAmount: number | null;
  readonly estimatedPrice: number | null;
  readonly legacyBasePrice: number | null;
  readonly baseAmountPublicationStatus: "UNCHECKED" | "PUBLISHED" | "RECHECK_EXHAUSTED";
  readonly baseAmountCollectionState: BidNoticeSectionCollectionState | null;
  readonly aValueAcquisitionStatus:
    | "WAITING_BASE_AMOUNT"
    | "APPLICABILITY_UNKNOWN"
    | "NOT_APPLICABLE"
    | "PUBLISHED"
    | "RECONCILIATION_REQUIRED"
    | "RECHECK_EXHAUSTED";
  readonly lowerBoundRate: number | null;
  readonly lowerBoundRateStatus: "PROVIDED" | "NOT_PROVIDED";
  readonly participationRegionStatus: BidNoticeEnrichmentStatus;
  readonly participationRegionCount: number;
  readonly participationRegionCollectionState: BidNoticeSectionCollectionState | null;
  readonly participationRegionDisplayName: string | null;
  readonly participationRegions: readonly {
    readonly name: string;
    readonly rawRegionName: string;
    readonly mappingStatus: ParticipationRegionMappingStatus;
  }[];
  readonly representativeIndustry: {
    readonly code: string | null;
    readonly name: string;
    readonly mappedToMaster: boolean;
    readonly referenceStatus: "ACTIVE" | "LEGACY_COMPATIBLE" | "UNMAPPED";
    readonly sources: readonly ("NOTICE_API" | "INDUSTRY_MASTER")[];
  } | null;
  readonly industryCount: number;
  readonly licenseLimitStatus: BidNoticeEnrichmentStatus | null;
  readonly licenseLimitCollectionState: BidNoticeSectionCollectionState | null;
  readonly resultSummary: {
    readonly bidResultId: number;
    readonly rebidNo: string;
    readonly status: BidResultStatus;
    readonly plannedOpenAt: string | null;
    readonly actualOpenAt: string | null;
    readonly winnerName: string | null;
    readonly openingFirstPlace?: { readonly companyName: string | null; readonly bidRate: number | null } | null;
    readonly successfulBidAmount: number | null;
    readonly successfulBidRate: number | null;
    readonly participantCount: number | null;
  } | null;
  readonly row: {
    readonly kind: "NOTICE" | "CLASSIFICATION";
    readonly bidClsfcNo: string | null;
    readonly knownClassificationCount: number;
    readonly baseAmount: number | null;
  };
};
