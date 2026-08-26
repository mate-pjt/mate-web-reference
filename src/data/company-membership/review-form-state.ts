import type {
  CompanyPermissionDefinitionResponse,
  CompanyPermissionPreset,
} from "../company-team/api-types.ts";
import {
  normalizeExtraPermissionCodes,
  permissionCodesForPreset,
} from "../company-team/permission-selection.ts";

import type {
  ApproveCompanyMembershipRequest,
  CompanyMembershipRequestReviewResponse,
  RejectCompanyMembershipRequest,
} from "./review-api-types";

export type ReviewPositionSelection =
  | { readonly kind: "EXISTING"; readonly positionId: number }
  | { readonly kind: "NEW"; readonly name: string }
  | { readonly kind: "NONE" };

export type MembershipApprovalDraft = {
  readonly representative: boolean;
  readonly position: ReviewPositionSelection;
  readonly preset: CompanyPermissionPreset;
  readonly extraPermissionCodes: ReadonlySet<string>;
};

export function initialMembershipApprovalDraft(
  request: CompanyMembershipRequestReviewResponse,
): MembershipApprovalDraft {
  const position: ReviewPositionSelection = request.requestedRepresentative
    ? { kind: "NONE" }
    : request.requestedPositionId
      ? { kind: "EXISTING", positionId: request.requestedPositionId }
      : request.proposedPositionName
        ? { kind: "NEW", name: request.proposedPositionName }
        : { kind: "NONE" };
  return {
    representative: request.requestedRepresentative,
    position,
    preset: "VIEWER",
    extraPermissionCodes: new Set(),
  };
}

export function buildMembershipApprovalCommand(
  request: CompanyMembershipRequestReviewResponse,
  definitions: CompanyPermissionDefinitionResponse,
  draft: MembershipApprovalDraft,
): ApproveCompanyMembershipRequest | null {
  if (!request.capabilities.canReview) return null;
  if (!request.requestedRepresentative && draft.representative) return null;

  if (draft.representative) {
    if (!request.requestedRepresentative || !request.capabilities.canApproveRepresentative) return null;
    return {
      expectedVersion: request.version,
      representative: true,
      extraPermissionCodes: [],
    };
  }

  if (request.requestedRepresentative && !request.capabilities.canApproveRepresentative) return null;
  if (
    draft.preset !== "VIEWER" &&
    !request.capabilities.canManagePermissions
  ) return null;

  const normalizedExtra = normalizeExtraPermissionCodes(
    definitions,
    draft.preset,
    draft.extraPermissionCodes,
  );
  if (normalizedExtra.size > 0 && !request.capabilities.canManagePermissions) return null;
  if (!isRequestedPosition(request, draft.position) && !request.capabilities.canEditPosition) {
    return null;
  }

  const base = {
    expectedVersion: request.version,
    representative: false,
    preset: draft.preset,
    extraPermissionCodes: [...normalizedExtra],
  } as const;

  if (draft.position.kind === "EXISTING") {
    return { ...base, positionId: draft.position.positionId };
  }
  if (draft.position.kind === "NEW") {
    const positionName = draft.position.name.trim();
    if (!positionName || positionName.length > 30) return null;
    return { ...base, positionName };
  }
  return null;
}

export function isRequestedPosition(
  request: CompanyMembershipRequestReviewResponse,
  selection: ReviewPositionSelection,
): boolean {
  if (selection.kind === "EXISTING") return selection.positionId === request.requestedPositionId;
  if (selection.kind === "NEW") {
    return selection.name.trim() === (request.proposedPositionName ?? "").trim();
  }
  return false;
}

export function buildMembershipRejectionCommand(
  expectedVersion: number,
  reason: string,
): RejectCompanyMembershipRequest | null {
  const normalized = reason.trim();
  if (!normalized || normalized.length > 300) return null;
  return { expectedVersion, reason: normalized };
}

export function selectedPermissionCodes(
  definitions: CompanyPermissionDefinitionResponse,
  preset: CompanyPermissionPreset,
  extraPermissionCodes: ReadonlySet<string>,
): ReadonlySet<string> {
  return new Set([
    ...permissionCodesForPreset(definitions.presets, preset),
    ...normalizeExtraPermissionCodes(definitions, preset, extraPermissionCodes),
  ]);
}
