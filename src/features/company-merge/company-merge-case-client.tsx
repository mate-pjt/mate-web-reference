"use client";

import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import type {
  CompanyMergeCaseResponse,
  CompanyMergeMemberDraftRequest,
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
import { CompanyMergeReview } from "./company-merge-review";
import { CompanyMergeSourceStatus } from "./company-merge-source-status";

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

function CompanyMergeCaseClient({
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
  const [mergeCase, setMergeCase] = useState<CompanyMergeCaseResponse | null>(null);
  const [dependencies, setDependencies] = useState<ReviewDependencies | null>(null);
  const [loadedScope, setLoadedScope] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [operation, setOperation] = useState<string | null>(null);
  const [operationError, setOperationError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    setLoadedScope("");
    try {
      const nextCase = await getCompanyMergeCase(accessToken, companyId, caseId);
      const nextDependencies = nextCase.actions.canReview !== null
        ? await loadReviewDependencies(accessToken, nextCase.verifiedCompanyId)
        : null;
      setMergeCase(nextCase);
      setDependencies(nextDependencies);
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
        const nextDependencies = nextCase.actions.canReview !== null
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

  async function mutate(
    operationName: string,
    command: (current: CompanyMergeCaseResponse) => Promise<CompanyMergeCaseResponse>,
  ): Promise<boolean> {
    if (!mergeCase || operation) return false;
    setOperation(operationName);
    setOperationError(null);
    try {
      setMergeCase(await command(mergeCase));
      return true;
    } catch (cause) {
      setOperationError(operationErrorMessage(cause));
      if (cause instanceof CompanyMergeApiError && cause.code === "COMPANY_MERGE_REVISION_CONFLICT") {
        try {
          setMergeCase(await getCompanyMergeCase(accessToken, companyId, caseId));
        } catch {
          // 최신 조회까지 실패하면 기존 화면을 유지하고 사용자가 다시 불러올 수 있게 한다.
        }
      }
      return false;
    } finally {
      setOperation(null);
    }
  }

  if (loadedScope !== scope) return <StatePanel label="회사 합치기 상태를 불러오고 있어요." loading />;
  if (loadError) {
    return (
      <StatePanel label={loadError}>
        <Button onClick={() => void load()} size="sm">다시 불러오기</Button>
      </StatePanel>
    );
  }
  if (!mergeCase) return <StatePanel label="회사 합치기 상태를 찾을 수 없습니다." />;

  return (
    <div>
      {operationError ? (
        <p aria-live="polite" className="mb-5 rounded-lg bg-[#fff4f4] px-4 py-3 type-body-8 text-[#c63f3f]">
          {operationError}
        </p>
      ) : null}

      {mergeCase.actions.canRequest !== null ? (
        <CompanyMergeSourceStatus
          mergeCase={mergeCase}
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
          onRequest={(message) => void mutate("request", (current) => requestCompanyMerge(
            accessToken,
            current.sourceCompanyId,
            current.caseId,
            current.revision,
            message,
          ))}
          operation={operation}
        />
      ) : dependencies ? (
        <CompanyMergeReview
          definitions={dependencies.definitions}
          key={mergeCase.revision}
          mergeCase={mergeCase}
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
          onDecideMember={(membershipId, decision, draft) => void mutate(
            "member-decision",
            (current) => decideCompanyMergeMember(
              accessToken,
              current.verifiedCompanyId,
              current.caseId,
              membershipId,
              { expectedRevision: current.revision, decision, draft },
            ),
          )}
          onDecideMembers={(selector, decision, draft) => void mutate(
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
  if (error.code === "COMPANY_MERGE_REVISION_CONFLICT") return "다른 사용자가 먼저 변경했습니다. 최신 내용을 다시 불러왔어요.";
  if (error.code === "COMPANY_MERGE_REPRESENTATIVE_APPROVAL_REQUIRED") return "새 공동대표 추가에 기존 대표자의 승인이 필요합니다.";
  if (error.status === 403) return "이 작업을 처리할 권한이 없습니다.";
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
