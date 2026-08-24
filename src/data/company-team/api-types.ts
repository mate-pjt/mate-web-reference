export type CompanyPermissionPreset = "VIEWER" | "AGENT" | "ADMIN";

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
