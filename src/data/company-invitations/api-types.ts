import type { CompanyPermissionPreset } from "@/data/company-team/api-types";

export type CompanyInvitationEffectiveStatus =
  | "PENDING"
  | "EXPIRED"
  | "ACCEPTED"
  | "DECLINED"
  | "CANCELED";

export type CompanyInvitationDelivery = {
  readonly version: number;
  readonly status: "PENDING" | "SENDING" | "SENT" | "FAILED" | "SUPERSEDED";
};

export type CompanyInvitationPosition = {
  readonly positionId: number | null;
  readonly name: string;
};

export type CompanyInvitationCapabilities = {
  readonly canInvite: boolean;
  readonly canEditPosition: boolean;
  readonly canManagePermissions: boolean;
  readonly canInviteRepresentative: boolean;
};

export type CompanyInvitationResponse = {
  readonly invitationId: number;
  readonly companyId: number;
  readonly companyName: string;
  readonly companyBusinessNumber: string;
  readonly invitedEmail: string;
  readonly inviteeDisplayName: string;
  readonly registeredAccount: boolean;
  readonly representative: boolean;
  readonly position: CompanyInvitationPosition | null;
  readonly role: CompanyPermissionPreset;
  readonly permissions: readonly string[];
  readonly message: string | null;
  readonly status: CompanyInvitationEffectiveStatus;
  readonly version: number;
  readonly expiresAt: string;
  readonly delivery: CompanyInvitationDelivery;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly completedAt: string | null;
};

export type CompanyInvitationPageResponse = {
  readonly content: readonly CompanyInvitationResponse[];
  readonly capabilities: CompanyInvitationCapabilities;
  readonly page: number;
  readonly size: number;
  readonly totalElements: number;
  readonly totalPages: number;
};

export type CreateCompanyInvitationRequest = {
  readonly email: string;
  readonly inviteeDisplayName: string;
  readonly representative: boolean;
  readonly positionId?: number;
  readonly proposedPositionName?: string;
  readonly preset?: CompanyPermissionPreset;
  readonly extraPermissionCodes: readonly string[];
  readonly message?: string;
};

export type UpdateCompanyInvitationRequest = Omit<CreateCompanyInvitationRequest, "email"> & {
  readonly expectedVersion: number;
};

export type CompanyInvitationPreviewResponse = {
  readonly invitationId: number;
  readonly companyId: number;
  readonly companyName: string;
  readonly companyBusinessNumber: string;
  readonly inviteeDisplayName: string;
  readonly representative: boolean;
  readonly position: CompanyInvitationPosition | null;
  readonly role: CompanyPermissionPreset;
  readonly permissions: readonly string[];
  readonly message: string | null;
  readonly version: number;
  readonly expiresAt: string;
  readonly emailMatched: boolean | null;
  readonly canAccept: boolean;
};

export type AcceptedCompanyInvitationResponse = {
  readonly invitationId: number;
  readonly membershipId: number;
  readonly companyId: number;
  readonly position: CompanyInvitationPosition;
  readonly role: CompanyPermissionPreset;
  readonly permissions: readonly string[];
};
