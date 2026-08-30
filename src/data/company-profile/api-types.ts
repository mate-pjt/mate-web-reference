export type CompanyPrimaryIndustry = {
  readonly code: string;
  readonly name: string;
};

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
  readonly primaryIndustry: CompanyPrimaryIndustry | null;
  readonly primaryIndustries?: readonly CompanyPrimaryIndustry[];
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

export type CompanyProfileProposalPageResponse = {
  readonly items: readonly {
    readonly proposalId: string;
    readonly status: "PENDING" | "PARTIALLY_DECIDED" | "DECIDED" | "SUPERSEDED";
    readonly detectedAt: string;
    readonly items: readonly {
      readonly itemId: string;
      readonly fieldType: "CAPABILITY_AMOUNT" | "PUBLIC_CERTIFICATION" | "INDUSTRY";
      readonly status: "PENDING" | "ACCEPTED" | "REJECTED" | "SUPERSEDED";
    }[];
  }[];
  readonly page: number;
  readonly size: number;
  readonly totalElements: number;
  readonly totalPages: number;
};
