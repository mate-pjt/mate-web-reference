"use client";

import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import Image from "@/components/ui/figma-image";
import { FigmaToast } from "@/components/ui/figma-page";
import { TextInput } from "@/components/ui/input";
import { ReferenceDialog } from "@/components/ui/reference-dialog";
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
  const [deleteTarget, setDeleteTarget] = useState<CompanyPositionResponse | null>(null);
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [operationError, setOperationError] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  useEffect(() => { if (!notice) return; const timeout = setTimeout(() => setNotice(""), 5000); return () => clearTimeout(timeout); }, [notice]);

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
      setNotice("새로운 직급이 추가됐어요!");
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
      setNotice("직급 이름을 변경했어요!");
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
      setDeleteTarget(null);
      setNotice("직급을 삭제했어요!");
    } catch (error) {
      setOperationError(positionErrorMessage(error));
      if (error instanceof CompanyTeamApiError && error.code === "CP005") {
        setDeleteTarget(null);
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

  return <div className="mt-12 px-6">
    <form className="flex gap-2" onSubmit={event => { event.preventDefault(); void addPosition(); }}>
      <TextInput aria-label="직급 이름" className="flex-1" disabled={pendingAction !== null} maxLength={30} onValueChange={setNewName} placeholder="추가할 직급 이름을 입력해주세요." value={newName} />
      <button type="submit" disabled={!newName.trim() || pendingAction !== null} className="h-12 shrink-0 rounded-xl bg-primary-400 px-[18px] text-base font-semibold text-white disabled:opacity-40">{pendingAction === "create" ? "추가 중" : "직급 추가"}</button>
    </form>
    <div className="mt-4 flex min-h-[62px] items-center gap-1 rounded-xl bg-primary-50 p-5 text-base font-semibold text-primary-400"><Image src="/icon/24dp/exclamation.svg" width={20} height={20} alt="" />대표자 직급은 수정할 수 없으며, 일반 직급은 사용 중인 구성원의 직급을 먼저 바꾼 뒤 삭제할 수 있어요.</div>
    {operationError && !deleteTarget && <p role="alert" className="mt-4 rounded-lg bg-danger-surface p-3 text-sm text-danger">{operationError}</p>}
    <div className="mt-10 space-y-2">{!currentPositions.length ? <p className="py-10 text-center text-sm text-grayscale-500">등록된 회사 직급이 없습니다.</p> : currentPositions.map(position => {
      const system = isSystemPosition(position);
      return <div className="flex min-h-[78px] items-center gap-5 text-base font-medium leading-[22px] text-grayscale-800" key={position.id}>
        {editingId === position.id ? <TextInput className="w-72" disabled={pendingAction !== null} maxLength={30} onValueChange={setEditingName} value={editingName} /> : <strong className="w-[88px] shrink-0">{position.name}</strong>}
        <span className="rounded-md bg-primary-50 px-3 py-1 font-semibold text-primary-400">{system ? "기본 설정" : "사용자 지정"}</span>
        <div className="ml-auto flex gap-2">{editingId === position.id ? <><button type="button" className="rounded-md bg-primary-400 px-3 py-2 font-semibold text-white disabled:opacity-40" disabled={!editingName.trim() || pendingAction !== null} onClick={() => void saveRename(position)}>{pendingAction ? "저장 중" : "저장"}</button><button type="button" disabled={pendingAction !== null} className="rounded-md bg-grayscale-50 px-3 py-2" onClick={() => setEditingId(null)}>취소</button></> : <><button type="button" disabled={system || pendingAction !== null} className="rounded-md bg-primary-50 px-3 py-2 font-semibold text-primary-400 disabled:opacity-30" onClick={() => { setEditingId(position.id); setEditingName(position.name); setOperationError(null); }}>이름변경</button><button type="button" disabled={system || pendingAction !== null} className="rounded-md bg-[#fff3f4] px-2 py-2 font-semibold text-[#ee2f3f] disabled:opacity-30" onClick={() => { setDeleteTarget(position); setOperationError(null); }}>{pendingAction === `delete:${position.id}` ? "삭제 중" : "삭제"}</button></>}</div>
      </div>;
    })}</div>
    {deleteTarget && <ReferenceDialog
      variant="notice"
      title={`${deleteTarget.name} 직급을 삭제할까요?`}
      onClose={() => { if (!pendingAction) { setDeleteTarget(null); setOperationError(null); } }}
      footer={<>
        <button type="button" disabled={pendingAction !== null} className="bg-grayscale-50 text-grayscale-600" onClick={() => { setDeleteTarget(null); setOperationError(null); }}>취소</button>
        <button type="button" disabled={pendingAction !== null} className="bg-primary-400 text-white" onClick={() => void removePosition(deleteTarget)}>{pendingAction ? "삭제 중" : "삭제"}</button>
      </>}
    >
      사용 중인 직급은 구성원의 직급을 먼저 변경해야 삭제할 수 있어요.
      {operationError && <p role="alert" className="mt-3 text-danger">{operationError}</p>}
    </ReferenceDialog>}
    {notice && <FigmaToast>{notice}</FigmaToast>}
  </div>;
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
