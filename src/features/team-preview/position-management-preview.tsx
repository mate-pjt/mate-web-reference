"use client";

import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { TextInput } from "@/components/ui/input";
import type { CompanyPositionResponse } from "@/data/company-team/api-types";
import {
  CompanyTeamApiError,
  createCompanyPosition,
  deleteCompanyPosition,
  getCompanyPositions,
  renameCompanyPosition,
} from "@/data/company-team/client";
import { useCompanyTeamSession } from "./company-team-access";

export function PositionManagementConnected() {
  const { accountId, accessToken, companyId } = useCompanyTeamSession();
  return (
    <PositionManagementPreview
      accountId={accountId}
      accessToken={accessToken}
      companyId={companyId}
      key={`${accountId}:${companyId}`}
    />
  );
}

export function PositionManagementPreview({
  accountId,
  accessToken,
  companyId,
}: {
  readonly accountId: number;
  readonly accessToken: string;
  readonly companyId: number;
}) {
  const scope = `${accountId}:${companyId}`;
  const [positions, setPositions] = useState<readonly CompanyPositionResponse[] | null>(null);
  const [loadedScope, setLoadedScope] = useState("");
  const [loadErrorScope, setLoadErrorScope] = useState("");
  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingName, setEditingName] = useState("");
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [operationError, setOperationError] = useState<string | null>(null);

  const loadPositions = useCallback(async () => {
    try {
      const loaded = await getCompanyPositions(accessToken, companyId);
      setPositions(loaded);
      setLoadedScope(scope);
      setLoadErrorScope("");
    } catch {
      setLoadErrorScope(scope);
    }
  }, [accessToken, companyId, scope]);

  useEffect(() => {
    let active = true;
    void getCompanyPositions(accessToken, companyId)
      .then((loaded) => {
        if (!active) return;
        setPositions(loaded);
        setLoadedScope(scope);
        setLoadErrorScope("");
      })
      .catch(() => {
        if (active) setLoadErrorScope(scope);
      });
    return () => {
      active = false;
    };
  }, [accessToken, companyId, scope]);

  async function addPosition() {
    const name = newName.trim();
    if (!name || pendingAction) return;
    setPendingAction("create");
    setOperationError(null);
    try {
      const created = await createCompanyPosition(accessToken, companyId, name);
      setPositions((current) => current ? [...current, created] : [created]);
      setNewName("");
    } catch (error) {
      setOperationError(positionErrorMessage(error));
    } finally {
      setPendingAction(null);
    }
  }

  async function saveRename(position: CompanyPositionResponse) {
    const name = editingName.trim();
    if (!name || pendingAction || isSystemPosition(position)) return;
    setPendingAction(`rename:${position.id}`);
    setOperationError(null);
    try {
      const renamed = await renameCompanyPosition(
        accessToken,
        companyId,
        position.id,
        name,
        position.version,
      );
      setPositions((current) => current?.map((item) => item.id === renamed.id ? renamed : item) ?? null);
      setEditingId(null);
    } catch (error) {
      setOperationError(positionErrorMessage(error));
      if (error instanceof CompanyTeamApiError && error.code === "CP005") {
        await loadPositions();
        setEditingId(null);
      }
    } finally {
      setPendingAction(null);
    }
  }

  async function removePosition(position: CompanyPositionResponse) {
    if (pendingAction || isSystemPosition(position)) return;
    if (!window.confirm(`${position.name} 직급을 삭제할까요?`)) return;
    setPendingAction(`delete:${position.id}`);
    setOperationError(null);
    try {
      await deleteCompanyPosition(
        accessToken,
        companyId,
        position.id,
        position.version,
      );
      setPositions((current) => current?.filter((item) => item.id !== position.id) ?? null);
    } catch (error) {
      setOperationError(positionErrorMessage(error));
      if (error instanceof CompanyTeamApiError && error.code === "CP005") {
        await loadPositions();
      }
    } finally {
      setPendingAction(null);
    }
  }

  const currentPositions = loadedScope === scope ? positions : null;
  const loadError = loadErrorScope === scope;

  if (loadError) {
    return (
      <StatePanel label="회사 직급을 불러오지 못했습니다.">
        <Button
          onClick={() => {
            setLoadedScope("");
            setLoadErrorScope("");
            void loadPositions();
          }}
          size="sm"
        >
          다시 불러오기
        </Button>
      </StatePanel>
    );
  }
  if (!currentPositions) return <StatePanel label="회사 직급을 불러오고 있어요." loading />;

  return (
    <div>
      <h1 className="type-heading-5 text-grayscale-900">회사 직급 관리</h1>
      <p className="mt-2 type-body-8 text-grayscale-600">직급 이름을 바꾸면 해당 회사에서 그 직급을 쓰는 모든 구성원에게 반영됩니다.</p>

      <div className="mt-8 flex gap-3 rounded-xl bg-grayscale-50 p-5">
        <TextInput
          className="flex-1"
          disabled={pendingAction === "create"}
          maxLength={30}
          onValueChange={setNewName}
          placeholder="새 직급 이름"
          value={newName}
        />
        <Button
          disabled={!newName.trim() || pendingAction !== null}
          onClick={() => void addPosition()}
          size="lg"
        >
          {pendingAction === "create" ? "추가 중" : "직급 추가"}
        </Button>
      </div>

      {operationError ? (
        <p aria-live="polite" className="mt-4 rounded-lg bg-[#fff4f4] px-4 py-3 type-body-8 text-[#c63f3f]">
          {operationError}
        </p>
      ) : null}

      <div className="mt-6 overflow-hidden rounded-xl border border-grayscale-200">
        {currentPositions.length === 0 ? (
          <p className="px-5 py-10 text-center type-body-8 text-grayscale-500">등록된 회사 직급이 없습니다.</p>
        ) : currentPositions.map((position) => {
          const system = isSystemPosition(position);
          const renaming = pendingAction === `rename:${position.id}`;
          const deleting = pendingAction === `delete:${position.id}`;
          return (
            <div className="flex min-h-20 items-center justify-between border-b border-grayscale-200 px-5 last:border-b-0" key={position.id}>
              <div>
                {editingId === position.id ? (
                  <TextInput
                    className="w-72"
                    disabled={renaming}
                    maxLength={30}
                    onValueChange={setEditingName}
                    value={editingName}
                  />
                ) : (
                  <div className="flex items-center gap-2">
                    <strong className="type-body-2 text-grayscale-800">{position.name}</strong>
                    {system ? <span className="rounded-full bg-primary-100 px-2 py-1 type-caption-2 text-primary-700">시스템 직급</span> : null}
                  </div>
                )}
              </div>
              <div className="flex gap-2">
                {editingId === position.id ? (
                  <>
                    <Button
                      disabled={!editingName.trim() || pendingAction !== null}
                      onClick={() => void saveRename(position)}
                      size="sm"
                    >
                      {renaming ? "저장 중" : "저장"}
                    </Button>
                    <Button
                      disabled={pendingAction !== null}
                      onClick={() => setEditingId(null)}
                      size="sm"
                      variant="secondary"
                    >
                      취소
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      disabled={system || pendingAction !== null}
                      onClick={() => {
                        setEditingId(position.id);
                        setEditingName(position.name);
                        setOperationError(null);
                      }}
                      size="sm"
                      variant="secondary"
                    >
                      이름 변경
                    </Button>
                    <Button
                      disabled={system || pendingAction !== null}
                      onClick={() => void removePosition(position)}
                      size="sm"
                      variant="danger"
                    >
                      {deleting ? "삭제 중" : "삭제"}
                    </Button>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-5 rounded-xl bg-grayscale-50 p-4 type-body-8 text-grayscale-600">
        대표자 직급은 이름을 바꾸거나 삭제할 수 없습니다. 사용 중인 일반 직급은 Backend가 삭제를 거절하므로 구성원의 직급을 먼저 변경해야 합니다.
      </div>
    </div>
  );
}

function isSystemPosition(position: CompanyPositionResponse): boolean {
  return position.system || position.type === "REPRESENTATIVE";
}

function positionErrorMessage(error: unknown): string {
  if (!(error instanceof CompanyTeamApiError)) return "회사 직급을 변경하지 못했습니다. 잠시 후 다시 시도해 주세요.";
  const messages: Readonly<Record<string, string>> = {
    CP001: "회사 직급을 찾을 수 없습니다. 목록을 다시 불러와 주세요.",
    CP002: "같은 이름의 회사 직급이 이미 있습니다.",
    CP003: "대표자 시스템 직급은 변경하거나 삭제할 수 없습니다.",
    CP004: "사용 중인 회사 직급입니다. 구성원의 직급을 먼저 변경해 주세요.",
    CP005: "다른 곳에서 직급이 먼저 변경되어 최신 목록을 다시 불러왔습니다.",
  };
  return error.code ? messages[error.code] ?? error.message : error.message;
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
