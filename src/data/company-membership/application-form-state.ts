import type { CreateCompanyMembershipRequest } from "./api-types";

export type CompanyMembershipPositionSelection =
  | { readonly kind: "EXISTING"; readonly positionId: number }
  | { readonly kind: "PROPOSED"; readonly name: string }
  | { readonly kind: "NONE" };

export type CompanyMembershipApplicationDraft = {
  readonly companyId: number;
  readonly representative: boolean | null;
  readonly position: CompanyMembershipPositionSelection;
  readonly message: string;
};

export type CompanySearchQueryResult =
  | { readonly valid: true; readonly query: string }
  | { readonly valid: false; readonly reason: "REQUIRED" | "FORMAT" };

export function normalizeCompanySearchQuery(value: string): CompanySearchQueryResult {
  const trimmed = value.trim();
  if (!trimmed) return { valid: false, reason: "REQUIRED" };

  const businessLike = /^[\d\s-]+$/.test(trimmed);
  if (businessLike) {
    const digits = trimmed.replace(/\D/g, "");
    return digits.length === 10
      ? { valid: true, query: digits }
      : { valid: false, reason: "FORMAT" };
  }

  return trimmed.length >= 2
    ? { valid: true, query: trimmed }
    : { valid: false, reason: "FORMAT" };
}

export function buildCompanyMembershipRequest(
  draft: CompanyMembershipApplicationDraft,
): CreateCompanyMembershipRequest | null {
  if (draft.representative === null || draft.message.length > 500) return null;

  const message = draft.message.trim() || undefined;
  if (draft.representative) {
    return { companyId: draft.companyId, representative: true, message };
  }

  if (draft.position.kind === "EXISTING") {
    return {
      companyId: draft.companyId,
      representative: false,
      positionId: draft.position.positionId,
      message,
    };
  }

  if (draft.position.kind === "PROPOSED") {
    const proposedPositionName = draft.position.name.trim();
    if (!proposedPositionName) return null;
    return {
      companyId: draft.companyId,
      representative: false,
      proposedPositionName,
      message,
    };
  }

  return null;
}
