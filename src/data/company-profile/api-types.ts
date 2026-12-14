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
  /** 사업자 개업일(yyyy-MM-dd). 모르면 null. */
  readonly openingDate?: string | null;
  /** 등록 중 시평액 없이 답한 대표 면허 여부. 답하지 않았으면 null. */
  readonly registrationRepresentativeLicense?: boolean | null;
  /** 프로필 사진을 보여 줄 10분짜리 URL. 사진이 없으면 null. 만료되면 다시 조회한다. */
  readonly profilePhotoUrl?: string | null;
  readonly primaryIndustry: CompanyPrimaryIndustry | null;
  readonly primaryIndustries?: readonly CompanyPrimaryIndustry[];
  readonly updatedAt: string;
};

/** PUT /api/v1/companies/{companyId}/basic-information 요청이다. 모든 key를 보내고 주소·개업일은 null로 비운다. */
export type CompanyBasicInformationUpdateRequest = {
  readonly industryCodes: readonly string[];
  readonly primaryIndustryCode: string;
  readonly address: {
    readonly zipCode: string | null;
    readonly baseAddress: string;
    readonly detailAddress: string | null;
  } | null;
  readonly openingDate: string | null;
};

/** POST /api/v1/companies/{companyId}/profile-photo/upload-sessions 응답이다. upload대로 파일을 올린 뒤 uploadId로 확정한다. */
export type CompanyProfilePhotoUploadSessionResponse = {
  readonly uploadId: string;
  readonly upload: {
    readonly method: string;
    readonly url: string;
    readonly headers: Readonly<Record<string, string>>;
    readonly expiresAt: string;
  };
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
      readonly version: number;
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
    readonly version: number;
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

/** 묶음별 자료 상태. 서버가 판단한 값을 그대로 보여 주고 화면에서 다시 계산하지 않는다. */
export type CompanyProfileDataStatus = "NONE" | "NO_DATA_THIS_YEAR" | "COLLECTING" | "FETCH_FAILED" | "NEW_DATA_PENDING";

/** `GET /api/v1/companies/{companyId}/profile-data-statuses` 응답 data. */
export type CompanyProfileDataStatusesResponse = {
  readonly constructionCapability: CompanyProfileDataStatus;
  readonly publicCertification: CompanyProfileDataStatus;
  readonly publicProcurementPerformance: CompanyProfileDataStatus;
};

export type CompanyProfileEnrichmentRunResponse = {
  readonly id: string;
  readonly status: "PENDING" | "RUNNING" | "COMPLETED" | "CANCELLED";
  readonly totalSteps: number;
  readonly completedSteps: number;
  readonly updatedAt: string;
  readonly steps: readonly { readonly type: string; readonly status: string; readonly attemptCount: number; readonly nextAttemptAt: string | null; readonly completedAt: string | null }[];
};

export type CompanyProfileProposalPageResponse = {
  readonly items: readonly {
    readonly proposalId: string;
    readonly version: number;
    readonly status: "PENDING" | "PARTIALLY_DECIDED" | "DECIDED" | "SUPERSEDED" | "INVALIDATED";
    readonly detectedAt: string;
    readonly items: readonly {
      readonly itemId: string;
      readonly version: number;
      readonly target: { readonly industryName?: string; readonly assessmentSubjectName?: string; readonly type?: string };
      readonly beforeValue: ProfileProposalValue | null;
      readonly afterValue: ProfileProposalValue | null;
      readonly canSelectCapabilityFields?: boolean;
      readonly fieldType: "CAPABILITY_AMOUNT" | "PUBLIC_CERTIFICATION" | "INDUSTRY";
      readonly status: "PENDING" | "ACCEPTED" | "REJECTED" | "SUPERSEDED" | "INVALIDATED";
    }[];
  }[];
  readonly page: number;
  readonly size: number;
  readonly totalElements: number;
  readonly totalPages: number;
};

export type CapabilityField = "AMOUNT_KRW" | "REPRESENTATIVE_LICENSE";

export type ProfileProposalValue = {
  readonly amountKrw?: number | string;
  readonly representativeLicense?: boolean | null;
  readonly assessmentYear?: number | null;
  readonly status?: string;
  readonly present?: boolean;
  readonly industryName?: string | null;
};
export type CapabilityAssessment = CompanyConstructionCapabilityAssessmentsResponse["industries"][number]["assessments"][number];
export type PublicCertification = CompanyPublicCertificationsResponse["items"][number];
export type ProfileProposal = CompanyProfileProposalPageResponse["items"][number];
export type CapabilityWrite = { readonly amountKrw: string; readonly assessmentYear: number | null; readonly representativeLicense: boolean | null };

export type CompanyPublicProcurementPerformancesResponse = {
  readonly fromYear: number;
  readonly toYear: number;
  readonly items: readonly {
    readonly basisYear: number;
    readonly periodType: string;
    readonly periodStart: string;
    readonly periodEnd: string;
    readonly constructionContractCount: number | string;
    readonly constructionContractAmountKrw: number | string;
    readonly linkSystemName: string;
    readonly observedAt: string;
  }[];
};
