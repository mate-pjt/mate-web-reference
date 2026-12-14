export type CompanyPermissionPreset = "VIEWER" | "AGENT" | "ADMIN";

export type CurrentCompanyPermissionResponse = {
  readonly membershipId: number;
  readonly companyId: number;
  readonly permissionCodes: readonly string[];
};

export type CompanyPermissionDefinitionResponse = {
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
    readonly role: CompanyPermissionPreset;
    readonly permissionCodes: readonly string[];
  }[];
};

export type CompanyPositionType = "CUSTOM" | "REPRESENTATIVE";

export type CompanyPositionResponse = {
  readonly id: number;
  readonly name: string;
  readonly type: CompanyPositionType;
  readonly system: boolean;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
};

export type DeletedCompanyPositionResponse = {
  readonly positionId: number;
  readonly version: number;
  readonly deletedAt: string;
};

export type CompanyTeamMemberCapabilities = {
  readonly canChangePermissions: boolean;
  readonly canChangePosition: boolean;
  readonly canRemove: boolean;
  readonly canSelfDemote: boolean;
  readonly canLeave: boolean;
  readonly canRequestPermissionChange: boolean;
  readonly canRequestPositionChange: boolean;
  readonly canRequestRemoval: boolean;
  readonly canAppointSelfRepresentative: boolean;
};

export type CompanyTeamMemberResponse = {
  readonly membershipId: number;
  readonly accountId: number;
  readonly displayName: string | null;
  readonly contactEmail: string;
  readonly profileImageUrl: string | null;
  readonly birthDate: string | null;
  readonly mobilePhone: string | null;
  readonly positionId: number;
  readonly positionName: string;
  readonly positionType: CompanyPositionType;
  readonly role: CompanyPermissionPreset;
  readonly permissions: readonly string[];
  readonly joinedAt: string;
  readonly lastLoginAt: string | null;
  readonly version: number;
  readonly capabilities: CompanyTeamMemberCapabilities;
};

export type CompanyTeamMemberPageResponse = {
  readonly content: readonly CompanyTeamMemberResponse[];
  readonly capabilities: {
    readonly canInvite: boolean;
    readonly canReviewRequests: boolean;
    readonly canManagePositions: boolean;
  };
  readonly page: number;
  readonly size: number;
  readonly totalElements: number;
  readonly totalPages: number;
};

export type CompanyMembershipMutationResponse = {
  readonly membershipId: number;
  readonly accountId: number;
  readonly companyId: number;
  readonly role: CompanyPermissionPreset;
  readonly positionId: number;
  readonly positionName: string;
  readonly positionType: CompanyPositionType;
  readonly permissions: readonly string[];
  readonly version: number;
  readonly status: "ACTIVE" | "LEFT" | "REMOVED";
  readonly joinedAt: string;
  readonly endedAt: string | null;
  readonly endedByAccountId: number | null;
  readonly updatedAt: string;
};

export type MembershipChangeKind = "POSITION" | "PERMISSIONS" | "POSITION_AND_PERMISSIONS" | "REMOVE";
export type MembershipChangeStatus = "PENDING" | "APPLIED" | "REJECTED" | "CANCELED" | "INVALIDATED";
export type MembershipChangeProposal =
  | { readonly kind: "POSITION"; readonly positionId: number }
  | { readonly kind: "PERMISSIONS"; readonly permissionCodes: readonly string[] }
  | { readonly kind: "POSITION_AND_PERMISSIONS"; readonly positionId: number; readonly permissionCodes: readonly string[] }
  | { readonly kind: "REMOVE" };
export type MembershipChangeCommand = MembershipChangeProposal & {
  readonly expectedMembershipVersion: number;
  readonly requestKey: string;
};
export type MembershipChangePosition = Pick<CompanyPositionResponse, "id" | "version" | "type" | "name">;
export type MembershipChangeRequest = {
  readonly changeRequestId: number;
  readonly companyId: number;
  readonly targetMembershipId: number;
  readonly kind: MembershipChangeKind;
  readonly status: MembershipChangeStatus;
  readonly requestVersion: number;
  readonly expectedMembershipVersion: number;
  readonly issuerAccountId: number;
  readonly issuerName: string | null;
  readonly beforePosition: MembershipChangePosition;
  readonly beforePermissionCodes: readonly string[];
  readonly proposedPosition: MembershipChangePosition | null;
  readonly proposedPermissionCodes: readonly string[] | null;
  readonly proposedMembershipStatus: string;
  readonly createdAt: string;
  readonly processedAt: string | null;
  readonly processedBy: number | null;
  readonly invalidationReason: string | null;
  readonly appliedMembershipVersion: number | null;
  readonly capabilities: {
    readonly canAccept: boolean;
    readonly canReject: boolean;
    readonly canCancel: boolean;
    readonly blockingReason: string | null;
  };
};
export type MembershipChangePage = {
  readonly content: readonly MembershipChangeRequest[];
  readonly page: number;
  readonly size: number;
  readonly totalElements: number;
  readonly totalPages: number;
};
export type MembershipChangeCreateResult = {
  readonly outcome: "CREATED" | "REUSED" | "NO_CHANGE";
  readonly request: MembershipChangeRequest | null;
  readonly membership: CompanyMembershipMutationResponse | null;
};
