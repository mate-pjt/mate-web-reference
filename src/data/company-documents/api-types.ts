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

export type CompanyDocumentBoxItemResponse = {
  readonly verificationEvidence: boolean;
  readonly documentId: string;
  readonly documentType: string;
  readonly versionId: string;
  readonly versionNumber: number;
  readonly status: CompanyDocumentStatus;
  readonly filename: string;
  readonly contentType: string;
  readonly sizeBytes: number;
  readonly pageCount: number | null;
  readonly uploaderDisplayName: string | null;
  readonly uploadedAt: string;
  readonly modifiedAt: string;
  readonly current: boolean;
};

export type CompanyDocumentBoxPageResponse = {
  readonly content: readonly CompanyDocumentBoxItemResponse[];
  readonly page: number;
  readonly size: number;
  readonly totalElements: number;
  readonly totalPages: number;
};

export type CompanyDocumentProcessingResponse = {
  readonly verificationEvidence: boolean;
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
  readonly extractedFields: {
    readonly businessNumber: string;
    readonly companyName: string;
    readonly representativeName: string;
    readonly openingDate: string;
    readonly businessAddress: string;
  } | null;
  readonly filename: string | null;
  readonly contentType: string | null;
  readonly sizeBytes: number | null;
  readonly pageCount: number | null;
  readonly uploaderAccountId: number | null;
  readonly uploaderDisplayName: string | null;
  readonly uploadedAt: string | null;
  readonly modifiedAt: string | null;
  readonly validFrom: string | null;
  readonly validUntil: string | null;
  readonly current: boolean;
};

export type CompanyDocumentVersionResponse = {
  readonly versionId: string;
  readonly filename: string;
  readonly contentType: string;
  readonly sizeBytes: number;
  readonly pageCount: number | null;
  readonly versionNumber: number;
  readonly uploaderAccountId: number;
  readonly uploaderDisplayName: string | null;
  readonly uploadedAt: string;
  readonly modifiedAt: string;
  readonly validFrom: string | null;
  readonly validUntil: string | null;
  readonly status: CompanyDocumentStatus;
  readonly failureCode: string | null;
  readonly current: boolean;
};

export type CompanyDocumentAccessTicketResponse = {
  readonly url: string;
  readonly expiresAt: string;
};
