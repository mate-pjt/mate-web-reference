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

/**
 * 현재 Backend가 제공하는 세 필드와 MAT-141이 추가할 문서 판별 결과의 경계다.
 * optional 필드는 응답에 실제로 도입되기 전까지 화면의 필수 판단에 사용하지 않는다.
 */
export type BusinessRegistrationExtractedFields = {
  readonly businessNumber: string;
  readonly representativeName: string;
  readonly openingDate: string;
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
  readonly companyName: string | null;
  readonly baseAddress: string | null;
  readonly detailAddress: string | null;
  readonly telephoneNumber: string | null;
  readonly primaryIndustry: {
    readonly code: string;
    readonly name: string;
  } | null;
  readonly primaryIndustrySelectionRequired: boolean;
};

export type CurrentCompanyRegistrationRequest = {
  readonly proposalId: string;
  readonly documentId: string;
  readonly versionId: string;
  readonly revision: number;
  readonly companyName: string;
  readonly baseAddress?: string;
  readonly detailAddress?: string;
  readonly telephoneNumber?: string;
  readonly primaryIndustryCode: string;
};

export type CompanyRegistrationResponse = {
  readonly companyId: number;
  readonly membershipId: number;
  readonly role: string;
  readonly documentStatus: string;
};

export type AccountBusinessConnectionResponse = {
  readonly connectionId: string;
  readonly businessNumber: string;
  readonly connectionStatus: string;
  readonly verificationStatus: string;
  readonly enrichmentStatus: string;
  readonly primaryIndustry: {
    readonly industryId: number;
    readonly code: string;
    readonly name: string;
    readonly enrichedAt: string;
  } | null;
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
