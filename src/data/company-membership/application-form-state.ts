import type { CreateCompanyMembershipRequest } from "./api-types";

export const MEMBERSHIP_MESSAGE_LIMIT = 150;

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

export function companySearchDisplay(value: string): string {
  if (!/^\d{4,10}$/.test(value)) return value;
  return [value.slice(0, 3), value.slice(3, 5), value.slice(5)].filter(Boolean).join("-");
}

export function companySearchEdit(previous: string, next: string): string {
  const displayed = companySearchDisplay(previous);
  if (displayed === previous) return next;
  // 바뀌지 않은 앞뒤 구간의 자동 구분자만 뺀다. 회사명에 직접 입력한 하이픈은 유지한다.
  const limit = Math.min(displayed.length, next.length);
  let start = 0;
  let end = 0;
  while (start < limit && displayed[start] === next[start]) start++;
  while (start + end < limit && displayed.at(-end - 1) === next.at(-end - 1)) end++;
  const before = next.slice(0, start).replaceAll("-", "");
  const after = next.slice(next.length - end).replaceAll("-", "");
  return before + next.slice(start, next.length - end) + after;
}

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
  if (draft.representative === null || draft.message.length > MEMBERSHIP_MESSAGE_LIMIT) return null;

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
