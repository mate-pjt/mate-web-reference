"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import type {
  CompanyPermissionDefinitionResponse,
  CompanyPositionResponse,
  CompanyTeamMemberResponse,
} from "@/data/company-team/api-types";
import {
  changeCompanyMembershipPermissions,
  changeCompanyMembershipPosition,
  CompanyTeamApiError,
  getCompanyMember,
  getCompanyPermissionDefinitions,
  getCompanyPositions,
} from "@/data/company-team/client";
import {
  permissionCodesForPreset,
  resolvePermissionPreset,
} from "@/data/company-team/permission-selection";

import { CompanyPermissionSelector } from "./company-permission-selector";
import { useCompanyTeamSession } from "./company-team-access";

type LoadedEditorData = {
  readonly definitions: CompanyPermissionDefinitionResponse;
  readonly member: CompanyTeamMemberResponse;
  readonly positions: readonly CompanyPositionResponse[];
};

export function MemberPermissionPreviewConnected({ memberId }: { readonly memberId: number }) {
  const { accessToken, companyId } = useCompanyTeamSession();
  return <MemberPermissionEditor accessToken={accessToken} companyId={companyId} memberId={memberId} key={`${companyId}:${memberId}`} />;
}

function MemberPermissionEditor({ accessToken, companyId, memberId }: { readonly accessToken: string; readonly companyId: number; readonly memberId: number }) {
  const [data, setData] = useState<LoadedEditorData | null>(null);
  const [permissions, setPermissions] = useState<ReadonlySet<string>>(new Set());
  const [positionId, setPositionId] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [action, setAction] = useState<"position" | "permissions" | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [member, definitions, positions] = await Promise.all([
        getCompanyMember(accessToken, companyId, memberId),
        getCompanyPermissionDefinitions(accessToken),
        getCompanyPositions(accessToken, companyId),
      ]);
      setData({ member, definitions, positions });
      setPermissions(new Set(member.permissions));
      setPositionId(String(member.positionId));
      setLoadError(null);
    } catch (cause) {
      setLoadError(memberErrorMessage(cause));
    } finally {
      setLoading(false);
    }
  }, [accessToken, companyId, memberId]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  function retryLoad() {
    setLoading(true);
    setLoadError(null);
    void load();
  }

  const role = useMemo(
    () => data ? resolvePermissionPreset(permissions, data.definitions.presets) : "VIEWER",
    [data, permissions],
  );

  async function savePosition() {
    if (!data || action || !data.member.capabilities.canChangePosition) return;
    const nextPositionId = Number(positionId);
    if (!Number.isSafeInteger(nextPositionId) || nextPositionId <= 0 || nextPositionId === data.member.positionId) return;
    setAction("position");
    setActionError(null);
    setNotice(null);
    try {
      const updated = await changeCompanyMembershipPosition(accessToken, memberId, data.member.version, nextPositionId);
      setData((current) => current ? {
        ...current,
        member: {
          ...current.member,
          positionId: updated.positionId,
          positionName: updated.positionName,
          positionType: updated.positionType,
          role: updated.role,
          permissions: updated.permissions,
          version: updated.version,
        },
      } : current);
      setPermissions(new Set(updated.permissions));
      setPositionId(String(updated.positionId));
      setNotice("팀원 직급을 변경했습니다.");
    } catch (cause) {
      setActionError(memberMutationErrorMessage(cause));
      if (cause instanceof CompanyTeamApiError && cause.code === "CM010") await load();
    } finally {
      setAction(null);
    }
  }

  async function savePermissions() {
    if (!data || action || !data.member.capabilities.canChangePermissions) return;
    const codes = [...permissions].sort();
    if (sameCodes(codes, data.member.permissions)) return;
    setAction("permissions");
    setActionError(null);
    setNotice(null);
    try {
      const updated = await changeCompanyMembershipPermissions(accessToken, memberId, data.member.version, codes);
      setData((current) => current ? {
        ...current,
        member: {
          ...current.member,
          role: updated.role,
          permissions: updated.permissions,
          version: updated.version,
        },
      } : current);
      setPermissions(new Set(updated.permissions));
      setNotice("팀원 권한을 변경했습니다.");
    } catch (cause) {
      setActionError(memberMutationErrorMessage(cause));
      if (cause instanceof CompanyTeamApiError && cause.code === "CM010") await load();
    } finally {
      setAction(null);
    }
  }

  if (loading) return <StatePanel label="팀원 정보와 편집 권한을 불러오고 있어요." loading />;
  if (loadError || !data) {
    return <StatePanel label={loadError ?? "팀원 정보를 불러오지 못했습니다."}><Button onClick={retryLoad} size="sm">다시 불러오기</Button></StatePanel>;
  }

  const { definitions, member, positions } = data;
  const representative = member.positionType === "REPRESENTATIVE";
  const selectablePositions = representative
    ? positions.filter((position) => position.id === member.positionId)
    : positions.filter((position) => position.type === "CUSTOM" && !position.system);
  const roleMinimums = new Set(permissionCodesForPreset(definitions.presets, role));
  const extraPermissionCodes = new Set([...permissions].filter((code) => !roleMinimums.has(code)));
  const positionDirty = Number(positionId) !== member.positionId;
  const permissionsDirty = !sameCodes([...permissions], member.permissions);

  return (
    <div>
      <div className="flex items-start justify-between gap-5">
        <div>
          <p className="break-all type-body-8 text-grayscale-500">{member.contactEmail}</p>
          <h1 className="mt-2 type-heading-5 text-grayscale-900">{member.displayName ?? "이름 미제공"} 팀원 정보</h1>
          <p className="mt-2 type-body-8 text-grayscale-500">마지막 Google 로그인 {member.lastLoginAt ? formatDateTime(member.lastLoginAt) : "기록 없음"}</p>
        </div>
        <span className="rounded-full bg-primary-100 px-4 py-2 type-body-6 text-primary-700">현재 {roleLabel(role)}</span>
      </div>

      {representative ? (
        <div className="mt-6 rounded-xl bg-primary-100 p-4 type-body-8 text-primary-800">대표자는 직급과 모든 관리자 권한이 고정됩니다.</div>
      ) : null}
      {!representative && !member.capabilities.canChangePosition && !member.capabilities.canChangePermissions ? (
        <div className="mt-6 rounded-xl bg-grayscale-50 p-4 type-body-8 text-grayscale-600">현재 계정은 이 팀원의 직급이나 권한을 직접 변경할 수 없습니다.</div>
      ) : null}

      {notice ? <p aria-live="polite" className="mt-5 rounded-lg bg-success-surface px-4 py-3 type-body-8 text-success">{notice}</p> : null}
      {actionError ? <p aria-live="polite" className="mt-5 rounded-lg bg-[#fff4f4] px-4 py-3 type-body-8 text-[#c63f3f]">{actionError}</p> : null}

      <section className="mt-8 rounded-xl border border-grayscale-200 p-6">
        <h2 className="type-heading-9 text-grayscale-800">직급</h2>
        <div className="mt-5 flex max-w-xl items-end gap-3">
          <label className="block flex-1">
            <span className="mb-2 block type-body-7 text-grayscale-600">회사 직급</span>
            <Select
              ariaLabel="직급"
              boxClassName="w-full"
              className="w-full"
              disabled={representative || !member.capabilities.canChangePosition || action !== null}
              onValueChange={setPositionId}
              options={selectablePositions.map((position) => ({ label: position.name, value: String(position.id) }))}
              placeholder="등록된 일반 직급 없음"
              value={positionId}
            />
          </label>
          <Button disabled={!positionDirty || !member.capabilities.canChangePosition || action !== null} onClick={() => void savePosition()} size="lg">
            {action === "position" ? "저장 중" : "직급 저장"}
          </Button>
        </div>
      </section>

      <div className="mt-6">
        <CompanyPermissionSelector
          canManagePermissions={member.capabilities.canChangePermissions}
          definitions={definitions}
          disabled={representative || !member.capabilities.canChangePermissions || action !== null}
          extraPermissionCodes={extraPermissionCodes}
          onSelectionChange={(nextRole, nextExtraPermissionCodes) => {
            setPermissions(new Set([
              ...permissionCodesForPreset(definitions.presets, nextRole),
              ...nextExtraPermissionCodes,
            ]));
          }}
          preset={role}
          readOnlyMessage="이 팀원의 권한을 변경할 권한이 없습니다."
        />
        <Button className="mt-4 w-full" disabled={!permissionsDirty || !member.capabilities.canChangePermissions || action !== null} onClick={() => void savePermissions()} size="lg">
          {action === "permissions" ? "저장 중" : "권한 저장"}
        </Button>
      </div>
    </div>
  );
}

function sameCodes(left: readonly string[], right: readonly string[]): boolean {
  return [...left].sort().join("\u0000") === [...right].sort().join("\u0000");
}

function memberErrorMessage(error: unknown): string {
  if (!(error instanceof CompanyTeamApiError)) return "팀원 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.";
  if (error.status === 404) return "활성 팀원을 찾을 수 없습니다.";
  if (error.status === 403) return "이 팀원 정보를 볼 권한이 없습니다.";
  return error.message;
}

function memberMutationErrorMessage(error: unknown): string {
  if (!(error instanceof CompanyTeamApiError)) return "팀원 정보를 변경하지 못했습니다. 잠시 후 다시 시도해 주세요.";
  const messages: Readonly<Record<string, string>> = {
    CM005: "이 팀원의 정보를 변경할 권한이 없습니다.",
    CM006: "회사에는 관리자가 한 명 이상 남아 있어야 합니다.",
    CM008: "이 변경은 대상 팀원의 별도 승인이 필요해 지금 바로 적용할 수 없습니다.",
    CM009: "대표자는 모든 관리자 권한을 유지해야 합니다.",
    CM010: "다른 변경이 먼저 반영되어 최신 팀원 정보를 다시 불러왔습니다.",
    CM011: "자신의 권한은 이 화면에서 변경할 수 없습니다.",
  };
  return error.code ? messages[error.code] ?? error.message : error.message;
}

function roleLabel(role: "VIEWER" | "AGENT" | "ADMIN"): string {
  return { VIEWER: "뷰어", AGENT: "대리인", ADMIN: "관리자" }[role];
}

function formatDateTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function StatePanel({ children, label, loading = false }: { readonly children?: React.ReactNode; readonly label: string; readonly loading?: boolean }) {
  return (
    <div className="rounded-xl bg-grayscale-50 px-6 py-12 text-center">
      {loading ? <span aria-hidden className="mx-auto mb-4 block size-8 animate-spin rounded-full border-4 border-primary-200 border-t-primary-400" /> : null}
      <p className="type-body-8 text-grayscale-600">{label}</p>
      {children ? <div className="mt-5">{children}</div> : null}
    </div>
  );
}
