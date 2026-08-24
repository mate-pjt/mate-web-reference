/**
 * 아직 조회 API가 없는 팀원 목록만 검증하기 위한 UX 전용 데이터다.
 * 권한 정의와 회사 직급은 실제 Backend 응답을 단일 원천으로 사용한다.
 */
export const TEAM_PREVIEW_ONLY = true as const;

export type PreviewRole = "VIEWER" | "AGENT" | "ADMIN";

export const previewMembers = [
  { id: "1", name: "김용찬", email: "owner@example.com", position: "대표자", representative: true, role: "ADMIN", joinedAt: "2024-03-15", lastLoginAt: "2026-08-25 14:32" },
  { id: "2", name: "이영희", email: "younghee@example.com", position: "대리", representative: false, role: "AGENT", joinedAt: "2025-02-18", lastLoginAt: "2026-08-24 09:18" },
  { id: "3", name: "최동욱", email: "dongwook@example.com", position: "사원", representative: false, role: "VIEWER", joinedAt: "2025-11-07", lastLoginAt: "2026-08-21 17:05" },
] as const;

type PermissionPreset = {
  readonly role: PreviewRole;
  readonly permissionCodes: readonly string[];
};

export function permissionCodesForPreset(
  presets: readonly PermissionPreset[],
  role: PreviewRole,
): readonly string[] {
  return presets.find((preset) => preset.role === role)?.permissionCodes ?? [];
}

export function resolvePreviewRole(
  permissionCodes: ReadonlySet<string>,
  presets: readonly PermissionPreset[],
): PreviewRole {
  for (const role of ["ADMIN", "AGENT", "VIEWER"] as const) {
    const required = permissionCodesForPreset(presets, role);
    if (required.length > 0 && required.every((code) => permissionCodes.has(code))) return role;
  }
  return "VIEWER";
}
