import type { CompanyPermissionDefinitionResponse, CompanyPermissionPreset } from "../company-team/api-types.ts";
import { normalizeExtraPermissionCodes } from "../company-team/permission-selection.ts";

import type {
  CompanyInvitationResponse,
  CreateCompanyInvitationRequest,
  UpdateCompanyInvitationRequest,
} from "./api-types.ts";

export type InvitationPositionSelection =
  | { readonly kind: "EXISTING"; readonly positionId: number }
  | { readonly kind: "NEW"; readonly name: string }
  | { readonly kind: "NONE" };

export type CompanyInvitationDraft = {
  readonly email: string;
  readonly displayName: string;
  readonly representative: boolean;
  readonly position: InvitationPositionSelection;
  readonly preset: CompanyPermissionPreset;
  readonly extraPermissionCodes: ReadonlySet<string>;
  readonly message: string;
};

export function emptyCompanyInvitationDraft(): CompanyInvitationDraft {
  return {
    email: "",
    displayName: "",
    representative: false,
    position: { kind: "NONE" },
    preset: "VIEWER",
    extraPermissionCodes: new Set(),
    message: "",
  };
}

export function invitationDraftFromResponse(
  invitation: CompanyInvitationResponse,
  definitions: CompanyPermissionDefinitionResponse,
): CompanyInvitationDraft {
  const permissionCodes = new Set(invitation.permissions);
  return {
    email: invitation.invitedEmail,
    displayName: invitation.inviteeDisplayName,
    representative: invitation.representative,
    position: invitation.representative
      ? { kind: "NONE" }
      : invitation.position?.positionId
        ? { kind: "EXISTING", positionId: invitation.position.positionId }
        : invitation.position?.name
          ? { kind: "NEW", name: invitation.position.name }
          : { kind: "NONE" },
    preset: invitation.role,
    extraPermissionCodes: normalizeExtraPermissionCodes(
      definitions,
      invitation.role,
      permissionCodes,
    ),
    message: invitation.message ?? "",
  };
}

export function buildCreateCompanyInvitationRequest(
  draft: CompanyInvitationDraft,
  definitions: CompanyPermissionDefinitionResponse,
): CreateCompanyInvitationRequest | null {
  const email = draft.email.trim();
  if (!isEmail(email)) return null;
  return buildInvitationContent(draft, definitions, { email });
}

export function buildUpdateCompanyInvitationRequest(
  draft: CompanyInvitationDraft,
  definitions: CompanyPermissionDefinitionResponse,
  expectedVersion: number,
): UpdateCompanyInvitationRequest | null {
  if (!Number.isSafeInteger(expectedVersion) || expectedVersion <= 0) return null;
  return buildInvitationContent(draft, definitions, { expectedVersion });
}

function buildInvitationContent<T extends { readonly email: string } | { readonly expectedVersion: number }>(
  draft: CompanyInvitationDraft,
  definitions: CompanyPermissionDefinitionResponse,
  identity: T,
): (T & Omit<CreateCompanyInvitationRequest, "email">) | null {
  const displayName = draft.displayName.trim();
  const message = draft.message.trim();
  if (!displayName || displayName.length > 100 || message.length > 500) return null;

  if (draft.representative) {
    return {
      ...identity,
      inviteeDisplayName: displayName,
      representative: true,
      extraPermissionCodes: [],
      message: message || undefined,
    };
  }

  const normalizedExtra = normalizeExtraPermissionCodes(
    definitions,
    draft.preset,
    draft.extraPermissionCodes,
  );
  const common = {
    ...identity,
    inviteeDisplayName: displayName,
    representative: false,
    preset: draft.preset,
    extraPermissionCodes: [...normalizedExtra],
    message: message || undefined,
  };
  if (draft.position.kind === "EXISTING" && draft.position.positionId > 0) {
    return { ...common, positionId: draft.position.positionId };
  }
  if (draft.position.kind === "NEW") {
    const proposedPositionName = draft.position.name.trim();
    if (!proposedPositionName || proposedPositionName.length > 30) return null;
    return { ...common, proposedPositionName };
  }
  return null;
}

function isEmail(value: string): boolean {
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}
