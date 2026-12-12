import type { CompanyMergeCaseResponse } from "@/data/company-merge/api-types";
import type {
  CompanyPermissionDefinitionResponse,
  CompanyPositionResponse,
} from "@/data/company-team/api-types";

// 기존 권한 코드를 사용하되 이름·분류·역할별 권한 묶음은 UI 전용 예시입니다.
// 실제 백엔드 권한 카탈로그나 정책을 재현하지 않습니다.
export const mockCompanyMergeDefinitions: CompanyPermissionDefinitionResponse = {
  catalogVersion: "ui-only-company-merge-preview",
  categories: [{
    code: "UI_ONLY_COMPANY",
    name: "회사 · UI 미리보기 예시",
    permissions: [
      { code: "COMPANY_INFORMATION_VIEW", name: "회사 정보 조회", description: "회사 정보 조회 표시 예시" },
      { code: "COMPANY_INFORMATION_EDIT", name: "회사 정보 편집", description: "회사 정보 편집 표시 예시" },
      { code: "COMPANY_MEMBER_LIST_VIEW", name: "구성원 조회", description: "구성원 목록 조회 표시 예시" },
      { code: "COMPANY_MEMBER_INVITE", name: "구성원 초대", description: "구성원 초대 표시 예시" },
      { code: "COMPANY_POSITION_MANAGE", name: "직급 관리", description: "직급 관리 표시 예시" },
      { code: "COMPANY_MEMBER_PERMISSION_MANAGE", name: "권한 관리", description: "구성원 권한 관리 표시 예시" },
      { code: "COMPANY_MERGE_REVIEW", name: "회사 합치기 검토", description: "회사 합치기 검토 표시 예시" },
    ],
  }],
  presets: [
    { role: "VIEWER", permissionCodes: ["COMPANY_INFORMATION_VIEW", "COMPANY_MEMBER_LIST_VIEW"] },
    { role: "AGENT", permissionCodes: ["COMPANY_INFORMATION_VIEW", "COMPANY_MEMBER_LIST_VIEW", "COMPANY_MEMBER_INVITE"] },
    { role: "ADMIN", permissionCodes: [
      "COMPANY_INFORMATION_VIEW", "COMPANY_INFORMATION_EDIT", "COMPANY_MEMBER_LIST_VIEW",
      "COMPANY_MEMBER_INVITE", "COMPANY_POSITION_MANAGE", "COMPANY_MEMBER_PERMISSION_MANAGE",
      "COMPANY_MERGE_REVIEW",
    ] },
  ],
};

export const mockCompanyMergePositions: readonly CompanyPositionResponse[] = [
  { id: 3001, name: "사원", type: "CUSTOM", system: false, version: 1, createdAt: "2026-09-01T00:00:00Z", updatedAt: "2026-09-01T00:00:00Z" },
  { id: 3002, name: "부장", type: "CUSTOM", system: false, version: 1, createdAt: "2026-09-01T00:00:00Z", updatedAt: "2026-09-01T00:00:00Z" },
];

export const mockCompanyMergeCase: CompanyMergeCaseResponse = {
  caseId: 9001,
  type: "CROSS_COMPANY",
  status: "REVIEW_PENDING",
  verifiedCompanyId: 2003,
  verifiedCompanyName: "(주)파인엠이에스",
  sourceCompanyId: 2002,
  sourceCompanyName: "(주)파인엠이에스",
  revision: 1,
  reviewRequested: true,
  requestMessage: "기존 구성원과 직접 설정한 회사 정보를 확인하고 합쳐 주세요.",
  manualSettingsDecision: "PENDING",
  decisionDueAt: null,
  rejectedAt: null,
  appealDueAt: null,
  appealSubmittedAt: null,
  finalizedAt: null,
  finalizedMemberCount: null,
  cleanupStartedAt: null,
  cleanupCompletedAt: null,
  // 기존 검토 화면을 조작해 보기 위한 UI 전용 권한 예시입니다.
  actions: {
    canRequest: null,
    canReview: true,
    canEditPosition: true,
    canManagePermissions: true,
    canAssignRepresentative: true,
    canDecideManualSettings: true,
    canApproveRepresentatives: true,
    canReject: true,
    canFinalize: false,
    canAppeal: null,
    canSubmitInquiry: null,
    representativeApprovalState: "NOT_REQUIRED",
  },
  members: [
    { sourceMembershipId: 4001, sourceAccountId: 5001, email: "staff@example.invalid", googleVerifiedEmail: "staff-google@example.invalid", displayName: "김민수", sourcePositionId: 20021, sourcePositionType: "CUSTOM", sourcePositionName: "사원", sourcePermissions: ["COMPANY_INFORMATION_VIEW", "COMPANY_MEMBER_LIST_VIEW"], decision: "PENDING", targetRepresentative: null, targetPositionId: null, targetPositionName: null, permissionPreset: null, extraPermissions: [] },
    { sourceMembershipId: 4002, sourceAccountId: 5002, email: "manager@example.invalid", googleVerifiedEmail: null, displayName: "박지은", sourcePositionId: 20022, sourcePositionType: "CUSTOM", sourcePositionName: "부장", sourcePermissions: ["COMPANY_INFORMATION_VIEW", "COMPANY_MEMBER_LIST_VIEW", "COMPANY_MEMBER_INVITE"], decision: "PENDING", targetRepresentative: null, targetPositionId: null, targetPositionName: null, permissionPreset: null, extraPermissions: [] },
  ],
  manualSettings: {
    userConfirmedIndustryCount: 2,
    manualCapabilityCount: 3,
    manualCertificationCount: 1,
    hasBidNoticePreference: true,
  },
};
