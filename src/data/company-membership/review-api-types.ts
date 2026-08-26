import type { CompanyPermissionPreset } from "@/data/company-team/api-types";

import type { CompanyMembershipRequestStatus } from "./api-types";

export type CompanyMembershipRequestReviewCapabilities = {
  readonly canReview: boolean;
  readonly canEditPosition: boolean;
  readonly canManagePermissions: boolean;
  readonly canApproveRepresentative: boolean;
};

export type CompanyMembershipRequestReviewResponse = {
  readonly requestId: number;
  readonly accountId: number;
  readonly accountName: string | null;
  readonly googleVerifiedEmail: string | null;
  readonly companyId: number;
  readonly requestedRepresentative: boolean;
  readonly requestedPositionId: number | null;
  readonly requestedPositionName: string | null;
  readonly proposedPositionName: string | null;
  readonly message: string | null;
  readonly status: CompanyMembershipRequestStatus;
  readonly version: number;
  readonly rejectionReason: string | null;
  readonly appliedRepresentative: boolean | null;
  readonly appliedPositionId: number | null;
  readonly appliedPositionName: string | null;
  readonly appliedMembershipId: number | null;
  readonly appliedRole: CompanyPermissionPreset | null;
  readonly appliedPermissions: readonly string[];
  readonly capabilities: CompanyMembershipRequestReviewCapabilities;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly completedAt: string | null;
};

export type CompanyMembershipRequestReviewPageResponse = {
  readonly content: readonly CompanyMembershipRequestReviewResponse[];
  readonly page: number;
  readonly size: number;
  readonly totalElements: number;
  readonly totalPages: number;
};

export type ApproveCompanyMembershipRequest = {
  readonly expectedVersion: number;
  readonly representative: boolean;
  readonly positionId?: number;
  readonly positionName?: string;
  readonly preset?: CompanyPermissionPreset;
  readonly extraPermissionCodes: readonly string[];
};

export type RejectCompanyMembershipRequest = {
  readonly expectedVersion: number;
  readonly reason: string;
};
