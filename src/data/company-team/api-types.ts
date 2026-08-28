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
};

export type CompanyTeamMemberResponse = {
  readonly membershipId: number;
  readonly accountId: number;
  readonly displayName: string | null;
  readonly contactEmail: string;
  readonly profileImageUrl: string | null;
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
