"use client";

import { useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { CheckboxSquare } from "@/components/ui/checkbox";
import { Select } from "@/components/ui/select";
import type {
  CompanyPermissionDefinitionResponse,
  CompanyPositionResponse,
} from "@/data/company-team/api-types";
import {
  getCompanyPermissionDefinitions,
  getCompanyPositions,
} from "@/data/company-team/client";
import {
  permissionCodesForPreset,
  previewMembers,
  resolvePreviewRole,
  type PreviewRole,
} from "./preview-contract";
import { useCompanyTeamSession } from "./company-team-access";

const roleLabels: Readonly<Record<PreviewRole, string>> = {
  VIEWER: "뷰어",
  AGENT: "대리인",
  ADMIN: "관리자",
};

type LoadedEditorData = {
  readonly definitions: CompanyPermissionDefinitionResponse;
  readonly positions: readonly CompanyPositionResponse[];
};

type EditorLoadResult = {
  readonly data: LoadedEditorData | null;
  readonly failed: boolean;
  readonly scope: string;
};

export function MemberPermissionPreviewConnected({
  memberId,
}: {
  readonly memberId: string;
}) {
  const { accountId, accessToken, companyId } = useCompanyTeamSession();
  return (
    <MemberPermissionPreview
      accountId={accountId}
      accessToken={accessToken}
      companyId={companyId}
      key={`${accountId}:${companyId}:${memberId}`}
      memberId={memberId}
    />
  );
}

export function MemberPermissionPreview({
  accountId,
  accessToken,
  companyId,
  memberId,
}: {
  readonly accountId: number;
  readonly accessToken: string;
  readonly companyId: number;
  readonly memberId: string;
}) {
  const member = previewMembers.find((candidate) => candidate.id === memberId)!;
  const scope = `${accountId}:${companyId}:${memberId}`;
  const [loadResult, setLoadResult] = useState<EditorLoadResult>({
    data: null,
    failed: false,
    scope: "",
  });
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [permissions, setPermissions] = useState<ReadonlySet<string>>(new Set());
  const [positionId, setPositionId] = useState("");

  useEffect(() => {
    let active = true;
    void Promise.all([
      getCompanyPermissionDefinitions(accessToken),
      getCompanyPositions(accessToken, companyId),
    ])
      .then(([definitions, positions]) => {
        if (!active) return;
        const initialRole = member.representative ? "ADMIN" : member.role;
        const matchingPosition = member.representative
          ? positions.find(isSystemPosition)
          : positions.find((position) => !isSystemPosition(position) && position.name === member.position)
            ?? positions.find((position) => !isSystemPosition(position));
        setPermissions(new Set(permissionCodesForPreset(definitions.presets, initialRole)));
        setPositionId(matchingPosition ? String(matchingPosition.id) : "");
        setLoadResult({
          data: { definitions, positions },
          failed: false,
          scope,
        });
      })
      .catch(() => {
        if (active) setLoadResult({ data: null, failed: true, scope });
      });
    return () => {
      active = false;
    };
  }, [accessToken, companyId, loadAttempt, member, scope]);

  const data = loadResult.scope === scope ? loadResult.data : null;
  const loadError = loadResult.scope === scope && loadResult.failed;

  const role = useMemo(
    () => data ? resolvePreviewRole(permissions, data.definitions.presets) : member.role,
    [data, member.role, permissions],
  );

  if (loadError) {
    return (
      <StatePanel label="권한 정의와 회사 직급을 불러오지 못했습니다.">
        <Button
          onClick={() => {
            setLoadResult({ data: null, failed: false, scope: "" });
            setLoadAttempt((current) => current + 1);
          }}
          size="sm"
        >
          다시 불러오기
        </Button>
      </StatePanel>
    );
  }
  if (!data) return <StatePanel label="권한 정의와 회사 직급을 불러오고 있어요." loading />;

  const viewerMinimums = new Set(permissionCodesForPreset(data.definitions.presets, "VIEWER"));
  const selectablePositions = member.representative
    ? data.positions.filter(isSystemPosition)
    : data.positions.filter((position) => !isSystemPosition(position));

  function applyPreset(nextRole: PreviewRole) {
    if (member.representative) return;
    setPermissions(new Set(permissionCodesForPreset(data!.definitions.presets, nextRole)));
  }

  function togglePermission(code: string, checked: boolean) {
    if (member.representative || viewerMinimums.has(code)) return;
    setPermissions((current) => {
      const next = new Set(current);
      if (checked) next.add(code);
      else next.delete(code);
      return next;
    });
  }

  return (
    <div>
      <div className="flex items-start justify-between">
        <div>
          <p className="type-body-8 text-grayscale-500">{member.email}</p>
          <h1 className="mt-2 type-heading-5 text-grayscale-900">{member.name} 팀원 정보 편집</h1>
        </div>
        <span className="rounded-full bg-primary-100 px-4 py-2 type-body-6 text-primary-700">현재 {roleLabels[role]}</span>
      </div>

      {member.representative ? (
        <div className="mt-6 rounded-xl bg-primary-100 p-4 type-body-8 text-primary-800">
          대표자는 직급이 자동으로 대표자가 되며 모든 관리자 권한이 고정됩니다.
        </div>
      ) : null}

      <section className="mt-8 rounded-xl border border-grayscale-200 p-6">
        <h2 className="type-heading-9 text-grayscale-800">직급과 기본 역할</h2>
        <div className="mt-5 grid grid-cols-2 gap-6">
          <label>
            <span className="mb-2 block type-body-7 text-grayscale-600">직급</span>
            <Select
              ariaLabel="직급"
              boxClassName="w-full"
              className="w-full"
              disabled={member.representative || selectablePositions.length === 0}
              onValueChange={setPositionId}
              options={selectablePositions.map((position) => ({ label: position.name, value: String(position.id) }))}
              placeholder="등록된 직급 없음"
              value={positionId}
            />
          </label>
          <div>
            <span className="mb-2 block type-body-7 text-grayscale-600">기본 역할</span>
            <div className="grid grid-cols-3 gap-2">
              {data.definitions.presets.map((preset) => (
                <button
                  className={`h-12 rounded-lg border type-body-6 ${role === preset.role ? "border-primary bg-primary-100 text-primary-700" : "border-grayscale-200 text-grayscale-600"}`}
                  disabled={member.representative}
                  key={preset.role}
                  onClick={() => applyPreset(preset.role)}
                  type="button"
                >
                  {roleLabels[preset.role]}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <div className="mt-6 space-y-5">
        {data.definitions.categories.map((category) => (
          <section className="rounded-xl border border-grayscale-200 p-6" key={category.code}>
            <h2 className="type-heading-9 text-grayscale-800">{category.name}</h2>
            <div className="mt-4 grid grid-cols-2 gap-3">
              {category.permissions.map((permission) => {
                const minimum = viewerMinimums.has(permission.code);
                return (
                  <div className="flex items-start gap-3 rounded-lg bg-grayscale-50 px-4 py-3" key={permission.code}>
                    <CheckboxSquare
                      ariaLabel={permission.name}
                      checked={permissions.has(permission.code)}
                      disabled={member.representative || minimum}
                      onCheckedChange={(checked) => togglePermission(permission.code, checked)}
                    />
                    <div>
                      <p className="type-body-7 text-grayscale-700">{permission.name}</p>
                      <p className="mt-1 type-caption-3 text-grayscale-500">
                        {minimum ? "모든 구성원의 최소 권한 · " : ""}{permission.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
      <p className="mt-6 rounded-xl bg-grayscale-50 p-4 type-body-8 text-grayscale-600">
        현재 Backend에는 팀원 직급·권한 변경 API가 없어 선택 결과를 저장하지 않습니다.
      </p>
      <Button className="mt-3 w-full" disabled size="lg">팀원 변경 API 준비 후 저장 가능</Button>
    </div>
  );
}

function isSystemPosition(position: CompanyPositionResponse): boolean {
  return position.system || position.type === "REPRESENTATIVE";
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
