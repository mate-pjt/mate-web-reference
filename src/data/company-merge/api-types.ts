import type {
  CompanyPermissionPreset,
  CompanyPositionType,
} from "@/data/company-team/api-types";

export type CompanyMergeCaseType = "CROSS_COMPANY" | "IN_PLACE_MEMBER_REVIEW";
export type CompanyMergeCaseStatus =
  | "REVIEW_PENDING"
  | "REJECTED"
  | "APPEAL_SUBMITTED"
  | "FINALIZED"
  | "CLEANUP_PENDING"
  | "CLEANUP_COMPLETED";
export type CompanyMergeMemberDecision = "PENDING" | "APPROVED" | "REJECTED";
export type CompanyMergeManualSettingsDecision = "PENDING" | "TRANSFER" | "SKIP" | "NOT_APPLICABLE";
export type CompanyMergeRepresentativeApprovalState = "NOT_REQUIRED" | "REQUIRED" | "APPROVED";

export type CompanyMergeRequestRound = {
  readonly roundId: number;
  readonly status: "ACTIVE" | "WITHDRAWN" | "RESPONDED" | "EXPIRED" | "SUPERSEDED";
  readonly sentAt: string;
  readonly message: string | null;
};

export type ResendCompanyMergeRequest = {
  readonly expectedRevision: number;
  readonly commandId: string;
  readonly message: string | null;
};

export type CompanyMergeCaseResponse = {
  readonly caseId: number;
  readonly type: CompanyMergeCaseType;
  readonly status: CompanyMergeCaseStatus;
  readonly verifiedCompanyId: number;
  readonly verifiedCompanyName: string;
  readonly sourceCompanyId: number;
  readonly sourceCompanyName: string;
  readonly revision: number;
  readonly reviewRequested: boolean;
  readonly requestRound?: CompanyMergeRequestRound | null;
  readonly proposalRound?: CompanyMergeRequestRound | null;
  readonly proposal?: { readonly message: string | null; readonly proposedAt: string; readonly responseDueAt: string } | null;
  readonly proposalResponse?: { readonly decision: "ACCEPT" | "DECLINE"; readonly respondedAt: string; readonly reason: string | null } | null;
  readonly reviewOpening?: { readonly openedAt: string; readonly origin: "SOURCE_REQUEST" | "SOURCE_ACCEPTED" | "TARGET_PROPOSAL_TIMEOUT" | "IN_PLACE_REGISTRATION" | "ADMIN_REVIEW_REQUIRED" } | null;
  readonly rejectionOrigin?: "SOURCE_PROPOSAL_DECLINED" | "TARGET_REVIEW_REJECTED" | null;
  /** 인증 회사 검토자가 통합 요청 전체를 거절한 사유. 원본 회사 조회이고 TARGET_REVIEW_REJECTED일 때만 값이 온다. */
  readonly rejectionReason?: string | null;
  readonly requestMessage: string | null;
  readonly manualSettingsDecision: CompanyMergeManualSettingsDecision;
  readonly decisionDueAt: string | null;
  readonly rejectedAt: string | null;
  readonly appealDueAt: string | null;
  readonly appealSubmittedAt: string | null;
  readonly finalizedAt: string | null;
  readonly finalizedMemberCount: number | null;
  readonly cleanupStartedAt: string | null;
  readonly cleanupCompletedAt: string | null;
  readonly actions: CompanyMergeActionAvailabilityResponse;
  readonly members: readonly CompanyMergeMemberDecisionResponse[];
  readonly manualSettings: CompanyMergeManualSettingsResponse | null;
};

export type CompanyMergeActionAvailabilityResponse = {
  readonly canPropose?: boolean | null;
  readonly canRespondToProposal?: boolean | null;
  readonly canRequest: boolean | null;
  readonly canWithdrawRequest?: boolean | null;
  readonly canResendRequest?: boolean | null;
  readonly canReview: boolean | null;
  readonly canEditPosition: boolean | null;
  readonly canManagePermissions: boolean | null;
  readonly canAssignRepresentative: boolean | null;
  readonly canDecideManualSettings: boolean | null;
  readonly canApproveRepresentatives: boolean | null;
  readonly canReject: boolean | null;
  readonly canFinalize: boolean | null;
  readonly canAppeal: boolean | null;
  readonly canSubmitInquiry: boolean | null;
  readonly representativeApprovalState: CompanyMergeRepresentativeApprovalState | null;
};

export type CompanyMergeMemberDecisionResponse = {
  readonly sourceMembershipId: number;
  readonly sourceAccountId: number;
  readonly email: string | null;
  readonly googleVerifiedEmail: string | null;
  readonly displayName: string;
  readonly sourcePositionId: number;
  readonly sourcePositionType: CompanyPositionType;
  readonly sourcePositionName: string;
  readonly sourcePermissions: readonly string[];
  readonly decision: CompanyMergeMemberDecision;
  readonly targetRepresentative: boolean | null;
  readonly targetPositionId: number | null;
  readonly targetPositionName: string | null;
  readonly permissionPreset: CompanyPermissionPreset | null;
  readonly extraPermissions: readonly string[];
};

export type CompanyMergeManualSettingsResponse = {
  readonly userConfirmedIndustryCount: number;
  readonly manualCapabilityCount: number;
  readonly manualCertificationCount: number;
  readonly hasBidNoticePreference: boolean;
};

export type CompanyMergeMemberDraftRequest = {
  readonly representative: boolean;
  readonly targetPositionId: number | null;
  readonly targetPositionName: string | null;
  readonly permissionPreset: CompanyPermissionPreset;
  readonly extraPermissionCodes: readonly string[];
};

export type DecideCompanyMergeMemberRequest = {
  readonly expectedRevision: number;
  readonly decision: "APPROVE" | "REJECT";
  readonly draft: CompanyMergeMemberDraftRequest | null;
};

export type DecideCompanyMergeMembersRequest = DecideCompanyMergeMemberRequest & {
  readonly sourcePositionId: number | null;
  readonly sourceMembershipIds: readonly number[];
};
