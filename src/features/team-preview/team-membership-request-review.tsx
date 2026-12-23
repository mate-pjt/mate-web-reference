"use client";

import Link from "@/components/ui/fixture-link";
import { useCallback, useEffect, useState } from "react";

import { formatCompanyDate } from "@/data/shared/company-date";
import { ReferenceDialog } from "@/components/ui/reference-dialog";
import { Button } from "@/components/ui/button";
import type { ApproveCompanyMembershipRequest, CompanyMembershipRequestReviewResponse, RejectCompanyMembershipRequest } from "@/data/company-membership/review-api-types";
import {
  approveCompanyMembershipRequest,
  CompanyMembershipReviewApiError,
  getCompanyMembershipRequestReview,
  rejectCompanyMembershipRequest,
} from "@/data/company-membership/review-client";
import type { CompanyPermissionDefinitionResponse, CompanyPositionResponse } from "@/data/company-team/api-types";
import { getCompanyPermissionDefinitions, getCompanyPositions } from "@/data/company-team/client";

import { useCompanyTeamSession } from "./company-team-access";
import { TeamMembershipRequestReviewForm } from "./team-membership-request-review-form";

type ReviewDependencies = {
  readonly definitions: CompanyPermissionDefinitionResponse;
  readonly positions: readonly CompanyPositionResponse[];
  readonly request: CompanyMembershipRequestReviewResponse;
};

type ReviewPresentation = { readonly presentation?: "page" | "dialog"; readonly onClose?: () => void; readonly onProcessed?: (status: "APPROVED" | "REJECTED") => void };
export function TeamMembershipRequestReviewConnected({ requestId, onProcessed, ...presentation }: { readonly requestId: number } & ReviewPresentation) {
  const session = useCompanyTeamSession();
  return (
    <TeamMembershipRequestReview
      accessToken={session.accessToken}
      accountId={session.accountId}
      companyId={session.companyId}
      key={`${session.accountId}:${session.companyId}:${requestId}`}
      requestId={requestId}
      {...presentation}
      onProcessed={status => {
        if (status === "APPROVED") session.refreshMemberCount();
        onProcessed?.(status);
      }}
    />
  );
}

export function TeamMembershipRequestReview({
  accessToken,
  accountId,
  companyId,
  requestId,
  presentation = "page",
  onClose,
  onProcessed,
}: {
  readonly accessToken: string;
  readonly accountId: number;
  readonly companyId: number;
  readonly requestId: number;
} & ReviewPresentation) {
  const scope = `${accountId}:${companyId}:${requestId}`;
  const [dependencies, setDependencies] = useState<ReviewDependencies | null>(null);
  const [loadedScope, setLoadedScope] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [operation, setOperation] = useState<"approve" | "reject" | null>(null);
  const [operationError, setOperationError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    setLoadedScope("");
    try {
      const [request, definitions, positions] = await Promise.all([
        getCompanyMembershipRequestReview(accessToken, companyId, requestId),
        getCompanyPermissionDefinitions(accessToken),
        getCompanyPositions(accessToken, companyId),
      ]);
      setDependencies({ definitions, positions, request });
      setLoadedScope(scope);
    } catch (cause) {
      setLoadError(reviewLoadErrorMessage(cause));
      setLoadedScope(scope);
    }
  }, [accessToken, companyId, requestId, scope]);

  useEffect(() => {
    let active = true;
    void Promise.all([
      getCompanyMembershipRequestReview(accessToken, companyId, requestId),
      getCompanyPermissionDefinitions(accessToken),
      getCompanyPositions(accessToken, companyId),
    ])
      .then(([request, definitions, positions]) => {
        if (!active) return;
        setDependencies({ definitions, positions, request });
        setLoadedScope(scope);
      })
      .catch((cause) => {
        if (!active) return;
        setLoadError(reviewLoadErrorMessage(cause));
        setLoadedScope(scope);
      });
    return () => {
      active = false;
    };
  }, [accessToken, companyId, requestId, scope]);

  async function approve(command: ApproveCompanyMembershipRequest) {
    if (operation) return;
    setOperation("approve");
    setOperationError(null);
    try {
      const request = await approveCompanyMembershipRequest(accessToken, companyId, requestId, command);
      setDependencies((current) => current ? { ...current, request } : current);
      if (request.status === "APPROVED") onProcessed?.("APPROVED");
    } catch (cause) {
      setOperationError(reviewOperationErrorMessage(cause));
      if (cause instanceof CompanyMembershipReviewApiError && cause.status === 409) {
        await reloadAfterConflict(accessToken, companyId, requestId, setDependencies);
      }
    } finally {
      setOperation(null);
    }
  }

  async function reject(command: RejectCompanyMembershipRequest) {
    if (operation) return;
    setOperation("reject");
    setOperationError(null);
    try {
      const request = await rejectCompanyMembershipRequest(accessToken, companyId, requestId, command);
      setDependencies((current) => current ? { ...current, request } : current);
      if (request.status === "REJECTED") onProcessed?.("REJECTED");
    } catch (cause) {
      setOperationError(reviewOperationErrorMessage(cause));
      if (cause instanceof CompanyMembershipReviewApiError && cause.status === 409) {
        await reloadAfterConflict(accessToken, companyId, requestId, setDependencies);
      }
    } finally {
      setOperation(null);
    }
  }

  const wrapState = (children: React.ReactNode) => presentation === "dialog" ? <ReferenceDialog variant="form" wide title={"팀원으로 함께할지\n결정해 주세요!"} onClose={() => onClose?.()}>{children}</ReferenceDialog> : children;
  if (loadedScope !== scope) return wrapState(<StatePanel label="소속 신청 상세를 불러오고 있어요." loading />);
  if (loadError) {
    return wrapState(
      <StatePanel label={loadError}>
        <Button onClick={() => void load()} size="sm">다시 불러오기</Button>
      </StatePanel>
    );
  }
  if (!dependencies) return wrapState(<StatePanel label="소속 신청 상세를 불러오지 못했습니다." />);

  const { request } = dependencies;
  if (request.status !== "PENDING") {
    return wrapState(
      <StatePanel label={request.status === "APPROVED" ? "소속 신청을 승인했습니다." : "소속 신청을 거절했습니다."}>
        <Link className="type-body-7 text-primary-700" href="/my/team/requests">소속 신청 목록으로 돌아가기</Link>
      </StatePanel>
    );
  }

  if (presentation === "dialog") return <TeamMembershipRequestReviewForm definitions={dependencies.definitions} key={`${request.requestId}:${request.version}`} onApprove={command => void approve(command)} onReject={command => void reject(command)} operation={operation} positions={dependencies.positions} request={request} presentation="dialog" onClose={onClose} summary={<MembershipReviewSummary request={request} />} operationError={operationError} />;

  return (
    <div>
      <div className="flex items-start justify-between gap-6">
        <div>
          <Link className="type-body-8 text-grayscale-500 hover:text-grayscale-700" href="/my/team/requests">← 소속 신청 목록</Link>
          <h1 className="mt-4 type-heading-5 text-grayscale-800">소속 신청 검토</h1>
          <p className="mt-2 type-body-8 text-grayscale-600">신청 내용과 최종 승인 내용을 구분해 확인해 주세요.</p>
        </div>
        <span className="rounded-full bg-primary-100 px-3 py-2 type-body-7 text-primary-700">승인 대기</span>
      </div>

      <section className="mt-8 rounded-xl bg-grayscale-50 p-6">
        <h2 className="type-heading-7 text-grayscale-800">신청자가 보낸 내용</h2>
        <dl className="mt-5 grid grid-cols-2 gap-x-10 gap-y-5">
          <Information label="이름" value={request.accountName ?? "이름 미제공"} />
          <Information label="Google 확인 이메일" value={request.googleVerifiedEmail ?? "이메일 미제공"} />
          <Information label="신청 유형" value={request.requestedRepresentative ? "대표자" : "일반 구성원"} />
          <Information
            label="신청 직급"
            value={request.requestedRepresentative ? "대표자 자동 적용" : request.requestedPositionName ?? request.proposedPositionName ?? "미입력"}
          />
          <Information className="col-span-2" label="메시지" value={request.message ?? "남긴 메시지가 없습니다."} />
          <Information label="신청일" value={formatDateTime(request.createdAt)} />
        </dl>
      </section>

      {operationError ? (
        <p aria-live="polite" className="mt-5 rounded-lg bg-[#fff4f4] px-4 py-3 type-body-8 text-[#c63f3f]">
          {operationError}
        </p>
      ) : null}

      <TeamMembershipRequestReviewForm
        definitions={dependencies.definitions}
        key={`${request.requestId}:${request.version}`}
        onApprove={(command) => void approve(command)}
        onReject={(command) => void reject(command)}
        operation={operation}
        positions={dependencies.positions}
        request={request}
      />
    </div>
  );
}

async function reloadAfterConflict(
  accessToken: string,
  companyId: number,
  requestId: number,
  setDependencies: React.Dispatch<React.SetStateAction<ReviewDependencies | null>>,
): Promise<void> {
  try {
    const request = await getCompanyMembershipRequestReview(accessToken, companyId, requestId);
    setDependencies((current) => current ? { ...current, request } : current);
  } catch {
    // 완료되거나 취소된 신청은 pending 상세에서 사라진다. 기존 내용을 유지하고 목록 이동을 안내한다.
  }
}

function reviewLoadErrorMessage(error: unknown): string {
  if (error instanceof CompanyMembershipReviewApiError && error.status === 403) return "이 소속 신청을 볼 권한이 없습니다.";
  if (error instanceof CompanyMembershipReviewApiError && error.status === 404) return "대기 중인 소속 신청을 찾을 수 없습니다.";
  return "소속 신청 상세를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.";
}

function reviewOperationErrorMessage(error: unknown): string {
  if (!(error instanceof CompanyMembershipReviewApiError)) return "소속 신청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.";
  if (error.code === "CR007") return "대표자 승인 권한이 없습니다.";
  if (error.status === 409) return "신청 상태가 다른 곳에서 변경되었습니다. 목록에서 최신 상태를 확인해 주세요.";
  return error.message;
}

export function MembershipReviewSummary({ request }: { request: CompanyMembershipRequestReviewResponse }) {
  return <dl className="grid grid-cols-2 gap-4 [&_dt]:text-grayscale-600 [&_dd]:text-[#343a40] rounded-2xl bg-grayscale-50 p-4">
    <Information label="이름" value={request.accountName ?? "이름 미제공"} /><Information label="Google확인 이메일" value={request.googleVerifiedEmail ?? "이메일 미제공"} />
    <Information label="신청유형" value={request.requestedRepresentative ? "대표자" : "팀원"} /><Information label="신청직급" value={request.requestedRepresentative ? "대표자 자동 적용" : request.requestedPositionName ?? request.proposedPositionName ?? "미입력"} />
    <Information label="메시지" value={request.message ?? "메시지 없음"} /><Information label="신청일" value={formatDateTime(request.createdAt)} />
  </dl>;
}

function Information({ className = "", label, value }: { readonly className?: string; readonly label: string; readonly value: string }) {
  return (
    <div className={className}>
      <dt className="text-sm font-medium leading-5 text-grayscale-500">{label}</dt>
      <dd className="mt-1 break-words whitespace-pre-wrap text-base font-semibold leading-[22px] text-grayscale-700">{value}</dd>
    </div>
  );
}

function formatDateTime(value: string): string {
  return formatCompanyDate(value).split("-").join(".");
}

function StatePanel({ children, label, loading = false }: { readonly children?: React.ReactNode; readonly label: string; readonly loading?: boolean }) {
  return (
    <div className="mt-8 rounded-xl bg-grayscale-50 px-6 py-12 text-center">
      {loading ? <span aria-hidden className="mx-auto mb-4 block size-8 animate-spin rounded-full border-4 border-primary-200 border-t-primary-400" /> : null}
      <p className="type-body-8 text-grayscale-600">{label}</p>
      {children ? <div className="mt-5">{children}</div> : null}
    </div>
  );
}
