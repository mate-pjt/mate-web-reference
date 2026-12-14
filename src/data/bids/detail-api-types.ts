import type { PublicContractMethod } from "./contracts";
import type { BidNoticeSectionCollectionStateApiResponse } from "./api-types";

export type BidDetailValueAvailability =
  | "PROVIDED"
  | "NOT_EVALUATED"
  | "SOURCE_NOT_PROVIDED"
  | "NOT_APPLICABLE"
  | "INCOMPLETE_INPUT"
  | "INVALID_SOURCE";

export type PublicBidDetailApiResponse = {
  readonly id: number;
  readonly classificationContext: {
    readonly scope: "NOTICE" | "CLASSIFICATION";
    readonly selectedBidClsfcNo: string | null;
    readonly knownClassificationCount: number;
    readonly classifications: readonly { readonly bidClsfcNo: string }[];
  };
  readonly sourceKey: { readonly bidNtceNo: string; readonly bidNtceOrd: string };
  readonly header: {
    readonly noticeName: string;
    readonly bidType: "CONSTRUCTION" | "SERVICE" | "GOODS";
    readonly status: "NORMAL" | "MODIFIED" | "CANCELLED" | "REBID";
    readonly noticeChangedAt: string | null;
    readonly changeReason: string | null;
    readonly noticeUrl: string | null;
    readonly referenceNumber: string | null;
  };
  readonly amount: {
    readonly budgetAmount: number | null;
    readonly estimatedPrice: number | null;
    readonly vatAmount: number | null;
    readonly projectAmount: number | null;
    readonly projectAmountAvailability: BidDetailValueAvailability;
    readonly priceDecisionMethod: string | null;
    readonly basePrice: number | null;
    readonly baseAmountPublicationStatus: "UNCHECKED" | "PUBLISHED" | "RECHECK_EXHAUSTED";
    readonly baseAmountCollectionState: BidNoticeSectionCollectionStateApiResponse;
    readonly aValueAcquisitionStatus: string;
    readonly aValueCollectionState: BidNoticeSectionCollectionStateApiResponse;
    readonly lowerBoundRate: number | null;
    readonly lowerBoundRateStatus: "PROVIDED" | "NOT_PROVIDED";
    readonly pureConstructionCost: number | null;
    readonly pureConstructionCostAvailability: BidDetailValueAvailability;
  };
  readonly procedure: {
    readonly bidMethod: string | null;
    readonly contractMethod: PublicContractMethod | null;
    readonly successfulBidMethod: string | null;
    readonly successfulBidMethodStandard: string | null;
    readonly internationalBid: BidBooleanMetadata;
    readonly rebidAllowed: BidBooleanMetadata;
    readonly bidSecurityCreditorName: string | null;
  };
  readonly agencies: {
    readonly noticeAgency: {
      readonly name: string | null;
      readonly officerName: string | null;
      readonly officerPhone: string | null;
      readonly officerEmail: string | null;
    };
    readonly demandAgency: { readonly name: string | null; readonly officerEmail: string | null };
    readonly orderingRegionName: string | null;
  };
  readonly eligibility: {
    readonly isLocalRestricted: boolean;
    readonly isIndustryRestricted: boolean;
    readonly isSiteExplanationRequired: boolean;
    readonly isPqRequired: boolean;
    readonly performanceCompetition: BidBooleanMetadata;
    readonly manufacturingRestriction: BidBooleanMetadata;
    readonly mutualMarketEntry: BidBooleanMetadata;
    readonly isDetailedBid: boolean;
    readonly industries: readonly {
      readonly code: string | null;
      readonly name: string;
      readonly mappedToMaster: boolean;
      readonly referenceStatus: "ACTIVE" | "LEGACY_COMPATIBLE" | "UNMAPPED";
      readonly sources: readonly string[];
    }[];
    readonly licenseLimitStatus: "UNKNOWN" | "HAS_ROWS" | "NO_ROWS" | "FETCH_FAILED";
    readonly licenseLimitCollectionState: BidNoticeSectionCollectionStateApiResponse;
    readonly participationRegionStatus: "UNKNOWN" | "HAS_ROWS" | "NO_ROWS" | "FETCH_FAILED";
    readonly participationRegionCollectionState: BidNoticeSectionCollectionStateApiResponse;
    readonly participationRegionDisplayName: string | null;
    readonly participationRegions: readonly {
      readonly name: string;
      readonly rawRegionName: string;
      readonly mappingStatus: string;
    }[];
  };
  readonly jointSupply: {
    readonly methodCode: string | null;
    readonly methodName: string | null;
    readonly agreementReceiptMethod: string | null;
    readonly agreementReceiptType: string;
    readonly agreementDeadlineAt: string | null;
    readonly agreementDeadlineAvailability: string;
    readonly regionalMandatoryStatus: string;
  };
  readonly schedule: {
    readonly noticePublishedAt: string | null;
    readonly bidQualificationRegistrationDeadlineAt: string | null;
    readonly bidBeginAt: string | null;
    readonly bidCloseAt: string | null;
    readonly openAt: string | null;
  };
  readonly originalNotice: { readonly available: boolean; readonly noticeUrl: string | null };
};

export type BidBooleanMetadata = {
  readonly value: boolean | null;
  readonly availability: string;
};

export type BidAttachmentListApiResponse = {
  readonly bidNoticeId: number;
  readonly attachments: readonly {
    readonly attachmentId: number;
    readonly fileOrder: number;
    readonly fileName: string;
    readonly previewType: "PDF" | "IMAGE" | "HWPX" | "SPREADSHEET" | "NONE";
  }[];
};

export type BidBaseAmountSectionApiResponse = {
  readonly bidNoticeId: number;
  readonly businessType: "CONSTRUCTION" | "SERVICE" | "GOODS";
  readonly scope: "NOTICE" | "CLASSIFICATION";
  readonly requestedBidClsfcNo: string | null;
  readonly publicationStatus: "UNCHECKED" | "PUBLISHED" | "RECHECK_EXHAUSTED";
  readonly classificationCatalogAvailability: BidDetailValueAvailability;
  readonly lastCompleteSnapshotAt: string | null;
  readonly sectionCollectionState: BidNoticeSectionCollectionStateApiResponse;
  readonly items: readonly {
    readonly bidClsfcNo: string | null;
    readonly observedAt: string | null;
    readonly availability: BidDetailValueAvailability;
    readonly baseAmount: number | null;
    readonly evaluationBaseAmount: number | null;
    readonly pureConstructionCost: number | null;
    readonly availableAmount: number | null;
    readonly baseAmountOpenedAt: string | null;
    readonly sourceInputAt: string | null;
    readonly reservePriceRangeBeginRate: number | null;
    readonly reservePriceRangeEndRate: number | null;
    readonly difficultyCoefficient: number | null;
    readonly otherGeneralExpenseBaseRate: number | null;
    readonly generalManagementBaseRate: number | null;
    readonly profitBaseRate: number | null;
    readonly laborCostBaseRate: number | null;
    readonly environmentConservationCost: number | null;
    readonly subcontractPaymentGuaranteeFee: number | null;
    readonly remark1: string | null;
    readonly remark2: string | null;
  }[];
};

export type BidPurchaseItemSectionApiResponse = {
  readonly bidNoticeId: number;
  readonly businessType: string;
  readonly status: string;
  readonly sectionCollectionState: BidNoticeSectionCollectionStateApiResponse;
  readonly sourceVersionAt: string | null;
  readonly lastSuccessfulCollectedAt: string | null;
  readonly summary: {
    readonly itemCount: number;
    readonly totalQuantity: number | null;
    readonly totalQuantityAvailability: BidDetailValueAvailability;
    readonly totalAmount: number | null;
    readonly totalAmountAvailability: BidDetailValueAvailability;
    readonly minUnitPrice: number | null;
    readonly maxUnitPrice: number | null;
    readonly unitPriceRangeAvailability: BidDetailValueAvailability;
  };
  readonly items: readonly {
    readonly bidClsfcNo: string;
    readonly productSequenceNo: number;
    readonly itemClassificationNo: string | null;
    readonly itemClassificationName: string | null;
    readonly detailedItemNo: string | null;
    readonly detailedItemName: string | null;
    readonly specification: string | null;
    readonly specificationType: string;
    readonly quantity: number | null;
    readonly unit: string | null;
    readonly unitPrice: number | null;
    readonly unitPriceAvailability: BidDetailValueAvailability;
    readonly deliveryDeadline: string | null;
    readonly deliveryDays: number | null;
    readonly deliveryPlace: string | null;
    readonly deliveryCondition: string | null;
  }[];
  readonly page: number;
  readonly size: number;
  readonly totalElements: number;
  readonly totalPages: number;
};

export type BidConstructionCapabilityApiResponse = {
  readonly bidNoticeId: number;
  readonly limits: readonly {
    readonly groupNo: number;
    readonly sequenceNo: number;
    readonly rawIndustryName: string;
    readonly rawIndustryCode: string;
    readonly requiredAmountKrw: number;
    readonly mappingStatus: string;
    readonly matchedIndustry: { readonly id: number; readonly code: string; readonly name: string } | null;
    readonly displaySubcategoryName: string | null;
  }[];
};

export type BidResultSectionApiResponse = {
  readonly bidNoticeId: number;
  readonly sectionCollectionState: BidNoticeSectionCollectionStateApiResponse;
  readonly completeness: string;
  readonly noticeLevelState: {
    readonly resultStatus: string;
    readonly plannedOpenAt: string | null;
    readonly recheck: BidRecheckApiResponse | null;
  } | null;
  readonly results: readonly {
    readonly bidResultId: number;
    readonly bidClsfcNo: string;
    readonly rbidNo: string;
    readonly resultStatus: string;
    readonly plannedOpenAt: string | null;
    readonly actualOpenAt: string | null;
    readonly participantCount: number | null;
    readonly openingResultMessage: string | null;
    readonly openingFirstPlace: BidResultParticipantApiResponse | null;
    /** 사업자번호를 대조할 수 없거나 이전 응답에 값이 없으면 낙찰자로 표시하지 않는다. */
    readonly openingFirstPlaceIsWinner?: boolean | null;
    readonly winner: {
      readonly companyName: string;
      readonly businessNo: string;
      readonly ceoName: string | null;
      readonly address: string | null;
      readonly phone: string | null;
      readonly successfulBidAmount: number | null;
      readonly successfulBidRate: number | null;
      readonly successfulBidDate: string | null;
    } | null;
    readonly failing: { readonly reason: string | null } | null;
    readonly rebid: {
      readonly previousBidResultId: number;
      readonly previousRbidNo: string;
      readonly reason: string | null;
      readonly bidDeadlineAt: string;
      readonly openAt: string;
    } | null;
    readonly recheck: BidRecheckApiResponse | null;
  }[];
  readonly classificationStates: readonly {
    readonly bidClsfcNo: string;
    readonly completeness: string;
    readonly sectionCollectionState: BidNoticeSectionCollectionStateApiResponse;
  }[];
};

type BidRecheckApiResponse = {
  readonly phase: string;
  readonly status: string;
  readonly nextCheckAt: string | null;
};

type BidResultParticipantApiResponse = {
  readonly rank: string | null;
  readonly companyName: string | null;
  readonly ceoName: string | null;
  readonly bidAt: string | null;
  readonly bidRate: number | null;
  readonly bidAmount: number | null;
  readonly resultRemark: string | null;
};

/** `GET /api/v1/bid-notices/{id}/correction-rounds`: 같은 원본 공고번호의 공개 정정 차수(최신 차수 먼저, 현재 차수 포함). */
export type BidNoticeCorrectionRoundListApiResponse = {
  readonly items: readonly {
    readonly bidNoticeId: number;
    readonly bidNtceNo: string;
    /** 앞자리 0을 보존한 차수 문자열("000"이 최초 공고). 숫자로 바꾸지 않는다. */
    readonly bidNtceOrd: string;
    readonly noticeChangedAt: string | null;
    readonly changeReason: string | null;
    readonly noticePublishedAt: string | null;
    readonly current: boolean;
  }[];
};

export type RelatedBidNoticeApiResponse = {
  readonly relationType: "INDUSTRY" | "DETAILED_ITEM" | "ITEM_CLASSIFICATION" | null;
  readonly items: readonly {
    readonly bidNoticeId: number;
    readonly bidClsfcNo: string | null;
    readonly knownClassificationCount: number;
    readonly noticeName: string;
    readonly bidType: "CONSTRUCTION" | "SERVICE" | "GOODS";
    readonly participationRegionDisplayName: string | null;
    readonly noticePublishedAt: string | null;
    readonly projectAmount: number | null;
    readonly projectAmountAvailability: BidDetailValueAvailability;
  }[];
  readonly page: number;
  readonly size: number;
  readonly hasNext: boolean;
};
