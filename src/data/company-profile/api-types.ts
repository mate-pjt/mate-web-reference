export type CompanyBasicProfileResponse = {
  readonly companyId: number;
  readonly companyName: string;
  readonly businessNumber: string;
  readonly representativeName: string | null;
  readonly verificationStatus: string;
  readonly address: {
    readonly zipCode: string | null;
    readonly baseAddress: string | null;
    readonly detailAddress: string | null;
  } | null;
  readonly telephoneNumber: string | null;
  readonly establishedYear: number | null;
  readonly primaryIndustry: {
    readonly code: string;
    readonly name: string;
  } | null;
  readonly updatedAt: string;
};

export type CompanyContactInformationResponse = {
  readonly telephoneNumber: string | null;
  readonly updatedAt: string;
};

export type CompanyConstructionCapabilityAssessmentsResponse = {
  readonly asOf: string | null;
  readonly representativeStatus: "SELECTED" | "NONE" | "UNDETERMINED";
  readonly representativeAssessmentId: string | null;
  readonly industries: readonly {
    readonly industryId: number;
    readonly industryCode: string;
    readonly industryName: string;
    readonly assessments: readonly {
      readonly assessmentId: string;
      readonly assessmentSubjectName: string;
      readonly amountKrw: number | string;
      readonly assessmentYear: number | null;
      readonly representativeLicense: boolean | null;
    }[];
  }[];
  readonly unmappedObservationCount: number;
};

export type CompanyPublicCertificationsResponse = {
  readonly items: readonly {
    readonly type: "WOMEN_OWNED" | "DISABLED_OWNED" | "SOCIAL_ENTERPRISE";
    readonly status: "YES" | "NO" | "UNKNOWN";
    readonly snapshotDate: string | null;
  }[];
};

export type PreferredBidNoticeAmountRange =
  | "BELOW_100_MILLION"
  | "FROM_100_MILLION_TO_500_MILLION"
  | "FROM_500_MILLION_TO_1_BILLION"
  | "FROM_1_BILLION_TO_5_BILLION"
  | "AT_LEAST_5_BILLION"
  | "ANY";

export type CompanyBidNoticePreferenceResponse = {
  readonly preferredBidNoticeAmountRange: PreferredBidNoticeAmountRange | null;
};

export type CompanyProfileEnrichmentRunResponse = {
  readonly id: string;
  readonly status: "PENDING" | "RUNNING" | "COMPLETED" | "CANCELLED";
  readonly totalSteps: number;
  readonly completedSteps: number;
  readonly updatedAt: string;
};

export type CompanyProfileProposalStatus = "PENDING" | "PARTIALLY_DECIDED" | "DECIDED" | "SUPERSEDED";

export type CompanyProfileProposalItemStatus = "PENDING" | "ACCEPTED" | "REJECTED" | "SUPERSEDED";

export type CompanyProfileProposalBasicField =
  | "COMPANY_NAME"
  | "REPRESENTATIVE_NAME"
  | "OPENING_DATE"
  | "BASE_ADDRESS";

export type CompanyProfileProposalSourceResponse = {
  readonly type: "G2B_REPORT" | "NARA_REGISTERED_INDUSTRIES" | "BUSINESS_REGISTRATION_CERTIFICATE";
  readonly snapshotId: string | null;
  readonly snapshotDate: string | null;
  readonly runId: string | null;
  readonly documentId: string | null;
  readonly documentVersionId: string | null;
  readonly versionNumber: number | null;
  readonly issueDate: string | null;
};

export type CompanyProfileProposalTargetResponse = {
  readonly basicField?: CompanyProfileProposalBasicField;
  readonly industryId?: number;
  readonly industryCode?: string;
  readonly industryName?: string;
  readonly assessmentSubjectName?: string;
  readonly type?: "WOMEN_OWNED" | "DISABLED_OWNED" | "SOCIAL_ENTERPRISE";
};

export type CompanyProfileProposalValueResponse = {
  readonly basicInformation?: {
    readonly value: string;
  };
  readonly amountKrw?: number | string;
  readonly representativeLicense?: boolean | null;
  readonly assessmentYear?: number | null;
  readonly status?: "YES" | "NO" | "UNKNOWN" | "SELECTED" | "NONE" | "UNDETERMINED";
  readonly present?: boolean;
  readonly industryId?: number | null;
  readonly industryName?: string | null;
};

export type CompanyProfileProposalItemResponse = {
  readonly itemId: string;
  readonly version: number;
  readonly fieldType: "CAPABILITY_AMOUNT" | "PUBLIC_CERTIFICATION" | "INDUSTRY" | "BASIC_INFORMATION";
  readonly industryItemType: "MEMBERSHIP" | "REPRESENTATIVE_STATE" | null;
  readonly action: "ADD" | "UPDATE" | "REMOVE";
  readonly status: CompanyProfileProposalItemStatus;
  readonly target: CompanyProfileProposalTargetResponse;
  readonly beforeValue: CompanyProfileProposalValueResponse | null;
  readonly afterValue: CompanyProfileProposalValueResponse | null;
  readonly currentTargetVersion: number;
  readonly currentValue: CompanyProfileProposalValueResponse | null;
  readonly decidedAt: string | null;
};

export type CompanyProfileProposalResponse = {
  readonly proposalId: string;
  readonly status: CompanyProfileProposalStatus;
  readonly version: number;
  readonly source: CompanyProfileProposalSourceResponse;
  readonly detectedAt: string;
  readonly items: readonly CompanyProfileProposalItemResponse[];
};

export type CompanyProfileProposalPageResponse = {
  readonly items: readonly CompanyProfileProposalResponse[];
  readonly page: number;
  readonly size: number;
  readonly totalElements: number;
  readonly totalPages: number;
};

export type CompanyProfileProposalDecision = "ACCEPT" | "REJECT";

export type CompanyProfileProposalDecisionRequest = {
  readonly items: readonly {
    readonly itemId: string;
    readonly decision: CompanyProfileProposalDecision;
    readonly expectedVersion: number;
  }[];
};

export type CompanyProfileProposalConflictReason =
  | "ITEM_VERSION_CONFLICT"
  | "ITEM_ALREADY_DECIDED"
  | "ITEM_SUPERSEDED"
  | "TARGET_STALE"
  | "INDUSTRY_FINAL_STATE_CONFLICT";

export type CompanyProfileProposalDecisionResponse = {
  readonly conflictReason: CompanyProfileProposalConflictReason | null;
  readonly proposal: CompanyProfileProposalResponse;
};
