"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { showToast } from "@/components/ui/toast";
import { useRouter } from "@/lib/fixture-aware-router";
import type {
  CompanyMergeCaseResponse,
  CompanyMergeMemberDraftRequest,
  ResendCompanyMergeRequest,
} from "@/data/company-merge/api-types";
import {
  appealCompanyMergeCase,
  approveCompanyMergeRepresentatives,
  CompanyMergeApiError,
  decideCompanyMergeManualSettings,
  decideCompanyMergeMember,
  decideCompanyMergeMembers,
  finalizeCompanyMergeCase,
  getCompanyMergeCase,
  rejectCompanyMergeCase,
  requestCompanyMerge,
  resendCompanyMergeRequest,
  withdrawCompanyMergeRequest,
  proposeCompanyMerge,
  respondToCompanyMergeProposal,
  submitCompanyMergeInquiry,
} from "@/data/company-merge/client";
import type {
  CompanyPermissionDefinitionResponse,
  CompanyPositionResponse,
} from "@/data/company-team/api-types";
import {
  getCompanyPermissionDefinitions,
  getCompanyPositions,
} from "@/data/company-team/client";

import { CompanyMergeAccess } from "./company-merge-access";
import { isRejectedByReviewer } from "./current-company-merge-case";
import { CompanyMergeReview } from "./company-merge-review";
import { CompanyMergeProposal, ReviewOpeningNotice, isCompanyMergeReviewOpen, formatMergeDateTime, visibleCompanyMergeProposal } from "./company-merge-proposal";
import { CaseHeading, CompanyMergeSourceStatus, isSourceRequestLayout } from "./company-merge-source-status";

type ReviewDependencies = {
  readonly definitions: CompanyPermissionDefinitionResponse;
  readonly positions: readonly CompanyPositionResponse[];
};

type MemberSelector =
  | { readonly kind: "MEMBERS"; readonly membershipIds: readonly number[] }
  | { readonly kind: "POSITION"; readonly positionId: number };

export function CompanyMergeCaseAccess({
  caseId,
  companyId,
}: {
  readonly caseId: number;
  readonly companyId: number;
}) {
  const returnTo = `/my/company-merge/${caseId}?companyId=${companyId}`;
  return (
    <CompanyMergeAccess returnTo={returnTo}>
      {({ accessToken, accountId }) => (
        <CompanyMergeCaseClient
          accessToken={accessToken}
          accountId={accountId}
          caseId={caseId}
          companyId={companyId}
          key={`${accountId}:${companyId}:${caseId}`}
        />
      )}
    </CompanyMergeAccess>
  );
}

export function CompanyMergeCaseClient({
  accessToken,
  accountId,
  caseId,
  companyId,
}: {
  readonly accessToken: string;
  readonly accountId: number;
  readonly caseId: number;
  readonly companyId: number;
}) {
  const scope = `${accountId}:${companyId}:${caseId}`;
  const router = useRouter();
  const [returningToRequests, setReturningToRequests] = useState(false);
  const [mergeCase, setMergeCase] = useState<CompanyMergeCaseResponse | null>(null);
  const [dependencies, setDependencies] = useState<ReviewDependencies | null>(null);
  const [loadedScope, setLoadedScope] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [operation, setOperation] = useState<string | null>(null);
  const mutationInFlight = useRef(false);
  const [requestDraft, setRequestDraft] = useState<{ key: string; message: string } | null>(null);
  const resendAttempt = useRef<{ key: string; command: ResendCompanyMergeRequest } | null>(null);
  const [operationError, setOperationError] = useState<string | null>(null);

  useEffect(() => {
    if (!returningToRequests) return;
    showToast("통합 요청을 거절했어요!", { backgroundColor: "#212529" });
    router.replace("/my/company-merge");
  }, [returningToRequests, router]);

  const load = useCallback(async () => {
    setLoadError(null);
    setLoadedScope("");
    try {
      const nextCase = await getCompanyMergeCase(accessToken, companyId, caseId);
      const nextDependencies = nextCase.actions.canReview !== null && isCompanyMergeReviewOpen(nextCase)
        ? await loadReviewDependencies(accessToken, nextCase.verifiedCompanyId)
        : null;
      setMergeCase(nextCase);
      setDependencies(nextDependencies);
      setOperationError(null);
      setLoadedScope(scope);
    } catch (cause) {
      setLoadError(loadErrorMessage(cause));
      setLoadedScope(scope);
    }
  }, [accessToken, caseId, companyId, scope]);

  useEffect(() => {
    let active = true;
    void getCompanyMergeCase(accessToken, companyId, caseId)
      .then(async (nextCase) => {
        const nextDependencies = nextCase.actions.canReview !== null && isCompanyMergeReviewOpen(nextCase)
          ? await loadReviewDependencies(accessToken, nextCase.verifiedCompanyId)
          : null;
        if (!active) return;
        setMergeCase(nextCase);
        setDependencies(nextDependencies);
        setLoadedScope(scope);
      })
      .catch((cause) => {
        if (!active) return;
        setLoadError(loadErrorMessage(cause));
        setLoadedScope(scope);
      });
    return () => {
      active = false;
    };
  }, [accessToken, caseId, companyId, scope]);

  function requestKey(current: CompanyMergeCaseResponse) {
    return `${scope}:${current.requestRound?.roundId ?? "first"}:${current.revision}`;
  }

  function sendRequest(current: CompanyMergeCaseResponse, message: string | null) {
    const { sourceCompanyId, caseId, revision, requestRound } = current;
    if (!requestRound) return requestCompanyMerge(accessToken, sourceCompanyId, caseId, revision, message);

    // 응답이 유실된 같은 요청만 최초에 사용한 번호로 다시 보낸다.
    const { roundId } = requestRound;
    const key = requestKey(current);
    const previous = resendAttempt.current;
    const command = previous?.key === key && previous.command.message === message
      ? previous.command : { commandId: crypto.randomUUID(), expectedRevision: revision, message };
    resendAttempt.current = { key, command };
    return resendCompanyMergeRequest(accessToken, sourceCompanyId, caseId, roundId, command);
  }

  async function mutate(
    operationName: string,
    command: (current: CompanyMergeCaseResponse) => Promise<CompanyMergeCaseResponse>,
  ): Promise<boolean> {
    if (!mergeCase || mutationInFlight.current) return false;
    mutationInFlight.current = true;
    setOperation(operationName);
    setOperationError(null);
    try {
      const nextCase = await command(mergeCase);
      if (operationName === "reject-case" && isRejectedByReviewer(nextCase, companyId)) {
        setReturningToRequests(true);
        return true;
      }
      setMergeCase(nextCase);
      if (operationName === "request") {
        setRequestDraft(null);
        resendAttempt.current = null;
        if (nextCase.status === "REVIEW_PENDING" && nextCase.reviewRequested && isCompanyMergeReviewOpen(nextCase) &&
          (!nextCase.requestRound || nextCase.requestRound.status === "ACTIVE")) {
          showToast("관리자에게 통합 요청을 보냈어요!", { backgroundColor: "#212529" });
        }
      }
      if (operationName === "appeal" && nextCase.status !== "APPEAL_SUBMITTED") {
        setOperationError(nextCase.status === "REJECTED"
          ? "현재 거절에 대한 이의제기는 접수되지 않았습니다. 최신 거절과 기한을 확인한 뒤 새로 접수해 주세요."
          : "현재 상태에서는 새 이의제기 접수를 확인할 수 없습니다. 최신 진행 상태를 확인해 주세요.");
        return false;
      }
      return true;
    } catch (cause) {
      setOperationError(operationErrorMessage(cause));
      const sourceCommand = operationName === "request" || operationName === "withdraw-request";
      const status = cause instanceof CompanyMergeApiError ? cause.status : null;
      const uncertain = sourceCommand && (status === null || status >= 500);
      if (operationName === "request" && !uncertain) resendAttempt.current = null;
      if (sourceCommand && status === 404) {
        router.replace("/my/company-merge");
      } else if (uncertain || status === 403 || status === 409) {
        try {
          const nextCase = await getCompanyMergeCase(accessToken, companyId, caseId);
          const nextDependencies = nextCase.actions.canReview !== null && isCompanyMergeReviewOpen(nextCase)
            ? await loadReviewDependencies(accessToken, nextCase.verifiedCompanyId) : null;
          setMergeCase(nextCase);
          setDependencies(nextDependencies);
          if (uncertain && nextCase.revision !== mergeCase.revision) {
            setOperationError("응답을 확인하지 못해 최신 상태를 다시 불러왔어요.");
          }
        } catch (refreshError) {
          setLoadError(loadErrorMessage(refreshError));
        }
      }
      return false;
    } finally {
      mutationInFlight.current = false;
      setOperation(null);
    }
  }

  if (returningToRequests) return <StatePanel label="통합 요청 목록을 확인하고 있어요." loading />;
  if (loadedScope !== scope) return <StatePanel label="회사 합치기 상태를 불러오고 있어요." loading />;
  if (loadError) {
    return (
      <StatePanel label={loadError}>
        <Button onClick={() => void load()} size="sm">다시 불러오기</Button>
      </StatePanel>
    );
  }
  if (!mergeCase) return <StatePanel label="회사 합치기 상태를 찾을 수 없습니다." />;
  const draftKey = requestKey(mergeCase);
  const refreshBelow = mergeCase.actions.canRequest !== null
    ? mergeCase.status === "REJECTED" || isSourceRequestLayout(mergeCase)
    : mergeCase.status === "REVIEW_PENDING" && isCompanyMergeReviewOpen(mergeCase);
  // 시안에 있는 일반 신청 화면은 오류가 났을 때만 새로고침을 둔다. 제안 수락·거절·무응답 등 다른 경로에서는 유지한다.
  const openingOrigin = mergeCase.reviewOpening?.origin;
  const refreshHidden = refreshBelow && !operationError
    && mergeCase.rejectionOrigin !== "SOURCE_PROPOSAL_DECLINED" && (!openingOrigin || openingOrigin === "SOURCE_REQUEST");

  return (
    <div className={refreshBelow ? "relative flex flex-col" : "relative"}>
      {!refreshHidden && <div className={refreshBelow ? "order-last mt-6 flex justify-end" : "mb-5 flex justify-end xl:absolute xl:right-0 xl:top-2"}><Button disabled={operation !== null} onClick={() => void load()} size="sm" variant="secondary">최신 상태 새로고침</Button></div>}
      {operationError ? (
        <p aria-live="polite" className="mb-5 rounded-lg bg-[#fff4f4] px-4 py-3 type-body-8 text-[#c63f3f]">
          {operationError}
        </p>
      ) : null}

      {mergeCase.actions.canRequest !== null ? (
        <CompanyMergeSourceStatus
          mergeCase={mergeCase}
          message={requestDraft?.key === draftKey ? requestDraft.message : mergeCase.requestMessage ?? ""}
          onMessage={(message) => setRequestDraft({ key: draftKey, message })}
          onAppeal={(message, idempotencyKey) => mutate("appeal", (current) => appealCompanyMergeCase(
            accessToken,
            current.sourceCompanyId,
            current.caseId,
            current.revision,
            idempotencyKey,
            message,
          ))}
          onInquiry={(message, idempotencyKey) => mutate("inquiry", (current) => submitCompanyMergeInquiry(
            accessToken,
            current.sourceCompanyId,
            current.caseId,
            current.revision,
            idempotencyKey,
            message,
          ))}
          onRespond={(decision, reason) => void mutate("proposal-response", (current) => respondToCompanyMergeProposal(
            accessToken, current.sourceCompanyId, current.caseId, current.revision, decision, reason,
          ))}
          onRequest={(message) => void mutate("request", (current) => sendRequest(current, message))}
          onWithdraw={(roundId) => void mutate("withdraw-request", (current) => withdrawCompanyMergeRequest(
            accessToken, current.sourceCompanyId, current.caseId, roundId, current.revision,
          ))}
          onFindCompany={() => router.push("/auth/company/find?entry=my")}
          operation={operation}
        />
      ) : !isCompanyMergeReviewOpen(mergeCase) ? (
        <div>
          <CaseHeading mergeCase={mergeCase} />
          <CompanyMergeProposal mergeCase={mergeCase} source={false} operation={operation}
            onPropose={(message) => void mutate("propose", (current) => proposeCompanyMerge(
              accessToken, current.verifiedCompanyId, current.caseId, current.revision, message,
            ))} />
          <StatePanel label={targetSummary(mergeCase)} />
        </div>
      ) : dependencies ? (
        <div>
          <CompanyMergeReview
            definitions={dependencies.definitions}
            mergeCase={mergeCase}
            operationError={operationError}
            onApproveRepresentatives={() => void mutate(
              "representative-approval",
              (current) => approveCompanyMergeRepresentatives(
                accessToken,
                current.verifiedCompanyId,
                current.caseId,
                current.revision,
              ),
            )}
            onDecideManualSettings={(decision) => void mutate(
              "manual-settings",
              (current) => decideCompanyMergeManualSettings(
                accessToken,
                current.verifiedCompanyId,
                current.caseId,
                current.revision,
                decision,
              ),
            )}
            onDecideMember={(membershipId, decision, draft) => mutate(
              "member-decision",
              (current) => decideCompanyMergeMember(
                accessToken,
                current.verifiedCompanyId,
                current.caseId,
                membershipId,
                { expectedRevision: current.revision, decision, draft },
              ),
            )}
            onDecideMembers={(selector, decision, draft) => mutate(
              "member-decision",
              (current) => decideCompanyMergeMembers(
                accessToken,
                current.verifiedCompanyId,
                current.caseId,
                bulkCommand(current.revision, selector, decision, draft),
              ),
            )}
            onFinalize={() => void mutate("finalize", (current) => finalizeCompanyMergeCase(
              accessToken,
              current.verifiedCompanyId,
              current.caseId,
              current.revision,
            ))}
            onRejectCase={(reason) => void mutate("reject-case", (current) => rejectCompanyMergeCase(
              accessToken,
              current.verifiedCompanyId,
              current.caseId,
              current.revision,
              reason,
            ))}
            operation={operation}
            positions={dependencies.positions}
          />
          {/* 기존 회사가 직접 신청한 일반 경로는 시안처럼 안내를 두지 않는다. */}
          {mergeCase.reviewOpening?.origin !== "SOURCE_REQUEST" && <ReviewOpeningNotice mergeCase={mergeCase} />}
          <CompanyMergeProposal mergeCase={mergeCase} source={false} operation={operation} />
        </div>
      ) : (
        <StatePanel label="회사 합치기 검토에 필요한 직급과 권한 정보를 불러오지 못했습니다." />
      )}
    </div>
  );
}

function bulkCommand(
  expectedRevision: number,
  selector: MemberSelector,
  decision: "APPROVE" | "REJECT",
  draft: CompanyMergeMemberDraftRequest | null,
) {
  return {
    expectedRevision,
    sourcePositionId: selector.kind === "POSITION" ? selector.positionId : null,
    sourceMembershipIds: selector.kind === "MEMBERS" ? selector.membershipIds : [],
    decision,
    draft,
  } as const;
}

async function loadReviewDependencies(
  accessToken: string,
  verifiedCompanyId: number,
): Promise<ReviewDependencies> {
  const [definitions, positions] = await Promise.all([
    getCompanyPermissionDefinitions(accessToken),
    getCompanyPositions(accessToken, verifiedCompanyId),
  ]);
  return { definitions, positions };
}

function loadErrorMessage(error: unknown): string {
  if (!(error instanceof CompanyMergeApiError)) return "회사 합치기 상태를 불러오지 못했습니다.";
  if (error.status === 403) return "이 회사 합치기 내용을 볼 권한이 없습니다.";
  if (error.status === 404) return "진행 중인 회사 합치기 내용을 찾을 수 없습니다.";
  return error.message;
}

function operationErrorMessage(error: unknown): string {
  if (!(error instanceof CompanyMergeApiError)) return "회사 합치기 작업을 처리하지 못했습니다.";
  if (error.code === "COMPANY_MERGE_REVISION_CONFLICT") return "다른 사용자가 먼저 변경했습니다. 최신 상태를 확인한 뒤 다시 시도해 주세요.";
  if (error.code === "COMPANY_MERGE_REPRESENTATIVE_APPROVAL_REQUIRED") return "새 공동대표 추가에 기존 대표자의 승인이 필요합니다.";
  if (error.status === 403) return "이 작업을 처리할 권한이 없습니다.";
  if (error.status >= 500 || error.message === error.code || /^COMPANY_MERGE_HTTP_\d+$/.test(error.message)) {
    return "회사 합치기 작업을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.";
  }
  return error.message;
}

function StatePanel({
  children,
  label,
  loading = false,
}: {
  readonly children?: React.ReactNode;
  readonly label: string;
  readonly loading?: boolean;
}) {
  return (
    <div className="rounded-xl bg-grayscale-50 px-6 py-12 text-center">
      {loading ? <span aria-hidden className="mx-auto mb-4 block size-8 animate-spin rounded-full border-4 border-primary-200 border-t-primary-400" /> : null}
      <p className="type-body-8 text-grayscale-600">{label}</p>
      {children ? <div className="mt-5">{children}</div> : null}
    </div>
  );
}

function targetSummary(mergeCase: CompanyMergeCaseResponse): string {
  if (mergeCase.status === "REJECTED") return `${mergeCase.rejectionOrigin === "SOURCE_PROPOSAL_DECLINED" ? "기존 회사가 제안을 거절했습니다." : "회사 합치기가 거절됐습니다."} 이의제기 기한: ${mergeCase.appealDueAt ? formatMergeDateTime(mergeCase.appealDueAt) : "확인 필요"}. 거절 후 3일 내 이의제기하면 정리가 보류되며 운영자가 심사합니다. 이의제기가 없으면 정리가 진행됩니다.`;
  if (mergeCase.status === "APPEAL_SUBMITTED") return "이의제기가 접수되어 운영자가 심사 중입니다. 기존 회사 정리가 보류됩니다.";
  if (mergeCase.status === "CLEANUP_PENDING") return "기존 회사 정리가 진행 중입니다.";
  if (mergeCase.status === "CLEANUP_COMPLETED") return "기존 회사 정리가 완료됐습니다.";
  if (mergeCase.status === "FINALIZED") return "회사 합치기가 완료됐습니다.";
  if (mergeCase.actions.canPropose === undefined && !visibleCompanyMergeProposal(mergeCase)) return `${mergeCase.sourceCompanyName}에서 합치기 요청을 보내면 구성원 검토를 시작할 수 있습니다.`;
  return "검토가 시작되기 전에는 구성원 상세와 수동 설정을 확인할 수 없습니다. 기존 회사의 요청·제안 수락 또는 제안 후 7일 무응답에 따라 검토가 시작됩니다.";
}
