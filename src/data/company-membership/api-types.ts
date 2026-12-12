export type CompanyVerificationStatus = "LEGACY" | "UNVERIFIED" | "VERIFIED";

export type CompanyMembershipCompanySummaryResponse = {
  readonly companyId: number;
  readonly companyName: string;
  readonly businessNumber: string;
  readonly baseAddress: string | null;
  readonly maskedRepresentativeName: string | null;
  readonly primaryIndustryName?: string | null;
  readonly verificationStatus: CompanyVerificationStatus;
};

export type CompanySearchPageResponse = {
  readonly content: readonly CompanyMembershipCompanySummaryResponse[];
  readonly page: number;
  readonly size: number;
  readonly totalElements: number;
  readonly totalPages: number;
};

export type CompanyMembershipApplicationAvailability =
  | "AVAILABLE"
  | "GOOGLE_VERIFIED_EMAIL_REQUIRED"
  | "ACTIVE_MEMBERSHIP_EXISTS"
  | "PENDING_REQUEST_EXISTS"
  | "PENDING_INVITATION_EXISTS";

export type CompanyMembershipApplicationContextResponse = {
  readonly accountName: string | null;
  readonly googleVerifiedEmail: string | null;
  readonly company: CompanyMembershipCompanySummaryResponse;
  readonly positions: readonly {
    readonly positionId: number;
    readonly name: string;
  }[];
  readonly availability: CompanyMembershipApplicationAvailability;
};

export type CreateCompanyMembershipRequest = {
  readonly companyId: number;
  readonly representative: boolean;
  readonly positionId?: number;
  readonly proposedPositionName?: string;
  readonly message?: string;
};

export type CompanyMembershipRequestStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "CANCELED";

export type CompanyMembershipRequestResponse = {
  readonly requestId: number;
  readonly company: CompanyMembershipCompanySummaryResponse;
  readonly status: CompanyMembershipRequestStatus;
  readonly version: number;
  readonly requestedRepresentative: boolean;
  readonly requestedPositionId: number | null;
  readonly requestedPositionName: string | null;
  readonly proposedPositionName: string | null;
  readonly message: string | null;
  readonly rejectionReason: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly completedAt: string | null;
};
