import type { CompanyBasicProfileResponse, CompanyConstructionCapabilityAssessmentsResponse, CompanyPublicCertificationsResponse, ProfileProposal, PreferredBidNoticeAmountRange } from "@/data/company-profile/api-types";
import type { CompanyDocumentBoxItemResponse, CompanyDocumentProcessingResponse, CompanyDocumentVersionResponse } from "@/data/company-documents/api-types";
import type { CompanyPermissionDefinitionResponse, CompanyPositionResponse, CompanyTeamMemberResponse } from "@/data/company-team/api-types";
import type { CompanyMergeCaseResponse, CompanyMergeMemberDraftRequest } from "@/data/company-merge/api-types";
import type { AccountBusinessConnectionResponse, CompanyRegistrationProfileResponse } from "@/data/company-onboarding/api-types";
import type { CompanyInvitationResponse } from "@/data/company-invitations/api-types";
import type { ApproveCompanyMembershipRequest, CompanyMembershipRequestReviewResponse } from "@/data/company-membership/review-api-types";
import type { CompanyMembershipRequestResponse } from "@/data/company-membership/api-types";

/** Only consumed by the opt-in /preview/live transport. Never an API fallback. */
export const companyFixtureIds = {
  companyId: 77, accountId: 42, membershipId: 12, memberId: 13, caseId: 3,
  documentId: "11111111-1111-4111-8111-111111111111",
  versionId: "22222222-2222-4222-8222-222222222222",
  proposalId: "33333333-3333-4333-8333-333333333333",
} as const;

export const companyFixtureScenarios = [
  "company-profile", "company-unverified", "company-updates", "company-large-amount", "company-empty-capabilities",
  "documents", "documents-empty", "document-detail", "document-ocr-error",
  "document-entry-unreadable", "document-entry-retry", "document-entry-expired", "document-entry-upload-error", "document-entry-read-error", "document-entry-verified",
  "document-delete-error", "document-delete-locked", "document-delete-conflict", "document-unrelated", "document-unverified",
  "team", "team-position-conflict", "team-empty", "team-viewer", "team-member", "team-invitations", "team-requests", "team-mixed",
  "merge", "merge-four-members", "merge-request", "merge-source", "merge-rejected", "merge-completed", "merge-empty",
  "onboarding-number", "onboarding-number-result", "onboarding-number-verified", "onboarding-number-closed", "onboarding-document", "onboarding-document-ocr", "onboarding-document-verification", "onboarding-find", "onboarding-find-empty",
  "onboarding-invitation", "onboarding-invitation-wrong-account", "onboarding-pending", "onboarding-rejected", "onboarding-invitation-pending",
] as const;

const now = "2026-03-24T14:32:00+09:00";
const future = "2099-03-31T14:32:00+09:00";
const codes = [
  "COMPANY_INFORMATION_VIEW", "COMPANY_INFORMATION_EDIT", "COMPANY_INFORMATION_REFRESH_REQUEST", "COMPANY_INFORMATION_CHANGE_REVIEW",
  "COMPANY_MEMBER_LIST_VIEW", "COMPANY_MEMBER_INVITE", "COMPANY_MEMBERSHIP_REQUEST_REVIEW", "COMPANY_POSITION_MANAGE",
  "COMPANY_MEMBER_PROFILE_EDIT", "COMPANY_MEMBER_PERMISSION_MANAGE", "COMPANY_MEMBER_REMOVE",
  "COMPANY_MERGE_REQUEST", "COMPANY_MERGE_REVIEW", "COMPANY_APPEAL_SUBMIT", "COMPANY_VERIFICATION_DOCUMENT_MANAGE",
];
const definitions: CompanyPermissionDefinitionResponse = {
  catalogVersion: "preview-2026-10-20",
  categories: [
    { code: "COMPANY_INFORMATION", name: "회사 정보", permissions: [...codes.slice(0, 4), codes[14]].map((code, index) => ({ code, name: ["회사 정보 조회", "회사 정보 수정", "회사 정보 최신화 요청", "수집된 변경사항 반영·거절", "회사 인증 서류 제출·교체"][index], description: "미리보기 권한" })) },
    { code: "MEMBER_MANAGEMENT", name: "직원 관리", permissions: codes.slice(4, 11).map((code, index) => ({ code, name: ["구성원 목록 조회", "직원 초대", "소속 신청 승인·거절", "직급 생성·이름 변경·삭제", "팀원 정보 편집", "팀원 권한 변경", "팀원 내보내기"][index], description: "미리보기 권한" })) },
    { code: "COMPANY_VERIFICATION_AND_MERGE", name: "회사 인증·합치기", permissions: codes.slice(11, 14).map((code, index) => ({ code, name: ["회사 합치기 신청", "회사 합치기 승인·거절", "이의제기 제출"][index], description: "미리보기 권한" })) },
  ],
  presets: [{ role: "VIEWER", permissionCodes: [codes[0], codes[4]] }, { role: "AGENT", permissionCodes: [...codes.slice(0, 4), codes[4]] }, { role: "ADMIN", permissionCodes: codes }],
};

export { definitions as previewPermissionDefinitions };

const basicProfile: CompanyBasicProfileResponse = {
  companyId: 77, companyName: "(주)파인엠이에스", businessNumber: "3058178663", representativeName: "김용찬", verificationStatus: "VERIFIED",
  address: { zipCode: null, baseAddress: "대전광역시 대덕구", detailAddress: null },
  telephoneNumber: "042-475-7731", establishedYear: 2009,
  primaryIndustry: { code: "4991", name: "지붕판금·건축물조립" }, updatedAt: now,
};
const initialPositions: CompanyPositionResponse[] = [
  { id: 1, name: "대표", type: "REPRESENTATIVE", system: true, version: 1, createdAt: now, updatedAt: now },
  { id: 2, name: "사원", type: "CUSTOM", system: false, version: 1, createdAt: now, updatedAt: now },
  { id: 3, name: "이사", type: "CUSTOM", system: false, version: 1, createdAt: now, updatedAt: now },
];
const memberCapabilities = { canChangePermissions: true, canChangePosition: true, canRemove: true, canSelfDemote: false, canLeave: false, canRequestPermissionChange: false, canRequestPositionChange: false, canRequestRemoval: false, canAppointSelfRepresentative: false };
const initialMembers: CompanyTeamMemberResponse[] = [
  { membershipId: 12, accountId: 42, displayName: "김용찬", contactEmail: "finemes09@gmail.com", profileImageUrl: null, birthDate: null, mobilePhone: null, positionId: 1, positionName: "대표", positionType: "REPRESENTATIVE", role: "ADMIN", permissions: codes, joinedAt: "2024-03-15T09:00:00+09:00", lastLoginAt: now, version: 1, capabilities: { ...memberCapabilities, canRemove: false, canSelfDemote: true } },
  { membershipId: 13, accountId: 43, displayName: "김인중", contactEmail: "injoong928@gmail.com", profileImageUrl: null, birthDate: "1994-09-28", mobilePhone: "01000000000", positionId: 2, positionName: "사원", positionType: "CUSTOM", role: "VIEWER", permissions: [codes[0], codes[4]], joinedAt: "2024-03-15T09:00:00+09:00", lastLoginAt: now, version: 1, capabilities: memberCapabilities },
];

const industryCatalog = [
  { ...basicProfile.primaryIndustry!, industryId: 8 },
  { code: "TEST-IND-02", name: "실내건축공사업", industryId: 9 },
  { code: "TEST-IND-03", name: "철근콘크리트공사업", industryId: 10 },
  { code: "TEST-IND-04", name: "도장·습식·방수·석공사업", industryId: 11 },
  { code: "TEST-IND-05", name: "조경식재·시설물공사업", industryId: 12 },
  { code: "TEST-IND-06", name: "상·하수도설비공사업", industryId: 13 },
];
export { industryCatalog as previewIndustryCatalog };

const registrationProfile: CompanyRegistrationProfileResponse = {
  registeredIndustries: industryCatalog.slice(0, 3),
  businessNumber: basicProfile.businessNumber, businessNumberSource: "USER_INPUT", companyName: basicProfile.companyName,
  representativeName: basicProfile.representativeName, representativeNameSource: "NARA_COMPANY", openingDate: "20090203", openingDateSource: "BUSINESS_REGISTRATION_CERTIFICATE",
  baseAddress: basicProfile.address!.baseAddress, detailAddress: basicProfile.address!.detailAddress, telephoneNumber: basicProfile.telephoneNumber,
  companyInformationSource: "NARA_COMPANY", companyInformationCheckedAt: now, primaryIndustry: basicProfile.primaryIndustry, primaryIndustrySource: "NARA_REGISTERED_INDUSTRIES",
  capability: { amountKrw: 3470000000, assessmentYear: 2025, representativeLicenseStatus: "NO", source: "G2B_REPORT", sourceSnapshotDate: "2025-07-31" },
  certifications: {
    WOMEN_OWNED: { status: "NO", source: "NARA_COMPANY", sourceSnapshotDate: "2026-03-24" },
    DISABLED_OWNED: { status: "NO", source: "NARA_COMPANY", sourceSnapshotDate: "2026-03-24" },
    SOCIAL_ENTERPRISE: { status: "NO", source: "NARA_COMPANY", sourceSnapshotDate: "2026-03-24" },
  },
};

export function previewApproval(command: ApproveCompanyMembershipRequest, positions: readonly CompanyPositionResponse[]) {
  const name = command.positionName?.trim();
  const existing = positions.find(position => command.representative
    ? position.type === "REPRESENTATIVE"
    : position.type === "CUSTOM" && (position.id === command.positionId || position.name === name));
  const position: CompanyPositionResponse | undefined = existing ?? (name ? {
    id: Math.max(0, ...positions.map(p => p.id)) + 1, name, type: "CUSTOM", system: false,
    version: 1, createdAt: now, updatedAt: now,
  } : undefined);
  const role = command.representative ? "ADMIN" : command.preset ?? "VIEWER";
  const preset = definitions.presets.find(item => item.role === role);
  if (!position || !preset) return null;
  const permissions = [...new Set([...preset.permissionCodes, ...(command.extraPermissionCodes ?? [])])];
  return { position, role, permissions };
}

function ok(data: unknown) { return Response.json({ isSuccess: true, data }); }
function failure(code: string, status = 409) { return Response.json({ isSuccess: false, code, message: code }, { status }); }
function page<T>(content: readonly T[], url: URL) {
  const page = Number(url.searchParams.get("page") ?? 0), size = Number(url.searchParams.get("size") ?? 10);
  return { content: content.slice(page * size, (page + 1) * size), page, size, totalElements: content.length, totalPages: Math.ceil(content.length / size) };
}
function body(init: RequestInit): Record<string, unknown> { return typeof init.body === "string" ? JSON.parse(init.body) : {}; }

export function createCompanyFixtureHandler(
  scenario: string,
  currentAccountId: () => number | undefined = () => companyFixtureIds.accountId,
) {
  let viewer = scenario === "team-viewer";
  const unverified = scenario.split("-").includes("unverified");
  let basic = { ...basicProfile, verificationStatus: unverified ? "UNVERIFIED" : "VERIFIED", openingDate: unverified ? null : "2009-02-03" };
  // 공고 알림의 기본·변경 제안 예시는 연도 갱신 안내로 바뀌지 않도록 서울 기준 올해를 사용한다.
  const alertYear = scenario.startsWith("bid-alerts-")
    ? Number(new Intl.DateTimeFormat("en", { timeZone: "Asia/Seoul", year: "numeric" }).format(new Date()))
      - (scenario === "bid-alerts-previous-year" ? 1 : 0)
    : undefined;
  const assessmentYear = alertYear ?? 2025;
  let capabilities: CompanyConstructionCapabilityAssessmentsResponse = {
    asOf: alertYear ? `${alertYear}-01-01` : "2025-07-31", representativeStatus: "SELECTED", representativeAssessmentId: "assessment-1", unmappedObservationCount: 0,
    industries: scenario === "company-empty-capabilities" ? [] : [{ industryId: 8, industryCode: "4991", industryName: basicProfile.primaryIndustry!.name, assessments: [{ assessmentId: "assessment-1", version: 1, assessmentSubjectName: "시공능력평가액", amountKrw: scenario === "company-large-amount" ? "99999999999999999999" : 3470000000, assessmentYear, representativeLicense: false }] }],
  };
  let certifications: CompanyPublicCertificationsResponse = { items: (["WOMEN_OWNED", "DISABLED_OWNED", "SOCIAL_ENTERPRISE"] as const).map(type => ({ type, status: "NO", snapshotDate: "2026-03-24", version: 1 })) };
  let preference: PreferredBidNoticeAmountRange = "FROM_100_MILLION_TO_500_MILLION";
  let proposals: ProfileProposal[] = ["company-updates", "bid-alerts-updates"].includes(scenario) ? [{
    proposalId: "profile-proposal", version: 1, status: "PENDING", detectedAt: now, items: [
      { itemId: "amount-change", version: 1, fieldType: "CAPABILITY_AMOUNT", target: { assessmentSubjectName: "시공능력평가액" }, beforeValue: { amountKrw: 3470000000, assessmentYear, representativeLicense: false }, afterValue: { amountKrw: 3890000000, assessmentYear: alertYear ?? 2026, representativeLicense: true }, status: "PENDING" },
      { itemId: "women-change", version: 1, fieldType: "PUBLIC_CERTIFICATION", target: { type: "WOMEN_OWNED" }, beforeValue: { status: "NO" }, afterValue: { status: "YES" }, status: "PENDING" },
    ],
  }] : [];
  let positionConflictInjected = false;
  let positions = structuredClone(initialPositions), members = scenario === "team-empty" ? [] : structuredClone(initialMembers);
  // 파일 본문은 시나리오의 메모리에서만 보관하고 팀원 응답에는 임시 주소만 넣는다.
  const photoUploads = new Map<string, {
    accountId: number; contentType: string; sizeBytes: number; sha256: string; expiresAt: number; file?: Blob;
  }>();
  const uploadPath = "/preview/live/mock-files/account-photo/";
  function activePhotoUpload(uploadId: string) {
    const session = photoUploads.get(uploadId);
    if (session && session.accountId === currentAccountId() && Date.now() < session.expiresAt) return session;
  }
  function readOnlyMembers() {
    return members.map(member => ({ ...member, capabilities: {
      canChangePermissions: false, canChangePosition: false, canRemove: false,
      canSelfDemote: false, canLeave: false, canRequestPermissionChange: false,
      canRequestPositionChange: false, canRequestRemoval: false, canAppointSelfRepresentative: false,
    } }));
  }
  if (viewer) members = readOnlyMembers();
  let document: CompanyDocumentProcessingResponse = {
    verificationEvidence: !unverified && scenario !== "document-unrelated" && !scenario.startsWith("onboarding"),
    documentId: companyFixtureIds.documentId, versionId: companyFixtureIds.versionId, versionNumber: 1, documentType: "BUSINESS_REGISTRATION",
    status: scenario === "document-ocr-error" ? "OCR_FAILED" : "VERIFIED", failureCode: scenario === "document-ocr-error" ? "OCR_TEMPORARY_FAILURE" : null,
    canRetry: scenario === "document-ocr-error", retryExpiresAt: future, proposalId: companyFixtureIds.proposalId, updatedAt: now,
    extractedFields: { companyName: basicProfile.companyName, businessAddress: basicProfile.address!.baseAddress!, businessNumber: basicProfile.businessNumber, representativeName: "김용찬", openingDate: "20090203" },
    filename: "사업자등록증명서_파인엠이에스_2024.pdf", contentType: "application/pdf", sizeBytes: 2516582, pageCount: 1, uploaderAccountId: 42, uploaderDisplayName: "파인엠이에스",
    uploadedAt: "2024-03-15T09:00:00+09:00", modifiedAt: "2024-03-20T09:00:00+09:00", validFrom: null, validUntil: null, current: true,
  };
  const firstUpload = scenario === "documents-empty" || scenario.startsWith("document-entry-");
  let documentDeleted = firstUpload;
  let documentRegistered = !firstUpload;
  let scanReads = 0;
  let documentReadFailure = scenario === "document-entry-read-error";
  let documentHistory: CompanyDocumentProcessingResponse[] = [];
  if (scenario === "document-ocr-error") {
    documentHistory = [{ ...document, status: "VERIFIED", failureCode: null, canRetry: false }];
    document = { ...document, versionId: "44444444-4444-4444-8444-000000000002", versionNumber: 2, current: false };
  }
  let documentDeleteFailure = scenario === "document-delete-error";
  let documentUploadFailure = scenario === "document-upload-error" || scenario === "document-entry-upload-error";
  let invitations: CompanyInvitationResponse[] = ["team-invitations", "team-mixed"].includes(scenario) ? [{
    invitationId: 5, companyId: 77, companyName: basic.companyName, companyBusinessNumber: basic.businessNumber, invitedEmail: "invited@example.com",
    inviteeDisplayName: "이영희", registeredAccount: false, representative: false, position: { positionId: 2, name: "사원" }, role: "VIEWER",
    permissions: [codes[0], codes[4]], message: null, status: "PENDING", version: 1, expiresAt: future, delivery: { version: 1, status: "SENT" }, createdAt: now, updatedAt: now, completedAt: null,
  }] : [];
  let requests: CompanyMembershipRequestReviewResponse[] = ["team-requests", "team-mixed"].includes(scenario) ? [{
    requestId: 6, accountId: 44, accountName: "이영희", googleVerifiedEmail: "applicant@example.com", companyId: 77, requestedRepresentative: false,
    requestedPositionId: 2, requestedPositionName: "사원", proposedPositionName: null, message: "함께 일하고 싶습니다.", status: "PENDING", version: 1,
    rejectionReason: null, appliedRepresentative: null, appliedPositionId: null, appliedPositionName: null, appliedMembershipId: null, appliedRole: null, appliedPermissions: [],
    capabilities: { canReview: true, canEditPosition: true, canManagePermissions: true, canApproveRepresentative: true }, createdAt: now, updatedAt: now, completedAt: null,
  }] : [];
  const mergeSourceView = ["merge-request", "merge-source", "merge-rejected"].includes(scenario);
  const mergeMembers = [
    { ...initialMembers[0], contactEmail: "lead@example.invalid", googleVerifiedEmail: "g522@example.invalid" },
    { ...initialMembers[1], contactEmail: "team@example.invalid", googleVerifiedEmail: "g523@example.invalid" },
    ...scenario === "merge-four-members" ? [
      { ...initialMembers[1], membershipId: 14, accountId: 44, displayName: "이혜원", contactEmail: "staff@example.invalid", googleVerifiedEmail: "g534@example.invalid" },
      { ...initialMembers[1], membershipId: 15, accountId: 45, displayName: "홍지훈", contactEmail: "worker@example.invalid", googleVerifiedEmail: null },
    ] : [],
  ];
  const resends = new Map<string, { roundId: number; revision: number; message: string | null }>();
  const inquiries = new Map<string, string>();
  let mergeCase: CompanyMergeCaseResponse = {
    caseId: 3, type: "CROSS_COMPANY", status: scenario === "merge-rejected" ? "REJECTED" : scenario === "merge-completed" ? "FINALIZED" : "REVIEW_PENDING",
    verifiedCompanyId: mergeSourceView ? 88 : 77, verifiedCompanyName: basic.companyName, sourceCompanyId: mergeSourceView ? 77 : 88, sourceCompanyName: "파인엠이이에스(미인증)",
    requestRound: scenario === "merge-source" ? { roundId: 1, sentAt: now, status: "ACTIVE", message: null } : null,
    revision: 1, reviewRequested: scenario !== "merge-request", proposal: null, proposalResponse: null, reviewOpening: scenario === "merge-request" ? null : { openedAt: now, origin: "SOURCE_REQUEST" }, requestMessage: null,
    manualSettingsDecision: scenario === "merge-completed" ? "TRANSFER" : "PENDING", decisionDueAt: future, rejectedAt: scenario === "merge-rejected" ? now : null, appealDueAt: scenario === "merge-rejected" ? future : null,
    rejectionOrigin: scenario === "merge-rejected" ? "TARGET_REVIEW_REJECTED" : null, rejectionReason: scenario === "merge-rejected" ? "제출한 사업자 정보와 구성원 명단을 확인할 수 없어 거절합니다." : null,
    appealSubmittedAt: null, finalizedAt: scenario === "merge-completed" ? now : null, finalizedMemberCount: scenario === "merge-completed" ? 2 : null, cleanupStartedAt: null, cleanupCompletedAt: null,
    actions: { canPropose: false, canRespondToProposal: mergeSourceView ? false : null, canRequest: mergeSourceView ? false : null, canReview: mergeSourceView ? null : true, canEditPosition: true, canManagePermissions: true, canAssignRepresentative: true, canDecideManualSettings: true, canApproveRepresentatives: true, canReject: true, canFinalize: false, canAppeal: mergeSourceView ? scenario === "merge-rejected" : null, canSubmitInquiry: mergeSourceView ? true : null, representativeApprovalState: "NOT_REQUIRED" },
    members: mergeMembers.map(member => ({
      sourceMembershipId: member.membershipId, sourceAccountId: member.accountId, displayName: member.displayName!,
      email: member.contactEmail,
      googleVerifiedEmail: member.googleVerifiedEmail,
      sourcePositionId: member.positionId, sourcePositionType: member.positionType, sourcePositionName: member.positionName, sourcePermissions: member.permissions, decision: scenario === "merge-completed" ? "APPROVED" : "PENDING", targetRepresentative: scenario === "merge-completed" ? member.positionType === "REPRESENTATIVE" : null, targetPositionId: scenario === "merge-completed" && member.positionType !== "REPRESENTATIVE" ? member.positionId : null, targetPositionName: scenario === "merge-completed" ? member.positionName : null, permissionPreset: scenario === "merge-completed" ? member.positionType === "REPRESENTATIVE" ? "ADMIN" : "VIEWER" : null, extraPermissions: [] })),
    manualSettings: { userConfirmedIndustryCount: 1, manualCapabilityCount: 1, manualCertificationCount: 3, hasBidNoticePreference: true },
  };
  function refreshMergeActions() {
    const active = mergeCase.status === "REVIEW_PENDING";
    if (mergeSourceView || !active) {
      mergeCase = { ...mergeCase, members: mergeCase.members.map(member => ({ ...member, email: null, googleVerifiedEmail: null })) };
    }
    const representativeSelected = mergeCase.members.some(member => member.decision === "APPROVED" && member.targetRepresentative);
    const representativeApprovalState = representativeSelected
      ? mergeCase.actions.representativeApprovalState === "APPROVED" || mergeCase.status === "FINALIZED" ? "APPROVED" : "REQUIRED"
      : "NOT_REQUIRED";
    const complete = mergeCase.members.every(member => member.decision !== "PENDING") && mergeCase.manualSettingsDecision !== "PENDING" && representativeApprovalState !== "REQUIRED";
    mergeCase = { ...mergeCase, actions: { ...mergeCase.actions,
      canRequest: mergeSourceView ? active && !mergeCase.reviewRequested && !mergeCase.requestRound : null,
      canWithdrawRequest: mergeSourceView ? active && mergeCase.requestRound?.status === "ACTIVE" : null,
      canResendRequest: mergeSourceView ? active && !mergeCase.reviewOpening && mergeCase.requestRound?.status === "WITHDRAWN" : null,
      canReview: mergeSourceView ? null : active,
      canEditPosition: mergeSourceView ? null : active, canManagePermissions: mergeSourceView ? null : active, canAssignRepresentative: mergeSourceView ? null : active,
      canDecideManualSettings: mergeSourceView ? null : active, canApproveRepresentatives: mergeSourceView ? null : active && representativeApprovalState === "REQUIRED",
      canReject: mergeSourceView ? null : active, canFinalize: mergeSourceView ? null : active && complete,
      canAppeal: mergeSourceView ? mergeCase.status === "REJECTED" : null, representativeApprovalState: mergeSourceView ? null : representativeApprovalState,
    } };
  }
  function sourceCommand(path: string, input: Record<string, unknown>) {
    const round = path.match(/^request-rounds\/(\d+)\/(withdrawals|resends)$/);
    if (!round && path !== "request" && path !== "inquiries") return null;
    if (!mergeSourceView) return failure("COMPANY_MERGE_REVIEW_FORBIDDEN", 403);
    const { expectedRevision, commandId, idempotencyKey } = input;
    if (typeof expectedRevision !== "number" || !Number.isSafeInteger(expectedRevision) || expectedRevision < 1) return failure("C001", 400);
    if (input.message != null && (typeof input.message !== "string" || input.message.length > 1000)) return failure("C001", 400);
    const message = typeof input.message === "string" ? input.message.trim() || null : null;
    const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
    if (path === "inquiries") {
      if (!mergeCase.actions.canSubmitInquiry) return failure("COMPANY_MERGE_REVIEW_FORBIDDEN", 403);
      if (!message || typeof idempotencyKey !== "string" || !uuid.test(idempotencyKey)) return failure("C001", 400);
      if (inquiries.has(idempotencyKey) && inquiries.get(idempotencyKey) !== message) return failure("COMPANY_MERGE_STATE_CONFLICT");
      inquiries.set(idempotencyKey, message);
      return ok(mergeCase);
    }

    const roundId = Number(round?.[1]);
    const previous = mergeCase.requestRound;
    const resend = round?.[2] === "resends";
    if (resend) {
      if (typeof commandId !== "string" || !uuid.test(commandId)) return failure("C001", 400);
      const sent = resends.get(commandId);
      if (sent) return sent.roundId === roundId && sent.revision === expectedRevision && sent.message === message
        ? ok(mergeCase) : failure("COMPANY_MERGE_STATE_CONFLICT");
    }
    if (path === "request" && previous?.status === "ACTIVE" && previous.message === message) return ok(mergeCase);
    if (mergeCase.revision !== expectedRevision) return failure("COMPANY_MERGE_REVISION_CONFLICT");
    if (round && previous?.roundId !== roundId) return failure("COMPANY_MERGE_STATE_CONFLICT");

    if (round?.[2] === "withdrawals") {
      if (!previous || !mergeCase.actions.canWithdrawRequest) return failure("COMPANY_MERGE_STATE_CONFLICT");
      mergeCase = { ...mergeCase, reviewRequested: false, reviewOpening: null, requestMessage: null,
        requestRound: { ...previous, status: "WITHDRAWN" } };
    } else {
      if (!(resend ? mergeCase.actions.canResendRequest : mergeCase.actions.canRequest)) return failure("COMPANY_MERGE_STATE_CONFLICT");
      if (resend && typeof commandId === "string") resends.set(commandId, { roundId, revision: expectedRevision, message });
      mergeCase = { ...mergeCase, reviewRequested: true, requestMessage: message, reviewOpening: { openedAt: now, origin: "SOURCE_REQUEST" },
        requestRound: { roundId: (previous?.roundId ?? 0) + 1, sentAt: now, status: "ACTIVE", message } };
    }
    mergeCase = { ...mergeCase, revision: mergeCase.revision + 1 };
    refreshMergeActions();
    return ok(mergeCase);
  }
  refreshMergeActions();
  let connectionSequence = 0;
  let connection: AccountBusinessConnectionResponse | null = scenario === "onboarding-number-result" ? createConnection() : null;
  let invitationAccepted = false;
  const searchCompany = { companyId: 77, companyName: basic.companyName, businessNumber: basic.businessNumber, baseAddress: basic.address!.baseAddress, maskedRepresentativeName: "김*찬", verificationStatus: "VERIFIED" as const };
  let membershipRequest: CompanyMembershipRequestResponse | null = ["onboarding-pending", "onboarding-rejected"].includes(scenario) ? {
    requestId: 6, company: searchCompany, status: scenario === "onboarding-rejected" ? "REJECTED" : "PENDING", version: 1,
    requestedRepresentative: true, requestedPositionId: null, requestedPositionName: null, proposedPositionName: null,
    message: null, rejectionReason: scenario === "onboarding-rejected" ? "회사를 잘못 신청 하시는것같습니다." : null,
    createdAt: now, updatedAt: now, completedAt: scenario === "onboarding-rejected" ? now : null,
  } : null;
  const uploadSessions = new Map<string, { documentId: string; versionId: string; versionNumber: number; status: string; upload: { method: string; url: string; headers: Record<string, string>; expiresAt: string }; sessionExpiresAt: string }>();
  function createConnection(businessNumber = basic.businessNumber): AccountBusinessConnectionResponse {
    const businessStatus = scenario === "onboarding-number-closed" && businessNumber === basic.businessNumber ? "CLOSED" : "ACTIVE";
    return { connectionId: `connection-preview-${++connectionSequence}`, businessNumber, businessStatus, connectionStatus: "CONNECTED", verificationStatus: "VERIFIED", enrichmentStatus: "COMPLETED", primaryIndustry: { industryId: 8, ...basicProfile.primaryIndustry!, enrichedAt: now }, companyProfile: { ...registrationProfile, businessNumber, openingDate: null, openingDateSource: null }, enrichmentRun: { runId: "run-preview", status: "COMPLETED", totalSteps: 1, completedSteps: 1, steps: [{ type: "NARA_COMPANY", status: "SUCCESS", attemptCount: 1, nextAttemptAt: null, completedAt: now }] }, connectedAt: now };
  }
  function requiresManagerTransfer(accountId: number) {
    const isAdmin = (member: CompanyTeamMemberResponse) => codes.every(code => member.permissions.includes(code));
    return members.length > 1 && members.some(member => member.accountId === accountId && isAdmin(member))
      && !members.some(member => member.accountId !== accountId && isAdmin(member));
  }
  const handler = async (url: URL, init: RequestInit) => {
    const path = url.pathname, method = init.method?.toUpperCase() ?? "GET", input = body(init);
    if (path === "/api/v1/me/profile-photo/upload-sessions" && method === "POST") {
      const accountId = currentAccountId();
      if (!accountId) return failure("C004", 401);
      const { contentType, sizeBytes, sha256 } = input;
      if (contentType !== "image/png" && contentType !== "image/jpeg") return failure("ACCOUNT_PROFILE_PHOTO_TYPE_NOT_ALLOWED", 415);
      if (typeof sizeBytes !== "number" || !Number.isInteger(sizeBytes) || typeof sha256 !== "string" || !/^[0-9a-f]{64}$/.test(sha256)) return failure("C001", 400);
      if (sizeBytes > 5 * 1024 * 1024) return failure("ACCOUNT_PROFILE_PHOTO_TOO_LARGE", 413);
      if (sizeBytes < 1) return failure("ACCOUNT_PROFILE_PHOTO_UPLOAD_INVALID", 422);
      const issuedAt = Date.now();
      for (const [id, session] of photoUploads) {
        if (session.expiresAt <= issuedAt) photoUploads.delete(id);
      }
      const uploadId = crypto.randomUUID(), expiresAt = issuedAt + 10 * 60 * 1000;
      photoUploads.set(uploadId, { accountId, contentType, sizeBytes, sha256, expiresAt });
      return ok({ uploadId, upload: { method: "PUT", url: uploadPath + uploadId, headers: { "Content-Type": contentType }, expiresAt: new Date(expiresAt).toISOString() } });
    }
    if (path.startsWith(uploadPath) && method === "PUT") {
      const uploadId = path.slice(uploadPath.length);
      const session = activePhotoUpload(uploadId);
      const file = init.body;
      if (!session || !(file instanceof Blob) || file.size !== session.sizeBytes || file.type !== session.contentType) return new Response(null, { status: 403 });
      const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
      const checksum = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
      if (checksum !== session.sha256) return new Response(null, { status: 400 });
      if (activePhotoUpload(uploadId) !== session) return new Response(null, { status: 403 });
      session.file = file;
      return new Response(null, { status: 200 });
    }
    if (path === "/api/v1/me/profile-photo" && method === "PUT") {
      const accountId = currentAccountId();
      if (!accountId) return failure("C004", 401);
      const member = members.find(row => row.accountId === accountId);
      const uploadId = typeof input.uploadId === "string" ? input.uploadId : "";
      const photoUpload = activePhotoUpload(uploadId);
      if (!member || !photoUpload?.file) return failure("ACCOUNT_PROFILE_PHOTO_UPLOAD_INVALID", 422);
      const profileImageUrl = URL.createObjectURL(photoUpload.file);
      photoUploads.delete(uploadId);
      if (member.profileImageUrl?.startsWith("blob:")) URL.revokeObjectURL(member.profileImageUrl);
      members = members.map(row => row.accountId === accountId ? { ...row, profileImageUrl } : row);
      return ok({ profileImageUrl });
    }
    if (path === "/api/v1/company-permission-definitions" && method === "GET") return ok(definitions);
    if (/\/companies\/\d+\/memberships\/me$/.test(path) && method === "GET") return ok({ membershipId: 12, companyId: 77, permissionCodes: viewer ? [codes[0], codes[4]] : codes });
    if (/\/companies\/77$/.test(path) && method === "GET") return ok(basic);
    if (path.endsWith("/basic-information") && method === "PUT") {
      const known = [...industryCatalog.map(({ code, name }) => ({ code, name })), ...(basic.primaryIndustries ?? [])];
      const industries = (input.industryCodes as string[]).map(code => known.find(i => i.code === code) ?? { code, name: code });
      basic = { ...basic, address: input.address as CompanyBasicProfileResponse["address"], openingDate: basic.verificationStatus === "UNVERIFIED" ? basic.openingDate : input.openingDate as string | null, primaryIndustries: industries, primaryIndustry: industries.find(i => i.code === input.primaryIndustryCode) ?? null, updatedAt: now };
      return ok(basic);
    }
    if (path.endsWith("/contact-information") && method === "PATCH") { basic = { ...basic, telephoneNumber: String(input.telephoneNumber), updatedAt: now }; return ok({ telephoneNumber: basic.telephoneNumber, updatedAt: now }); }
    if (path.endsWith("/construction-capability-assessments") && method === "GET") return ok(capabilities);
    if (path.endsWith("/construction-capability-assessments") && method === "POST") {
      const industryId = Number(input.industryId); if (!Number.isInteger(industryId) || industryId !== 8) return failure("INDUSTRY_NOT_FOUND", 404);
      const next = { assessmentId: `assessment-${capabilities.industries.flatMap(i => i.assessments).length + 1}`, version: 1, assessmentSubjectName: String(input.assessmentSubjectName), amountKrw: String(input.amountKrw), assessmentYear: input.assessmentYear as number | null, representativeLicense: input.representativeLicense as boolean | null };
      const group = capabilities.industries.find(i => i.industryId === industryId) ?? { industryId: 8, industryCode: "4991", industryName: basicProfile.primaryIndustry!.name, assessments: [] };
      capabilities = { ...capabilities, industries: [...capabilities.industries.filter(i => i.industryId !== industryId), { ...group, assessments: [...group.assessments, next] }] }; return ok(next);
    }
    if (/\/construction-capability-assessments\/[^/]+$/.test(path) && method === "DELETE") {
      capabilities = { ...capabilities, industries: capabilities.industries.map(i => ({ ...i, assessments: i.assessments.filter(a => a.assessmentId !== path.split("/").at(-1)) })) }; return ok(null);
    }
    if (/\/construction-capability-assessments\/[^/]+$/.test(path) && method === "PATCH") {
      const id = path.split("/").at(-1), current = capabilities.industries.flatMap(i => i.assessments).find(a => a.assessmentId === id);
      if (!current) return failure("NOT_FOUND", 404); if (input.expectedVersion !== current.version) return failure("VERSION_CONFLICT");
      const next = { ...current, amountKrw: String(input.amountKrw), assessmentYear: input.assessmentYear as number | null, representativeLicense: input.representativeLicense as boolean | null, version: current.version + 1 };
      capabilities = { ...capabilities, industries: capabilities.industries.map(i => ({ ...i, assessments: i.assessments.map(a => a.assessmentId === id ? next : a) })) }; return ok(next);
    }
    if (path.endsWith("/public-certifications") && method === "GET") return ok(certifications);
    if (path.endsWith("/profile-data-statuses") && method === "GET") return ok({ constructionCapability: "NONE", publicCertification: "NONE", publicProcurementPerformance: "NONE" });
    if (/\/public-certifications\/[^/]+$/.test(path) && method === "PATCH") {
      const current = certifications.items.find(c => c.type === path.split("/").at(-1)); if (!current) return failure("NOT_FOUND", 404);
      if (input.expectedVersion !== current.version) return failure("VERSION_CONFLICT");
      const next = { ...current, status: (input.value === null ? "UNKNOWN" : input.value ? "YES" : "NO") as "UNKNOWN" | "YES" | "NO", version: current.version + 1 };
      certifications = { items: certifications.items.map(c => c.type === current.type ? next : c) }; return ok(next);
    }
    if (path.endsWith("/bid-notice-preferences") && ["GET", "PATCH"].includes(method)) { if (method === "PATCH") preference = input.preferredBidNoticeAmountRange as PreferredBidNoticeAmountRange; return ok({ preferredBidNoticeAmountRange: preference }); }
    if (path.endsWith("/profile-change-proposals") && method === "GET") { const p = page(proposals, url); return ok({ ...p, items: p.content }); }
    if (/\/profile-change-proposals\/[^/]+\/decisions$/.test(path) && method === "POST") {
      const proposal = proposals.find(p => p.proposalId === path.split("/").at(-2)); if (!proposal) return failure("NOT_FOUND", 404);
      const decisions = input.items as { itemId: string; expectedVersion: number; decision: string }[];
      if (decisions.some(d => proposal.items.find(i => i.itemId === d.itemId)?.version !== d.expectedVersion)) return Response.json({ isSuccess: false, data: { conflictReason: "VERSION_CONFLICT", proposal } }, { status: 409 });
      const updated: ProfileProposal = { ...proposal, version: proposal.version + 1, items: proposal.items.map(item => {
        const d = decisions.find(d => d.itemId === item.itemId); if (!d) return item;
        if (d.decision === "ACCEPT" && item.fieldType === "CAPABILITY_AMOUNT") capabilities = { ...capabilities, industries: capabilities.industries.map(i => ({ ...i, assessments: i.assessments.map(a => ({ ...a, amountKrw: item.afterValue!.amountKrw!, ...(item.afterValue!.assessmentYear !== undefined ? { assessmentYear: item.afterValue!.assessmentYear } : {}), ...(item.afterValue!.representativeLicense !== undefined ? { representativeLicense: item.afterValue!.representativeLicense } : {}), version: a.version + 1 })) })) };
        if (d.decision === "ACCEPT" && item.fieldType === "PUBLIC_CERTIFICATION") certifications = { items: certifications.items.map(c => c.type === item.target.type ? { ...c, status: "YES", version: c.version + 1 } : c) };
        return { ...item, version: item.version + 1, status: d.decision === "ACCEPT" ? "ACCEPTED" : "REJECTED" };
      }) };
      proposals = proposals.map(p => p.proposalId === proposal.proposalId ? updated : p); return ok({ proposal: updated, conflictReason: null });
    }
    if (/\/profile-enrichment-runs(?:\/[^/]+)?$/.test(path) && ["GET", "POST"].includes(method)) return ok({ id: "enrichment-preview", status: "COMPLETED", totalSteps: 1, completedSteps: 1, updatedAt: now, steps: [{ type: "NARA_REGISTERED_INDUSTRIES", status: "SUCCESS", attemptCount: 1, nextAttemptAt: null, completedAt: now }] });
    if (path.endsWith("/public-procurement-performances") && method === "GET") return ok({ fromYear: 2023, toYear: 2025, items: [] });
    if (/\/companies\/\d+\/documents$/.test(path) && method === "GET") {
      const item = { ...document, filename: document.filename!, contentType: document.contentType!, sizeBytes: document.sizeBytes!, uploadedAt: document.uploadedAt!, modifiedAt: document.modifiedAt! } satisfies CompanyDocumentBoxItemResponse;
      return ok(page(documentDeleted || !documentRegistered ? [] : [item], url));
    }
    if (path === "/api/v1/company-documents/in-progress" && method === "GET") return new Response(null, { status: 204 });
    if (path === `/api/v1/company-documents/${companyFixtureIds.documentId}`) {
      if (method === "DELETE") {
        if (documentDeleteFailure) { documentDeleteFailure = false; return failure("INTERNAL_SERVER_ERROR", 500); }
        if (scenario === "document-delete-locked") return failure("COMPANY_MERGE_COMPANY_CHANGE_LOCKED");
        if (scenario === "document-delete-conflict") return failure("C007");
        const verificationRevoked = !documentDeleted && document.verificationEvidence && basic.verificationStatus === "VERIFIED";
        if (verificationRevoked) basic = { ...basic, verificationStatus: "UNVERIFIED" };
        documentDeleted = true;
        return ok({ deletedAt: now, purgeAt: future, verificationRevoked });
      }
      if (method === "GET" && !documentRegistered && document.status === "OCR_PROCESSING") {
        if (documentReadFailure) {
          documentReadFailure = false;
          return failure("INTERNAL_SERVER_ERROR", 503);
        }
        if (++scanReads > 1) {
          const retry = scenario === "document-entry-retry" || scenario === "document-entry-expired";
          const unreadable = scenario === "document-entry-unreadable";
          const failed = document.versionNumber === 1 && (retry || unreadable);
          document = {
            ...document,
            status: !failed ? "COMPANY_CONFIRMATION_REQUIRED" : retry ? "OCR_FAILED" : "REUPLOAD_REQUIRED",
            failureCode: failed && retry ? "OCR_TEMPORARY_FAILURE" : null,
            canRetry: failed && retry,
            retryExpiresAt: scenario === "document-entry-expired" ? "2000-01-01T00:00:00Z" : future,
          };
        }
      }
      if (method === "GET") return documentDeleted ? failure("NOT_FOUND", 404) : ok(document);
    }
    if (path === `/api/v1/company-documents/${companyFixtureIds.documentId}/versions` && method === "GET") {
      if (documentDeleted) return failure("NOT_FOUND", 404);
      const version = { ...document, filename: document.filename!, contentType: document.contentType!, sizeBytes: document.sizeBytes!, uploaderAccountId: 42, uploadedAt: document.uploadedAt!, modifiedAt: document.modifiedAt! } satisfies CompanyDocumentVersionResponse;
      return ok([version, ...documentHistory]);
    }
    if (path.endsWith("/access-tickets") && path.includes("/company-documents/") && method === "POST") return documentDeleted ? failure("NOT_FOUND", 404) : ok({ url: input.purpose === "DOWNLOAD" ? "/fixtures/company-certificate/download" : "/fixtures/company-certificate.pdf", expiresAt: future });
    if ((path === "/api/v1/company-documents" || path === `/api/v1/company-documents/${companyFixtureIds.documentId}/versions`) && method === "POST") {
      const key = new Headers(init.headers).get("Idempotency-Key") ?? "preview-upload";
      if (uploadSessions.has(key)) return ok(uploadSessions.get(key));
      if (path.endsWith("/versions") && input.replacesVersionId !== document.versionId) return failure("VERSION_CONFLICT");
      const versionNumber = path.endsWith("/versions") ? document.versionNumber + 1 : 1;
      const session = { documentId: companyFixtureIds.documentId, versionId: versionNumber === 1 ? companyFixtureIds.versionId : `44444444-4444-4444-8444-${String(versionNumber).padStart(12, "0")}`, versionNumber, status: "UPLOAD_READY", upload: { method: "PUT", url: "/preview/live/mock-files/company-upload", headers: {}, expiresAt: future }, sessionExpiresAt: future };
      uploadSessions.set(key, session);
      if (path.endsWith("/versions")) documentHistory.unshift({ ...document });
      document = { ...document, current: !path.endsWith("/versions"), documentId: session.documentId, versionId: session.versionId, versionNumber, filename: String(input.originalFilename), contentType: String(input.contentType), sizeBytes: Number(input.sizeBytes), status: "UPLOAD_READY" }; documentDeleted = false;
      return ok(session);
    }
    if (path === "/preview/live/mock-files/company-upload" && method === "PUT") { if (documentUploadFailure) { documentUploadFailure = false; return new Response(null, { status: 503 }); } return new Response(null, { status: 200 }); }
    if (path.endsWith("/upload-completions") && path.includes("/company-documents/") && method === "POST") {
      documentHistory = documentHistory.map(version => ({ ...version, current: false, status: "REPLACED" }));
      scanReads = 0;
      document = { ...document, current: true, status: !documentRegistered || scenario === "onboarding-document-ocr" ? "OCR_PROCESSING" : scenario === "onboarding-document-verification" ? "VERIFICATION_PENDING" : scenario.startsWith("onboarding") ? "COMPANY_CONFIRMATION_REQUIRED" : "VERIFIED" }; return ok({ status: document.status });
    }
    if (path === `/api/v1/company-registration-proposals/${companyFixtureIds.proposalId}` && method === "GET" && scenario === "document-entry-verified") return failure("COMPANY_ALREADY_VERIFIED");
    if (path === `/api/v1/company-registration-proposals/${companyFixtureIds.proposalId}` && method === "GET") return ok({
      proposalId: companyFixtureIds.proposalId, revision: 1, documentId: document.documentId, versionId: document.versionId, businessNumber: basic.businessNumber,
      representativeName: basic.representativeName, openingDate: "20090203", companyName: basic.companyName, baseAddress: basic.address!.baseAddress, detailAddress: basic.address!.detailAddress, telephoneNumber: basic.telephoneNumber,
      primaryIndustry: basic.primaryIndustry, primaryIndustrySelectionRequired: false, publicInformationComparison: { source: "NARA_COMPANY", companyNameDiffers: false, businessAddressDiffers: false }, companyProfile: registrationProfile, conflict: null, businessNumberCorrection: null,
    });
    if (/\/company-documents\/.+\/(?:ocr-attempts|verification-attempts)$/.test(path) && method === "POST") { documentHistory = documentHistory.map(version => ({ ...version, current: false, status: "REPLACED" })); document = { ...document, current: true, status: !documentRegistered ? "COMPANY_CONFIRMATION_REQUIRED" : "VERIFIED", canRetry: false, failureCode: null }; return ok(document); }
    if (/\/companies\/\d+\/positions$/.test(path)) {
      if (method === "GET") return ok(positions);
      if (method === "POST") { const next: CompanyPositionResponse = { id: Math.max(...positions.map(p => p.id)) + 1, name: String(input.name), type: "CUSTOM", system: false, version: 1, createdAt: now, updatedAt: now }; positions = [...positions, next]; return ok(next); }
    }
    if (/\/companies\/\d+\/members$/.test(path) && method === "GET") return ok({ ...page(members, url), capabilities: { canInvite: !viewer, canReviewRequests: !viewer, canManagePositions: !viewer } });
    if ((path === "/api/v1/me/membership-change-requests" || /^\/api\/v1\/companies\/\d+\/membership-change-requests$/.test(path)) && method === "GET") return ok(page([], url));
    if (/\/companies\/\d+\/members\/\d+$/.test(path) && method === "GET") return ok(members.find(m => m.membershipId === Number(path.split("/").at(-1))) ?? members[0]);
    if (/\/company-memberships\/\d+\/(?:permissions|position)$/.test(path) && ["PATCH", "PUT"].includes(method)) {
      const id = Number(path.split("/").at(-2)), member = members.find(m => m.membershipId === id);
      if (!member) return failure("NOT_FOUND", 404); if (member.version !== input.expectedVersion) return failure("VERSION_CONFLICT");
      const position = positions.find(p => p.id === input.positionId);
      const permissions = Array.isArray(input.permissionCodes) ? input.permissionCodes as string[] : member.permissions;
      const role = definitions.presets.findLast(preset => preset.permissionCodes.every(code => permissions.includes(code)))?.role ?? "VIEWER";
      const next = { ...member, ...(position ? { positionId: position.id, positionName: position.name, positionType: position.type } : {}), permissions, role, version: member.version + 1 };
      members = members.map(m => m.membershipId === id ? next : m);
      return ok({ ...next, companyId: 77, status: "ACTIVE", endedAt: null, endedByAccountId: null, updatedAt: now });
    }
    if (/\/companies\/\d+\/positions\/\d+$/.test(path)) {
      const id = Number(path.split("/").at(-1)), position = positions.find(p => p.id === id); if (!position) return failure("CP001", 404);
      if (position.system || position.type === "REPRESENTATIVE") return failure("CP003");
      if (method === "PATCH") { if (input.expectedVersion !== position.version) return failure("CP005"); const next = { ...position, name: String(input.name), version: position.version + 1 }; positions = positions.map(p => p.id === id ? next : p); return ok(next); }
      if (method === "DELETE") {
        if (scenario === "team-position-conflict" && id === 3 && !positionConflictInjected) {
          positionConflictInjected = true;
          positions = positions.map(p => p.id === id ? { ...p, name: "상무", version: p.version + 1 } : p);
          return failure("CP005");
        }
        if (Number(url.searchParams.get("expectedVersion")) !== position.version) return failure("CP005");
        if (members.some(member => member.positionId === id)) return failure("CP004");
        positions = positions.filter(p => p.id !== id);
        return ok({ positionId: id, version: position.version + 1, deletedAt: now });
      }
    }
    if (/\/companies\/\d+\/membership-invitations$/.test(path)) {
      if (method === "GET") return ok({ ...page(invitations.filter(invitation => ["PENDING", "EXPIRED"].includes(invitation.status)), url), capabilities: { canInvite: !viewer, canEditPosition: !viewer, canManagePermissions: !viewer, canInviteRepresentative: !viewer } });
      if (method === "POST") {
        const next: CompanyInvitationResponse = { invitationId: invitations.length + 10, companyId: 77, companyName: basic.companyName, companyBusinessNumber: basic.businessNumber, invitedEmail: String(input.email), inviteeDisplayName: String(input.inviteeDisplayName), registeredAccount: false, representative: Boolean(input.representative), position: { positionId: Number(input.positionId ?? 2), name: String(input.proposedPositionName ?? "사원") }, role: (input.preset ?? "VIEWER") as "VIEWER" | "AGENT" | "ADMIN", permissions: [codes[0]], message: typeof input.message === "string" ? input.message : null, status: "PENDING", version: 1, expiresAt: future, delivery: { version: 1, status: "SENT" }, createdAt: now, updatedAt: now, completedAt: null };
        invitations = [...invitations, next]; return ok(next);
      }
    }
    if (/\/companies\/\d+\/membership-requests$/.test(path) && method === "GET") return ok(page(requests.filter(request => request.status === "PENDING"), url));
    if (/\/companies\/\d+\/membership-requests\/\d+$/.test(path) && method === "GET") return ok(requests.find(r => r.requestId === Number(path.split("/").at(-1))));
    if (/\/companies\/\d+\/membership-requests\/\d+\/(?:approval|rejection)$/.test(path) && method === "POST") {
      const id = Number(path.split("/").at(-2)), current = requests.find(r => r.requestId === id); if (!current) return failure("NOT_FOUND", 404);
      if (current.version !== input.expectedVersion || current.status !== "PENDING") return failure("VERSION_CONFLICT");
      const approved = path.endsWith("/approval");
      let next: CompanyMembershipRequestReviewResponse = { ...current, status: approved ? "APPROVED" : "REJECTED", version: current.version + 1, rejectionReason: approved ? null : String(input.reason), completedAt: now };
      if (approved) {
        const approval = previewApproval(input as ApproveCompanyMembershipRequest, positions);
        if (!approval) return failure("INVALID_APPROVAL", 400);
        const { position, role, permissions } = approval;
        if (!positions.includes(position)) positions = [...positions, position];
        const membershipId = Math.max(0, ...members.map(member => member.membershipId)) + 1;
        members = [...members, {
          membershipId, accountId: current.accountId, displayName: current.accountName,
          contactEmail: current.googleVerifiedEmail ?? "", profileImageUrl: null, birthDate: null, mobilePhone: null,
          positionId: position.id, positionName: position.name, positionType: position.type,
          role, permissions, joinedAt: now, lastLoginAt: null, version: 1, capabilities: memberCapabilities,
        }];
        next = { ...next, appliedMembershipId: membershipId, appliedPositionId: position.id, appliedPositionName: position.name,
          appliedRepresentative: position.type === "REPRESENTATIVE", appliedRole: role, appliedPermissions: permissions };
      }
      requests = requests.map(r => r.requestId === id ? next : r); return ok(next);
    }
    if (/\/companies\/\d+\/membership-invitations\/\d+(?:\/resend)?$/.test(path)) {
      const id = Number(path.endsWith("/resend") ? path.split("/").at(-2) : path.split("/").at(-1)), current = invitations.find(i => i.invitationId === id); if (!current) return failure("NOT_FOUND", 404);
      if (method === "GET") return ok(current);
      const expected = method === "DELETE" ? Number(url.searchParams.get("expectedVersion")) : input.expectedVersion;
      if (expected !== current.version) return failure("VERSION_CONFLICT");
      const next: CompanyInvitationResponse = { ...current, version: current.version + 1, status: method === "DELETE" ? "CANCELED" : "PENDING", updatedAt: now, ...(method === "PATCH" ? { inviteeDisplayName: String(input.inviteeDisplayName), representative: Boolean(input.representative), role: (input.preset ?? current.role) as "VIEWER" | "AGENT" | "ADMIN" } : {}) };
      invitations = invitations.map(i => i.invitationId === id ? next : i); return ok(next);
    }
    const mergePath = path.match(/^\/api\/v1\/companies\/(\d+)\/merge-cases\/(current|\d+)(?:\/(.+))?$/);
    if (mergePath) {
      const accountId = currentAccountId();
      if (!accountId) return failure("ACCESS_TOKEN_INVALID", 401);
      if (accountId !== companyFixtureIds.accountId) return failure("COMPANY_MERGE_REVIEW_FORBIDDEN", 403);
      if (Number(mergePath[1]) !== companyFixtureIds.companyId || (mergePath[2] !== "current" && Number(mergePath[2]) !== mergeCase.caseId)) {
        return failure("COMPANY_MERGE_CASE_NOT_FOUND", 404);
      }
      if (scenario === "merge-empty") return mergePath[2] === "current" && method === "GET" ? new Response(null, { status: 204 }) : failure("COMPANY_MERGE_CASE_NOT_FOUND", 404);
      if (!mergePath[3] && method === "GET") return ok(mergeCase);
    }
    if (mergePath?.[3] && mergePath[2] !== "current" && method === "POST") {
      const sourceResult = sourceCommand(mergePath[3], input);
      if (sourceResult) return sourceResult;
      if (input.expectedRevision !== mergeCase.revision) return failure("VERSION_CONFLICT");
      if (/\/members\/(?:\d+\/)?decision$/.test(path)) {
        if (mergeCase.actions.canReview !== true) return failure("REVIEW_NOT_AVAILABLE", 403);
        const ids = path.match(/\/members\/(\d+)\/decision$/)?.[1];
        const selected = ids ? [Number(ids)] : (input.sourceMembershipIds as number[] ?? []);
        const draft = input.draft as CompanyMergeMemberDraftRequest | null;
        if (input.decision === "APPROVE" && (!draft || typeof draft.representative !== "boolean")) return failure("MEMBER_DRAFT_REQUIRED", 400);
        mergeCase = { ...mergeCase, actions: { ...mergeCase.actions, representativeApprovalState: "NOT_REQUIRED" }, members: mergeCase.members.map(m => selected.includes(m.sourceMembershipId) || m.sourcePositionId === input.sourcePositionId ? { ...m, decision: input.decision === "APPROVE" ? "APPROVED" : "REJECTED", targetRepresentative: draft?.representative ?? null, targetPositionId: draft?.targetPositionId ?? null, targetPositionName: draft?.targetPositionName ?? (draft?.targetPositionId ? positions.find(p => p.id === draft.targetPositionId)?.name ?? null : null), permissionPreset: draft?.permissionPreset ?? null, extraPermissions: draft?.extraPermissionCodes ?? [] } : m) };
      } else if (path.endsWith("/manual-settings/decision")) mergeCase = { ...mergeCase, manualSettingsDecision: input.decision as "TRANSFER" | "SKIP" };
      else if (path.endsWith("/representative-approval")) mergeCase = { ...mergeCase, actions: { ...mergeCase.actions, representativeApprovalState: "APPROVED" } };
      else if (path.endsWith("/rejection")) mergeCase = { ...mergeCase, status: "REJECTED", rejectedAt: now, appealDueAt: future, rejectionOrigin: "TARGET_REVIEW_REJECTED" };
      else if (path.endsWith("/appeal")) mergeCase = { ...mergeCase, status: "APPEAL_SUBMITTED", appealSubmittedAt: now };
      else if (path.endsWith("/finalization")) {
        if (mergeCase.actions.canFinalize !== true) return failure("REVIEW_INCOMPLETE");
        mergeCase = { ...mergeCase, status: "FINALIZED", finalizedAt: now, finalizedMemberCount: mergeCase.members.filter(m => m.decision === "APPROVED").length };
      } else return null;
      mergeCase = { ...mergeCase, revision: mergeCase.revision + 1 }; refreshMergeActions(); return ok(mergeCase);
    }
    if (path === "/api/v1/account-business-connections/current") {
      if (method === "GET") return connection ? ok(connection) : failure("ACCOUNT_BUSINESS_CONNECTION_NOT_FOUND", 404);
      if (method === "DELETE") { connection = null; return ok(null); }
    }
    const deletion = path.match(/^\/api\/v1\/account-business-connections\/([^/]+)$/);
    if (method === "DELETE" && deletion) {
      if (connection && connection.connectionId !== deletion[1]) return failure("ACCOUNT_BUSINESS_CONNECTION_CONFLICT");
      connection = null;
      return ok(null);
    }
    if (path === "/api/v1/account-business-connections" && method === "POST") {
      if (scenario === "onboarding-number-verified" && input.businessNumber === basic.businessNumber) return failure("COMPANY_ALREADY_VERIFIED");
      connection = createConnection(String(input.businessNumber));
      return Response.json({ isSuccess: true, data: connection }, { status: 201 });
    }
    if (path === "/api/v1/industries" && method === "GET") {
      const keyword = url.searchParams.get("keyword")?.trim() ?? "";
      const items = industryCatalog.filter(item => item.name.includes(keyword) || item.code.includes(keyword))
        .map(item => ({ ...item, classificationCode: null, classificationName: null, categoryCodes: [] }));
      return ok({ items, totalCount: items.length });
    }
    if (["/api/v1/unverified-company-registrations", "/api/v1/company-registrations"].includes(path) && method === "POST") {
      if (path.includes("unverified") && connection?.businessStatus === "CLOSED") return failure("COMPANY_REGISTRATION_BUSINESS_CLOSED");
      if (path === "/api/v1/company-registrations" && !documentDeleted
        && input.documentId === document.documentId && input.versionId === document.versionId) {
        document = { ...document, verificationEvidence: true, status: "VERIFIED" };
      }
      if (Array.isArray(input.industryCodes)) {
        const selected = input.industryCodes;
        const primaryIndustries = industryCatalog.filter(item => selected.includes(item.code)).map(({ code, name }) => ({ code, name }));
        const primaryIndustry = primaryIndustries.find(item => item.code === input.primaryIndustryCode);
        if (!primaryIndustry || primaryIndustries.length !== input.industryCodes.length) return failure("INVALID_INPUT", 400);
        basic = { ...basic, primaryIndustries, primaryIndustry };
      }
      const license = (input.manualProfile as { representativeLicense?: unknown } | undefined)?.representativeLicense;
      if (typeof license === "boolean") basic = { ...basic, registrationRepresentativeLicense: license };
      if (firstUpload && path === "/api/v1/company-registrations") {
        documentRegistered = true;
        document = { ...document, status: "VERIFIED" };
      }
      basic = path.includes("unverified")
        ? { ...basic, verificationStatus: "UNVERIFIED", openingDate: null }
        : { ...basic, verificationStatus: "VERIFIED" };
      return ok({ companyId: 77, membershipId: 12, role: "ADMIN", verificationStatus: basic.verificationStatus, documentStatus: "VERIFIED", registrationMode: "CREATED", positionId: input.representative ? 1 : 2, positionName: input.representative ? "대표" : String(input.positionName ?? "사원"), representative: Boolean(input.representative), conflict: null });
    }
    if (/\/company-membership-invitations\/(?:preview|resume|acceptance|decline)$/.test(path) && method === "POST") {
      if (scenario === "onboarding-invitation-wrong-account") return failure("COMPANY_MEMBERSHIP_INVITATION_EMAIL_MISMATCH", 403);
      if (path.endsWith("/acceptance")) {
        invitationAccepted = true;
        viewer = true;
        const permissions = [codes[0], codes[4]];
        members = readOnlyMembers().map(member => member.membershipId !== companyFixtureIds.membershipId ? member : {
          ...member, positionId: 2, positionName: "사원", positionType: "CUSTOM", role: "VIEWER", permissions,
        });
        return ok({ invitationId: 5, membershipId: 12, companyId: 77, position: { positionId: 2, name: "사원" }, role: "VIEWER", permissions });
      }
      return ok({ invitationId: 5, companyId: 77, companyName: basic.companyName, companyBusinessNumber: basic.businessNumber, inviteeDisplayName: "김용찬", representative: false, position: { positionId: 2, name: "사원" }, role: "VIEWER", permissions: [codes[0], codes[4]], message: null, version: 1, expiresAt: future, emailMatched: true, canAccept: !invitationAccepted });
    }
    if (path === "/api/v1/companies/search" && method === "GET") return ok(page(scenario === "onboarding-find-empty" ? [] : [searchCompany], url));
    if (/\/companies\/\d+\/membership-application-context$/.test(path) && method === "GET") return ok({ accountName: "김용찬", googleVerifiedEmail: "owner@example.com", company: ["onboarding-number-verified", "document-entry-verified"].includes(scenario) ? { ...searchCompany, primaryIndustryName: basic.primaryIndustry?.name ?? null } : searchCompany, positions: positions.filter(p => !p.system).map(p => ({ positionId: p.id, name: p.name })), availability: scenario === "document-entry-verified" ? "ACTIVE_MEMBERSHIP_EXISTS" : membershipRequest?.status === "PENDING" ? "PENDING_REQUEST_EXISTS" : scenario === "onboarding-invitation-pending" ? "PENDING_INVITATION_EXISTS" : "AVAILABLE" });
    if (path === "/api/v1/company-membership-requests/me" && method === "GET") return membershipRequest ? ok(membershipRequest) : failure("CR001", 404);
    if (path === "/api/v1/company-membership-requests" && method === "POST") {
      if (scenario === "document-entry-verified") return failure("CM004");
      if (membershipRequest?.status === "PENDING") return failure("CR002");
      membershipRequest = { requestId: 6, company: searchCompany, status: "PENDING", version: 1, requestedRepresentative: Boolean(input.representative), requestedPositionId: typeof input.positionId === "number" ? input.positionId : null, requestedPositionName: positions.find(p => p.id === input.positionId)?.name ?? null, proposedPositionName: typeof input.proposedPositionName === "string" ? input.proposedPositionName : null, message: typeof input.message === "string" ? input.message : null, rejectionReason: null, createdAt: now, updatedAt: now, completedAt: null };
      return ok(membershipRequest);
    }
    if (/\/company-membership-requests\/\d+$/.test(path) && method === "DELETE") {
      if (!membershipRequest || Number(path.split("/").at(-1)) !== membershipRequest.requestId) return failure("CR001", 404);
      if (Number(url.searchParams.get("expectedVersion")) !== membershipRequest.version) return failure("CR004");
      if (membershipRequest.status !== "PENDING") return failure("CR003");
      membershipRequest = { ...membershipRequest, status: "CANCELED", version: membershipRequest.version + 1, updatedAt: now, completedAt: now }; return ok(membershipRequest);
    }
    // Other writes intentionally remain unhandled. The preview boundary must fail closed.
    return null;
  };
  return Object.assign(handler, {
    requiresManagerTransfer,
    dispose() {
      photoUploads.clear();
      for (const member of members) {
        if (member.profileImageUrl?.startsWith("blob:")) URL.revokeObjectURL(member.profileImageUrl);
      }
    },
  });
}
