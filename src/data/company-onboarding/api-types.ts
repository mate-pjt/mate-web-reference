export type CompanyDocumentStatus =
  | "UPLOAD_READY"
  | "OCR_PENDING"
  | "OCR_PROCESSING"
  | "OCR_RETRY_WAIT"
  | "OCR_FAILED"
  | "REUPLOAD_REQUIRED"
  | "OCR_SUCCEEDED"
  | "VERIFICATION_PENDING"
  | "VERIFICATION_FAILED"
  | "VERIFICATION_REJECTED"
  | "COMPANY_CONFIRMATION_REQUIRED"
  | "VERIFIED"
  | "REPLACED"
  | "DELETED"
  | "PURGED";

export type CreateCompanyDocumentRequest = {
  readonly documentType: "BUSINESS_REGISTRATION";
  readonly originalFilename: string;
  readonly contentType: string;
  readonly sizeBytes: number;
  readonly sha256: string;
};

export type CreateCompanyDocumentResponse = {
  readonly documentId: string;
  readonly versionId: string;
  readonly versionNumber: number;
  readonly status: CompanyDocumentStatus;
  readonly upload: {
    readonly method: string;
    readonly url: string;
    readonly headers: Readonly<Record<string, string>>;
    readonly expiresAt: string;
  };
  readonly sessionExpiresAt: string;
};

export type CreateCompanyDocumentVersionRequest = Omit<
  CreateCompanyDocumentRequest,
  "documentType"
> & {
  readonly replacesVersionId: string;
};

/** OCR 성공한 동일 문서 revision에서 확인한 법적 기본정보다. */
export type BusinessRegistrationExtractedFields = {
  readonly businessNumber: string;
  readonly companyName: string;
  readonly representativeName: string;
  readonly openingDate: string;
  readonly businessAddress: string;
  readonly issueDate?: string;
  readonly documentKind?: "BUSINESS_REGISTRATION_CERTIFICATE";
};

export type CompanyDocumentProcessingResponse = {
  readonly documentId: string;
  readonly versionId: string;
  readonly versionNumber: number;
  readonly documentType: string;
  readonly status: CompanyDocumentStatus;
  readonly failureCode: string | null;
  readonly canRetry: boolean;
  readonly retryExpiresAt: string | null;
  readonly proposalId: string | null;
  readonly updatedAt: string;
  readonly proposedTelephoneNumber?: string | null;
  readonly extractedFields: BusinessRegistrationExtractedFields | null;
  readonly current: boolean;
};

export type CompanyRegistrationProposalResponse = {
  readonly proposalId: string;
  readonly revision: number;
  readonly documentId: string;
  readonly versionId: string;
  readonly businessNumber: string;
  readonly representativeName: string;
  readonly openingDate: string;
  readonly companyName: string;
  readonly baseAddress: string;
  readonly detailAddress: string | null;
  readonly telephoneNumber: string | null;
  readonly primaryIndustry: {
    readonly code: string;
    readonly name: string;
  } | null;
  readonly primaryIndustrySelectionRequired: boolean;
  readonly performanceLookupFailed?: boolean;
  readonly publicInformationComparison: {
    readonly source: "NARA_COMPANY";
    readonly companyNameDiffers: boolean | null;
    readonly businessAddressDiffers: boolean | null;
  } | null;
  readonly companyProfile: CompanyRegistrationProfileResponse;
  readonly conflict: CompanyRegistrationConflictResponse | null;
  readonly businessNumberCorrection: CompanyRegistrationBusinessNumberCorrectionResponse | null;
};

export type CompanyRegistrationConflictChoice =
  | "REUSE_EXISTING"
  | "CREATE_NEW_VERIFIED";

export type CompanyRegistrationConflictResponse = {
  readonly currentCompanyIndustrySelectionAllowed?: boolean;
  readonly reuseMode?: "VERIFY_CURRENT_COMPANY" | "PROPOSE_MERGE" | null;
  readonly existingCompanyId: number;
  readonly existingCompanyName: string;
  readonly decisionRequired: boolean;
  readonly allowedChoices: readonly CompanyRegistrationConflictChoice[];
};

export type CompanyRegistrationBusinessNumberCorrectionChoice =
  | "CORRECT_CURRENT_UNVERIFIED";

export type CompanyRegistrationBusinessNumberCorrectionResponse = {
  readonly currentCompanyId: number;
  readonly currentCompanyName: string;
  readonly currentBusinessNumber: string;
  readonly certificateBusinessNumber: string;
  readonly decisionRequired: boolean;
  readonly allowedChoices: readonly CompanyRegistrationBusinessNumberCorrectionChoice[];
};

export type CompanyProfileFactStatus = "YES" | "NO" | "UNKNOWN";

export type CompanyCertificationType =
  | "WOMEN_OWNED"
  | "DISABLED_OWNED"
  | "SOCIAL_ENTERPRISE";

export type CompanyRegistrationProfileResponse = {
  readonly businessNumber: string;
  readonly businessNumberSource: string;
  readonly companyName: string | null;
  readonly representativeName: string | null;
  readonly representativeNameSource: string | null;
  readonly openingDate: string | null;
  readonly openingDateSource: string | null;
  readonly baseAddress: string | null;
  readonly detailAddress: string | null;
  readonly telephoneNumber: string | null;
  readonly companyInformationSource: string | null;
  readonly companyInformationCheckedAt: string | null;
  readonly primaryIndustry: {
    readonly code: string;
    readonly name: string;
  } | null;
  readonly registeredIndustries?: readonly Pick<IndustrySearchItemResponse, "industryId" | "code" | "name">[];
  readonly primaryIndustrySource: string | null;
  readonly capability: {
    readonly amountKrw: number | string | null;
    readonly assessmentYear: number | null;
    readonly representativeLicenseStatus: CompanyProfileFactStatus;
    readonly source: string | null;
    readonly sourceSnapshotDate: string | null;
  };
  readonly certifications: Readonly<Record<CompanyCertificationType, {
    readonly status: CompanyProfileFactStatus;
    readonly source: string | null;
    readonly sourceSnapshotDate: string | null;
  }>>;
};

export type PreferredBidNoticeAmountRange =
  | "BELOW_100_MILLION"
  | "FROM_100_MILLION_TO_500_MILLION"
  | "FROM_500_MILLION_TO_1_BILLION"
  | "FROM_1_BILLION_TO_5_BILLION"
  | "AT_LEAST_5_BILLION"
  | "ANY";

export type CompanyRegistrationSelection = {
  readonly preferredBidNoticeAmountRange: PreferredBidNoticeAmountRange;
  readonly representative: boolean;
  readonly positionName?: string;
};

export type DocumentRegistrationChoice =
  | (CompanyRegistrationSelection & {
      readonly verifyCurrentCompanyId?: never;
      readonly conflictChoice?: CompanyRegistrationConflictChoice;
      readonly businessNumberCorrectionChoice?: CompanyRegistrationBusinessNumberCorrectionChoice;
    })
  | {
      readonly verifyCurrentCompanyId: number;
      readonly conflictChoice: "REUSE_EXISTING";
      readonly preferredBidNoticeAmountRange: PreferredBidNoticeAmountRange;
      readonly representative?: never;
      readonly positionName?: never;
      readonly businessNumberCorrectionChoice?: never;
    };

export type CurrentCompanyRegistrationRequest = {
  readonly proposalId: string;
  readonly documentId: string;
  readonly versionId: string;
  readonly revision: number;
  readonly telephoneNumber?: string;
  readonly primaryIndustryCode: string;
  readonly industryCodes?: readonly string[];
  readonly manualProfile?: CompanyRegistrationManualProfileRequest;
} & DocumentRegistrationChoice;

export type UnverifiedCompanyRegistrationRequest = {
  readonly primaryIndustryCode?: string;
  readonly industryCodes?: readonly string[];
  readonly connectionId: string;
  readonly manualProfile?: CompanyRegistrationManualProfileRequest;
} & CompanyRegistrationSelection;

/**
 * 등록 중 직접 입력한 실적이나 금액 없이 답한 면허 여부다. 서버가 회사 등록과 같은 트랜잭션에서 저장한다.
 * 하나라도 저장하지 못하면 회사도 만들어지지 않는다(400 값 오류, 404 업종 없음, 409 중복).
 */
export type CompanyRegistrationManualProfileRequest = {
  /** 시평액을 모르는 경우에만 면허 답변을 따로 보낸다. */
  readonly representativeLicense?: boolean;
  readonly constructionCapability?: {
    readonly industryId: number;
    readonly assessmentSubjectName: string;
    readonly amountKrw: string;
    readonly assessmentYear: number | null;
    readonly representativeLicense: boolean | null;
  };
  /** true=YES, false=NO, null=UNKNOWN. 넣은 종류만 저장한다. */
  readonly publicCertifications?: Partial<Record<CompanyCertificationType, boolean | null>>;
};

export type CompanyRegistrationResult = {
  readonly companyId: number;
  readonly membershipId: number;
  readonly role: string;
  readonly verificationStatus: "UNVERIFIED" | "VERIFIED";
};

export type UnverifiedCompanyRegistrationResponse = CompanyRegistrationResult;

export type VerifiedCompanyRegistrationResponse = CompanyRegistrationResult & {
  readonly documentStatus: string;
  readonly registrationMode: "CREATED" | "CONVERTED";
  readonly positionId: number;
  readonly positionName: string;
  readonly representative: boolean;
  readonly conflict: RegisteredCompanyConflictResponse | null;
};

export type RegisteredCompanyConflictResponse = {
  readonly caseId: number;
  readonly type: "CROSS_COMPANY" | "IN_PLACE_MEMBER_REVIEW";
  readonly status: "REVIEW_PENDING" | "REJECTED" | "APPEAL_SUBMITTED" | "FINALIZED" | "CLEANUP_PENDING" | "CLEANUP_COMPLETED";
  readonly verifiedCompanyId: number;
  readonly sourceCompanyId: number;
  readonly revision: number;
  readonly decisionDueAt: string | null;
};

export type IndustrySearchItemResponse = {
  readonly industryId: number;
  readonly code: string;
  readonly name: string;
  readonly classificationCode: string | null;
  readonly classificationName: string | null;
  readonly categoryCodes: readonly string[];
};

export type IndustrySearchResponse = {
  readonly items: readonly IndustrySearchItemResponse[];
  readonly totalCount: number;
};

export type AccountBusinessConnectionResponse = {
  readonly connectionId: string;
  readonly businessNumber: string;
  readonly connectionStatus: string;
  readonly businessStatus: "ACTIVE" | "SUSPENDED" | "CLOSED" | null;
  readonly verificationStatus: string;
  readonly enrichmentStatus: string;
  readonly primaryIndustry: {
    readonly industryId: number;
    readonly code: string;
    readonly name: string;
    readonly enrichedAt: string;
  } | null;
  readonly companyProfile: CompanyRegistrationProfileResponse;
  readonly enrichmentRun: {
    readonly runId: string;
    readonly status: string;
    readonly totalSteps: number;
    readonly completedSteps: number;
    readonly steps: readonly {
      readonly type: string;
      readonly status: string;
      readonly attemptCount: number;
      readonly nextAttemptAt: string | null;
      readonly completedAt: string | null;
    }[];
  };
  readonly connectedAt: string;
};

export type CurrentPermissionDefinitionResponse = {
  readonly catalogVersion: string;
  readonly categories: readonly {
    readonly code: string;
    readonly name: string;
    readonly permissions: readonly {
      readonly code: string;
      readonly name: string;
      readonly description: string;
    }[];
  }[];
  readonly presets: readonly {
    readonly role: "VIEWER" | "AGENT" | "ADMIN";
    readonly permissionCodes: readonly string[];
  }[];
};
