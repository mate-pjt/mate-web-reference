"use client";

import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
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

const PAGE_SIZE = 10;

type InvitationDependencies = {
  readonly definitions: CompanyPermissionDefinitionResponse;
  readonly invitations: CompanyInvitationPageResponse;
  readonly positions: readonly CompanyPositionResponse[];
};

type InvitationModalState =
  | { readonly mode: "create"; readonly invitation: null }
  | { readonly mode: "edit"; readonly invitation: CompanyInvitationResponse };

export function TeamInvitationManagerConnected() {
  const session = useCompanyTeamSession();
  return (
    <TeamInvitationManager
      accessToken={session.accessToken}
      accountId={session.accountId}
      companyId={session.companyId}
      key={`${session.accountId}:${session.companyId}`}
    />
  );
}

export function TeamInvitationManager({
  accessToken,
  accountId,
  companyId,
}: {
  readonly accessToken: string;
  readonly accountId: number;
  readonly companyId: number;
}) {
  const [pageNumber, setPageNumber] = useState(0);
  const scope = `${accountId}:${companyId}:${pageNumber}`;
  const [dependencies, setDependencies] = useState<InvitationDependencies | null>(null);
  const [loadedScope, setLoadedScope] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [modal, setModal] = useState<InvitationModalState | null>(null);
  const [draft, setDraft] = useState<CompanyInvitationDraft>(emptyCompanyInvitationDraft);
  const [action, setAction] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadedScope("");
    setLoadError(null);
    try {
      const [invitations, definitions, positions] = await Promise.all([
        getCompanyInvitations(accessToken, companyId, pageNumber, PAGE_SIZE),
        getCompanyPermissionDefinitions(accessToken),
        getCompanyPositions(accessToken, companyId),
      ]);
      setDependencies({ invitations, definitions, positions });
      setLoadedScope(scope);
    } catch (cause) {
      setLoadError(invitationErrorMessage(cause));
      setLoadedScope(scope);
    }
  }, [accessToken, companyId, pageNumber, scope]);

  useEffect(() => {
    let active = true;
    void Promise.all([
      getCompanyInvitations(accessToken, companyId, pageNumber, PAGE_SIZE),
      getCompanyPermissionDefinitions(accessToken),
      getCompanyPositions(accessToken, companyId),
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
  }, [accessToken, companyId, pageNumber, scope]);

  function openCreate() {
    if (!dependencies?.invitations.capabilities.canInvite) return;
    const initial = emptyCompanyInvitationDraft();
    const firstCustomPosition = dependencies.positions.find(isCustomPosition);
    setDraft({
      ...initial,
      position: firstCustomPosition
        ? { kind: "EXISTING", positionId: firstCustomPosition.id }
        : { kind: "NEW", name: "" },
    });
    setModal({ mode: "create", invitation: null });
    setActionError(null);
    setNotice(null);
  }

  async function openEdit(invitationId: number) {
    if (!dependencies?.invitations.capabilities.canInvite || action) return;
    setAction(`detail:${invitationId}`);
    setActionError(null);
    try {
      const invitation = await getCompanyInvitation(accessToken, companyId, invitationId);
      setDraft(invitationDraftFromResponse(invitation, dependencies.definitions));
      setModal({ mode: "edit", invitation });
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
        setNotice("초대를 만들고 이메일 전달을 요청했습니다.");
      } else {
        await updateCompanyInvitation(accessToken, companyId, submission.invitationId, submission.command);
        setNotice("초대 내용을 변경했습니다. 기존 만료 시각은 유지됩니다.");
      }
      setModal(null);
      await load();
    } catch (cause) {
      setActionError(invitationErrorMessage(cause));
      if (modal.mode === "edit" && cause instanceof CompanyInvitationApiError && cause.status === 409) {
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
      setModal({ mode: "edit", invitation });
    } catch {
      setModal(null);
      await load();
    }
  }

  async function resend(invitation: CompanyInvitationResponse) {
    if (action || !dependencies?.invitations.capabilities.canInvite) return;
    setAction(`resend:${invitation.invitationId}`);
    setActionError(null);
    setNotice(null);
    try {
      await resendCompanyInvitation(accessToken, companyId, invitation.invitationId, invitation.version);
      setNotice("새 초대 링크로 이메일 전달을 다시 요청했습니다.");
      await load();
    } catch (cause) {
      setActionError(invitationErrorMessage(cause));
      if (cause instanceof CompanyInvitationApiError && cause.status === 409) await load();
    } finally {
      setAction(null);
    }
  }

  async function cancel(invitation: CompanyInvitationResponse) {
    if (action || invitation.status === "EXPIRED" || !dependencies?.invitations.capabilities.canInvite || !window.confirm(`${invitation.invitedEmail} 초대를 취소할까요?`)) return;
    setAction(`cancel:${invitation.invitationId}`);
    setActionError(null);
    setNotice(null);
    try {
      await cancelCompanyInvitation(accessToken, companyId, invitation.invitationId, invitation.version);
      setNotice("초대를 취소했습니다.");
      await load();
    } catch (cause) {
      setActionError(invitationErrorMessage(cause));
      if (cause instanceof CompanyInvitationApiError && cause.status === 409) await load();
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
  return (
    <section className="mt-12 border-t border-grayscale-200 pt-10">
      <div className="flex items-start justify-between gap-5">
        <div>
          <h2 className="type-heading-7 text-grayscale-900">대기 중인 초대</h2>
          <p className="mt-2 type-body-8 text-grayscale-600">초대는 7일 동안 유효하며 재발송하면 새 링크와 만료 시각이 만들어집니다.</p>
        </div>
        <Button disabled={!capabilities.canInvite || action !== null} onClick={openCreate} size="lg">팀원 초대하기</Button>
      </div>

      {!capabilities.canInvite ? (
        <p className="mt-4 rounded-lg bg-grayscale-50 px-4 py-3 type-body-8 text-grayscale-600">팀원을 초대할 권한이 없습니다.</p>
      ) : null}
      {notice ? <p aria-live="polite" className="mt-4 rounded-lg bg-success-surface px-4 py-3 type-body-8 text-success">{notice}</p> : null}
      {actionError && !modal ? <p aria-live="polite" className="mt-4 rounded-lg bg-[#fff4f4] px-4 py-3 type-body-8 text-[#c63f3f]">{actionError}</p> : null}

      {dependencies.invitations.content.length === 0 ? (
        <div className="mt-6 rounded-xl bg-grayscale-50 px-6 py-10 text-center type-body-8 text-grayscale-500">대기 중이거나 만료된 초대가 없습니다.</div>
      ) : (
        <div className="mt-6 overflow-hidden rounded-xl border border-grayscale-200">
          <table className="w-full table-fixed border-separate border-spacing-0 text-left">
            <thead className="bg-grayscale-50 type-body-7 text-grayscale-500">
              <tr>{['이름', '이메일', '직급', '역할', '상태', '만료', '작업'].map((label) => <th className="border-b border-grayscale-200 px-3 py-4 font-medium" key={label}>{label}</th>)}</tr>
            </thead>
            <tbody className="type-body-8 text-grayscale-700">
              {dependencies.invitations.content.map((invitation) => (
                <tr key={invitation.invitationId}>
                  <td className="border-b border-grayscale-100 px-3 py-5 type-body-6">{invitation.inviteeDisplayName}</td>
                  <td className="break-all border-b border-grayscale-100 px-3 py-5">{invitation.invitedEmail}</td>
                  <td className="border-b border-grayscale-100 px-3 py-5">{invitation.representative ? "대표자" : invitation.position?.name ?? "미지정"}</td>
                  <td className="border-b border-grayscale-100 px-3 py-5">{roleLabel(invitation.role)}</td>
                  <td className="border-b border-grayscale-100 px-3 py-5"><StatusBadge invitation={invitation} /></td>
                  <td className="border-b border-grayscale-100 px-3 py-5">{formatDateTime(invitation.expiresAt)}</td>
                  <td className="border-b border-grayscale-100 px-3 py-5">
                    <div className="flex flex-wrap gap-2">
                      <button className="text-primary-700 disabled:text-grayscale-400" disabled={action !== null || !capabilities.canInvite || invitation.status === "EXPIRED"} onClick={() => void openEdit(invitation.invitationId)} type="button">편집</button>
                      <button className="text-primary-700 disabled:text-grayscale-400" disabled={action !== null || !capabilities.canInvite} onClick={() => void resend(invitation)} type="button">재발송</button>
                      <button className="text-[#c63f3f] disabled:text-grayscale-400" disabled={action !== null || !capabilities.canInvite || invitation.status === "EXPIRED"} onClick={() => void cancel(invitation)} type="button">취소</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {dependencies.invitations.totalPages > 1 ? (
        <div className="mt-8 flex justify-center"><Pagination onPageChange={(page) => setPageNumber(page - 1)} page={dependencies.invitations.page + 1} totalPages={dependencies.invitations.totalPages} /></div>
      ) : null}

      {modal ? (
        <TeamInvitationModal
          capabilities={capabilities}
          definitions={dependencies.definitions}
          draft={draft}
          error={actionError}
          mode={modal.mode}
          onChange={setDraft}
          onClose={() => { if (!action) setModal(null); }}
          onSubmit={() => void submitModal()}
          pending={action === "save"}
          positions={dependencies.positions}
          registeredAccount={modal.invitation?.registeredAccount ?? false}
        />
      ) : null}
    </section>
  );
}

function isCustomPosition(position: CompanyPositionResponse): boolean {
  return position.type === "CUSTOM" && !position.system;
}

function StatusBadge({ invitation }: { readonly invitation: CompanyInvitationResponse }) {
  const label = invitation.status === "EXPIRED" ? "만료" : invitation.delivery.status === "FAILED" ? "발송 실패" : "초대 대기";
  const tone = invitation.status === "EXPIRED" || invitation.delivery.status === "FAILED"
    ? "bg-[#fff4f4] text-[#c63f3f]"
    : "bg-primary-100 text-primary-700";
  return <span className={`rounded-full px-2 py-1 type-caption-2 ${tone}`}>{label}</span>;
}

function roleLabel(role: "VIEWER" | "AGENT" | "ADMIN"): string {
  return { VIEWER: "뷰어", AGENT: "대리인", ADMIN: "관리자" }[role];
}

function invitationErrorMessage(error: unknown): string {
  if (!(error instanceof CompanyInvitationApiError)) return "초대 요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.";
  if (error.status === 403) return "이 초대 작업을 수행할 권한이 없습니다.";
  if (error.status === 409) return "초대가 다른 곳에서 변경되었습니다. 최신 내용을 다시 불러왔습니다.";
  return error.message;
}

function formatDateTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("ko-KR", { dateStyle: "short", timeStyle: "short" }).format(date);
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
