"use client";

import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import { ReferenceDialog } from "@/components/ui/reference-dialog";
import { FigmaToast } from "@/components/ui/figma-page";
import type { CompanyMembershipRequestReviewPageResponse } from "@/data/company-membership/review-api-types";
import { formatCompanyDate } from "@/data/shared/company-date";
import type { CompanyInvitationPageResponse, CompanyInvitationResponse } from "@/data/company-invitations/api-types";
import {
  cancelCompanyInvitation,
  CompanyInvitationApiError,
  createCompanyInvitation,
  getCompanyInvitation,
  getCompanyInvitations,
  resendCompanyInvitation,
  updateCompanyInvitation,
} from "@/data/company-invitations/client";
import {
  buildCreateCompanyInvitationRequest,
  buildUpdateCompanyInvitationRequest,
  emptyCompanyInvitationDraft,
  invitationDraftFromResponse,
  type CompanyInvitationDraft,
} from "@/data/company-invitations/form-state";
import type { CompanyPermissionDefinitionResponse, CompanyPositionResponse } from "@/data/company-team/api-types";
import { getCompanyPermissionDefinitions, getCompanyPositions } from "@/data/company-team/client";

import { useCompanyTeamSession } from "./company-team-access";
import { TeamInvitationModal } from "./team-invitation-modal";
import { TeamRequestRow, TeamRequestsBanner, TeamRequestsEmpty, cancelInvitationButtonClass, teamRequestButtonClass } from "./team-request-presentation";

export type JoinRequestPageState = { readonly result: CompanyMembershipRequestReviewPageResponse | null; readonly loading: boolean; readonly error: string | null; readonly retry: () => void; readonly onPage: (page: number) => void; readonly onReview: (id: number) => void };

const PAGE_SIZE = 10;

type InvitationDependencies = {
  readonly definitions: CompanyPermissionDefinitionResponse;
  readonly invitations: CompanyInvitationPageResponse;
  readonly positions: readonly CompanyPositionResponse[];
};

type InvitationModalState =
  | { readonly mode: "create"; readonly invitation: null }
  | { readonly mode: "edit" | "resend"; readonly invitation: CompanyInvitationResponse };

export function TeamInvitationManagerConnected({ requests }: { readonly requests?: JoinRequestPageState }) {
  const session = useCompanyTeamSession();
  return (
    <TeamInvitationManager
      accessToken={session.accessToken}
      accountId={session.accountId}
      companyId={session.companyId}
      canViewInvitations={session.hasPermission("COMPANY_MEMBER_LIST_VIEW")}
      requests={requests}
      key={`${session.accountId}:${session.companyId}`}
    />
  );
}

export function TeamInvitationManager({
  accessToken,
  accountId,
  companyId,
  canViewInvitations = true,
  requests,
}: {
  readonly accessToken: string;
  readonly accountId: number;
  readonly companyId: number;
  readonly canViewInvitations?: boolean;
  readonly requests?: JoinRequestPageState;
}) {
  const [pageNumber, setPageNumber] = useState(0);
  const scope = `${accountId}:${companyId}:${pageNumber}`;
  const [dependencies, setDependencies] = useState<InvitationDependencies | null>(null);
  const { now, today } = useInvitationClock(dependencies?.invitations.content);
  const [loadedScope, setLoadedScope] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [modal, setModal] = useState<InvitationModalState | null>(null);
  const [draft, setDraft] = useState<CompanyInvitationDraft>(emptyCompanyInvitationDraft);
  const [action, setAction] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<CompanyInvitationResponse | null>(null);
  useEffect(() => { if (!notice) return; const timeout = setTimeout(() => setNotice(null), 5000); return () => clearTimeout(timeout); }, [notice]);

  const load = useCallback(async () => {
    setLoadedScope("");
    setLoadError(null);
    try {
      const [invitations, definitions, positions] = await Promise.all([
        canViewInvitations ? getCompanyInvitations(accessToken, companyId, pageNumber, PAGE_SIZE) : Promise.resolve(emptyInvitations()),
        canViewInvitations ? getCompanyPermissionDefinitions(accessToken) : Promise.resolve({ catalogVersion: "", categories: [], presets: [] }),
        canViewInvitations ? getCompanyPositions(accessToken, companyId) : Promise.resolve([]),
      ]);
      setDependencies({ invitations, definitions, positions });
      setLoadedScope(scope);
    } catch (cause) {
      setLoadError(invitationErrorMessage(cause));
      setLoadedScope(scope);
    }
  }, [accessToken, canViewInvitations, companyId, pageNumber, scope]);

  useEffect(() => {
    let active = true;
    void Promise.all([
      canViewInvitations ? getCompanyInvitations(accessToken, companyId, pageNumber, PAGE_SIZE) : Promise.resolve(emptyInvitations()),
      canViewInvitations ? getCompanyPermissionDefinitions(accessToken) : Promise.resolve({ catalogVersion: "", categories: [], presets: [] }),
      canViewInvitations ? getCompanyPositions(accessToken, companyId) : Promise.resolve([]),
    ])
      .then(([invitations, definitions, positions]) => {
        if (!active) return;
        setDependencies({ invitations, definitions, positions });
        setLoadedScope(scope);
      })
      .catch((cause) => {
        if (!active) return;
        setLoadError(invitationErrorMessage(cause));
        setLoadedScope(scope);
      });
    return () => {
      active = false;
    };
  }, [accessToken, canViewInvitations, companyId, pageNumber, scope]);

  function openCreate() {
    if (!dependencies?.invitations.capabilities.canInvite) return;
    const initial = emptyCompanyInvitationDraft();
    setDraft(initial);
    setModal({ mode: "create", invitation: null });
    setActionError(null);
    setNotice(null);
  }

  async function openEdit(invitationId: number, mode: "edit" | "resend" = "edit") {
    if (!dependencies?.invitations.capabilities.canInvite || action) return;
    setAction(`detail:${invitationId}`);
    setActionError(null);
    try {
      const invitation = await getCompanyInvitation(accessToken, companyId, invitationId);
      setDraft(invitationDraftFromResponse(invitation, dependencies.definitions));
      setModal({ mode, invitation });
    } catch (cause) {
      setActionError(invitationErrorMessage(cause));
    } finally {
      setAction(null);
    }
  }

  async function submitModal() {
    if (!dependencies || !modal || action) return;
    const submission = modal.mode === "create"
      ? {
          mode: "create" as const,
          command: buildCreateCompanyInvitationRequest(draft, dependencies.definitions),
        }
      : {
          mode: "edit" as const,
          invitationId: modal.invitation.invitationId,
          command: buildUpdateCompanyInvitationRequest(draft, dependencies.definitions, modal.invitation.version),
        };
    if (!submission.command) {
      setActionError("이름, 이메일, 직급, 권한과 메시지 길이를 다시 확인해 주세요.");
      return;
    }
    setAction("save");
    setActionError(null);
    try {
      if (submission.mode === "create") {
        await createCompanyInvitation(accessToken, companyId, submission.command);
        setNotice("팀원을 초대했어요!");
      } else {
        if (modal.mode === "create") return;
        if (modal.mode === "resend") {
          const before = buildUpdateCompanyInvitationRequest(invitationDraftFromResponse(modal.invitation, dependencies.definitions), dependencies.definitions, modal.invitation.version);
          const unchanged = JSON.stringify(before) === JSON.stringify(submission.command);
          if (!unchanged && isExpired(modal.invitation, now)) {
            setActionError("초대가 만료돼 변경한 내용을 보낼 수 없어요. 창을 다시 열어 기존 내용으로 재발송해 주세요.");
            return;
          }
          const current = unchanged ? modal.invitation : await updateCompanyInvitation(accessToken, companyId, submission.invitationId, submission.command);
          await resendCompanyInvitation(accessToken, companyId, current.invitationId, current.version);
          setNotice("초대를 다시 보냈어요!");
        } else {
          await updateCompanyInvitation(accessToken, companyId, submission.invitationId, submission.command);
          setNotice("초대 내용을 변경했어요!");
        }
      }
      setModal(null);
      await load();
    } catch (cause) {
      setActionError(invitationErrorMessage(cause));
      if (modal.mode !== "create" && cause instanceof CompanyInvitationApiError && cause.status === 409) {
        await refreshEditingInvitation(modal.invitation.invitationId, dependencies.definitions);
      }
    } finally {
      setAction(null);
    }
  }

  async function refreshEditingInvitation(invitationId: number, definitions: CompanyPermissionDefinitionResponse) {
    try {
      const invitation = await getCompanyInvitation(accessToken, companyId, invitationId);
      setDraft(invitationDraftFromResponse(invitation, definitions));
      setModal(current => ({ mode: current?.mode === "resend" ? "resend" : "edit", invitation }));
    } catch {
      setModal(null);
      await load();
    }
  }

  async function cancel(invitation: CompanyInvitationResponse) {
    if (action || isExpired(invitation, now) || !dependencies?.invitations.capabilities.canInvite) return;
    setAction(`cancel:${invitation.invitationId}`);
    setActionError(null);
    setNotice(null);
    try {
      await cancelCompanyInvitation(accessToken, companyId, invitation.invitationId, invitation.version);
      setNotice("보낸 초대를 취소했어요!");
      setCancelTarget(null);
      await load();
    } catch (cause) {
      setActionError(invitationErrorMessage(cause));
      if (cause instanceof CompanyInvitationApiError && cause.status === 409) { setCancelTarget(null); await load(); }
    } finally {
      setAction(null);
    }
  }

  if (loadedScope !== scope) return <StatePanel label="대기 중인 초대를 불러오고 있어요." loading />;
  if (loadError) {
    return <StatePanel label={loadError}><Button onClick={() => void load()} size="sm">다시 불러오기</Button></StatePanel>;
  }
  if (!dependencies) return <StatePanel label="초대 목록을 불러오지 못했습니다." />;

  const { capabilities } = dependencies.invitations;
  const invitationCount = dependencies.invitations.totalElements;
  const requestCount = requests?.result?.totalElements ?? 0;
  const empty = invitationCount + requestCount === 0 && !requests?.loading && !requests?.error;
  const expiredCancel = cancelTarget && isExpired(cancelTarget, now);
  const invite = <button type="button" disabled={!capabilities.canInvite || action !== null} onClick={openCreate} className={`h-12 rounded-xl bg-primary-400 text-base font-semibold leading-[22px] text-white disabled:opacity-40 ${empty ? "w-[123px]" : "w-[145px]"}`}>{empty ? "팀원 초대하기" : "새 팀원 초대하기"}</button>;
  return <section>
    {empty ? <TeamRequestsEmpty invite={invite} /> : <TeamRequestsBanner invitations={invitationCount} requests={requestCount} invite={invite} />}
    {!capabilities.canInvite && <p className="mt-4 text-sm text-grayscale-500">팀원을 초대할 권한이 없습니다.</p>}
    {actionError && !modal && <p role="alert" className="mt-4 rounded-lg bg-danger-surface p-3 text-sm text-danger">{actionError}</p>}
    {requests?.loading && <p role="status" className="py-6 text-sm text-grayscale-500">합류 신청을 불러오고 있어요.</p>}
    {requests?.error && <div role="alert" className="py-6 text-sm text-danger">{requests.error}<Button size="sm" onClick={requests.retry}>다시 불러오기</Button></div>}
    {!empty && <div className={`mt-6 grid gap-4 ${invitationCount && requestCount ? "xl:grid-cols-2" : ""}`}>
      {dependencies.invitations.content.map(invitation => {
        const disabled = action !== null || !capabilities.canInvite;
        const expired = isExpired(invitation, now);
        return <TeamRequestRow
          key={`invitation:${invitation.invitationId}`}
          kind="invitation"
          email={<button type="button" aria-label={`${invitation.invitedEmail} 초대 내용 편집`} disabled={disabled || expired} className="max-w-full truncate text-left hover:underline" onClick={() => void openEdit(invitation.invitationId)}>{invitation.invitedEmail}</button>}
          description={<>
            {roleLabel(invitation.role)} ∙ {dotDate(invitation.createdAt)} 초대{" "}
            <span title={formatCompanyDate(invitation.expiresAt, "date-time")}>({expired ? "만료됨" : expiryLabel(invitation.expiresAt, today)})</span>
            {invitation.delivery.status === "FAILED" && <span className="ml-1 text-danger">발송 실패</span>}
          </>}
          actions={<>
            <button type="button" className={cancelInvitationButtonClass} disabled={disabled || expired} onClick={() => setCancelTarget(invitation)}>초대취소</button>
            <button type="button" className={teamRequestButtonClass} disabled={disabled} onClick={() => void openEdit(invitation.invitationId, "resend")}>재발송</button>
          </>}
        />;
      })}
      {requests?.result?.content.map(request => <TeamRequestRow key={`request:${request.requestId}`} kind="request" email={request.googleVerifiedEmail ?? "이메일 미제공"} description={<>{request.accountName ?? "이름 미제공"} · {dotDate(request.createdAt)} 합류 요청</>} actions={<button type="button" className={teamRequestButtonClass} onClick={() => requests.onReview(request.requestId)}>{request.capabilities.canReview ? "검토" : "보기"}</button>} />)}
    </div>}
    {dependencies.invitations.totalPages > 1 && <div className="mt-8 flex items-center justify-center gap-4"><span className="text-sm">초대 목록</span><Pagination ariaLabel="초대 목록 페이지" onPageChange={page => setPageNumber(page - 1)} page={dependencies.invitations.page + 1} totalPages={dependencies.invitations.totalPages} /></div>}
    {requests?.result && requests.result.totalPages > 1 && <div className="mt-8 flex items-center justify-center gap-4"><span className="text-sm">합류 신청 목록</span><Pagination ariaLabel="합류 신청 페이지" onPageChange={page => requests.onPage(page - 1)} page={requests.result.page + 1} totalPages={requests.result.totalPages} /></div>}
    {modal && <TeamInvitationModal expired={modal.invitation !== null && isExpired(modal.invitation, now)} capabilities={capabilities} definitions={dependencies.definitions} draft={draft} error={actionError} mode={modal.mode} onChange={setDraft} onClose={() => { if (!action) setModal(null); }} onSubmit={() => void submitModal()} pending={action === "save"} positions={dependencies.positions} registeredAccount={modal.invitation?.registeredAccount ?? false} />}
    {cancelTarget && <ReferenceDialog variant="notice" footerGap={48} panelClassName="[&>div:last-child]:gap-2!" icon="figma/letter-cancel" title="보낸 초대를 취소할까요?" onClose={() => { if (!action) setCancelTarget(null); }} footer={<><button type="button" disabled={action !== null || !!expiredCancel} className="bg-grayscale-50 text-grayscale-600 disabled:opacity-40" onClick={() => void cancel(cancelTarget)}>초대 취소하기</button><button type="button" disabled={action !== null} className="bg-primary-400 text-white" onClick={() => setCancelTarget(null)}>돌아가기</button></>}>{expiredCancel ? "이미 만료된 초대예요." : "취소하면 상대방이 초대를 수락할 수 없게 돼요."}{actionError && <p role="alert" className="mt-3 text-danger">{actionError}</p>}</ReferenceDialog>}
    {notice && <FigmaToast className="bg-[#212529]!">{notice}</FigmaToast>}
  </section>;
}

const dayMs = 86_400_000;

function isExpired(invitation: CompanyInvitationResponse, now: number) {
  return invitation.status === "EXPIRED" || Date.parse(invitation.expiresAt) <= now;
}

function expiryLabel(expiresAt: string, today: number) {
  const days = Math.floor((Date.parse(expiresAt) - today) / dayMs);
  if (!Number.isFinite(days)) return "만료일 미제공";
  return days === 0 ? "오늘 만료" : `${days}일 후 만료`;
}

// 한국 자정과 다음 만료 시각 중 먼저 오는 시점에 안내와 버튼을 함께 갱신한다.
function useInvitationClock(invitations: readonly CompanyInvitationResponse[] | undefined) {
  const [now, setNow] = useState(() => Date.now());
  const today = Date.parse(`${formatCompanyDate(new Date(now).toISOString())}T00:00:00+09:00`);
  useEffect(() => {
    const active = invitations?.filter(item => !isExpired(item, now) && Number.isFinite(Date.parse(item.expiresAt)));
    if (!active?.length) return;
    const next = Math.min(today + dayMs, ...active.map(item => Date.parse(item.expiresAt)));
    const timer = setTimeout(() => setNow(Date.now()), next - Date.now());
    return () => clearTimeout(timer);
  }, [invitations, now, today]);
  return { now, today };
}

function emptyInvitations(): CompanyInvitationPageResponse { return { content: [], page: 0, size: PAGE_SIZE, totalElements: 0, totalPages: 0, capabilities: { canInvite: false, canEditPosition: false, canManagePermissions: false, canInviteRepresentative: false } }; }
function dotDate(value: string): string { return formatCompanyDate(value).split("-").join("."); }

function roleLabel(role: "VIEWER" | "AGENT" | "ADMIN"): string {
  return { VIEWER: "뷰어", AGENT: "대리인", ADMIN: "관리자" }[role];
}

function invitationErrorMessage(error: unknown): string {
  if (!(error instanceof CompanyInvitationApiError)) return "초대 요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.";
  if (error.status === 403) return "이 초대 작업을 수행할 권한이 없습니다.";
  if (error.status === 409) return "초대가 다른 곳에서 변경되었습니다. 최신 내용을 다시 불러왔습니다.";
  return error.message;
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
