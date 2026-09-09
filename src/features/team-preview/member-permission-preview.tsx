"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import type { CompanyPermissionDefinitionResponse, CompanyPositionResponse, CompanyTeamMemberResponse, MembershipChangeCommand, MembershipChangeKind, MembershipChangeRequest } from "@/data/company-team/api-types";
import { cancelMembershipChangeRequest, changeCompanyMembershipPermissions, changeCompanyMembershipPosition, CompanyTeamApiError, createMembershipChangeRequest, demoteMyCompanyMembership, getCompanyMember, getCompanyPermissionDefinitions, getCompanyPositions, getMembershipChangeRequests, removeCompanyMembership } from "@/data/company-team/client";
import { CompanyPermissionSelector } from "./company-permission-selector";
import { permissionCodesForPreset, resolvePermissionPreset } from "@/data/company-team/permission-selection";
import { useCompanyTeamSession } from "./company-team-access";
import { changeErrorMessage, ChangeRequestSummary } from "./membership-change-requests";

type EditorData = { member: CompanyTeamMemberResponse; definitions: CompanyPermissionDefinitionResponse; positions: readonly CompanyPositionResponse[] };
type Intent = { command: MembershipChangeCommand; direct: boolean; self: boolean; selfDemotion: boolean; beforePositionId: number; beforePermissions: readonly string[]; wasRepresentative: boolean };

export function MemberPermissionPreviewConnected({ memberId }: { readonly memberId: number }) {
  const session = useCompanyTeamSession();
  return <MemberPermissionEditor {...session} memberId={memberId} key={`${session.accountId}:${session.companyId}:${memberId}`} />;
}

function MemberPermissionEditor({ accessToken, accountId, companyId, memberId, refreshContext }: { readonly accessToken: string; readonly accountId: number; readonly companyId: number; readonly memberId: number; readonly refreshContext: () => Promise<void> }) {
  const [data, setData] = useState<EditorData | null>(null);
  const [permissions, setPermissions] = useState<ReadonlySet<string>>(new Set());
  const [positionId, setPositionId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState<MembershipChangeRequest | null>(null);
  const [receipt, setReceipt] = useState<{ id: number; status: MembershipChangeRequest["status"] } | null>(null);
  const [pendingError, setPendingError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [cancelUncertain, setCancelUncertain] = useState(false);
  const [removeConfirmed, setRemoveConfirmed] = useState(false);
  const [ended, setEnded] = useState(false);
  const lock = useRef(false);
  const generation = useRef(0);
  const pendingGeneration = useRef(0);
  const intent = useRef<Intent | null>(null);
  const cancelIntent = useRef<{ changeRequestId: number; requestKey: string; expectedRequestVersion: number } | null>(null);

  const loadPending = useCallback(async () => {
    const current = ++pendingGeneration.current;
    try {
      const page = await getMembershipChangeRequests(accessToken, { companyId, membershipId: memberId, status: "PENDING" });
      if (current !== pendingGeneration.current) return;
      setPending(page.content[0] ?? null);
      setPendingError(null);
    } catch (cause) { if (current === pendingGeneration.current) { setPending(null); setPendingError(changeErrorMessage(cause)); } }
  }, [accessToken, companyId, memberId]);
  const load = useCallback(async () => {
    const current = ++generation.current;
    try {
      const [member, definitions, positions] = await Promise.all([getCompanyMember(accessToken, companyId, memberId), getCompanyPermissionDefinitions(accessToken), getCompanyPositions(accessToken, companyId)]);
      if (current !== generation.current) return false;
      setData({ member, definitions, positions });
      setPermissions(new Set(member.permissions));
      setPositionId(String(member.positionId));
      return true;
    } catch (cause) { if (current === generation.current) { setData(null); setError(changeErrorMessage(cause)); } return false; }
    finally { if (current === generation.current) setLoading(false); }
  }, [accessToken, companyId, memberId]);
  useEffect(() => { void Promise.resolve().then(load); void Promise.resolve().then(loadPending); return () => { generation.current += 1; pendingGeneration.current += 1; }; }, [load, loadPending]);

  async function save(kind: MembershipChangeKind, retry = false) {
    if (lock.current || (uncertain && !retry) || cancelUncertain) return;
    if (!retry) {
      if (!data) return;
      const caps = data.member.capabilities;
      const self = data.member.accountId === accountId;
      if (self && kind === "POSITION_AND_PERMISSIONS" && data.member.positionType !== "REPRESENTATIVE") {
        setError("본인의 대표자 지정과 권한 변경은 함께 처리할 수 없습니다. 입력한 내용은 유지했습니다. 대표자가 되려면 모든 관리자 권한을 유지하고 직급 저장을 눌러 주세요.");
        return;
      }
      const allowed = kind === "REMOVE" ? caps.canRemove || caps.canRequestRemoval
        : kind === "POSITION" ? caps.canChangePosition || caps.canRequestPositionChange || (self && (caps.canAppointSelfRepresentative || (caps.canSelfDemote && data.member.positionType === "REPRESENTATIVE")))
        : kind === "PERMISSIONS" ? caps.canChangePermissions || caps.canRequestPermissionChange || caps.canSelfDemote
        : (caps.canChangePosition || caps.canRequestPositionChange) && (caps.canChangePermissions || caps.canRequestPermissionChange) || caps.canSelfDemote;
      if (!allowed) return;
      const command: MembershipChangeCommand = { requestKey: crypto.randomUUID(), expectedMembershipVersion: data.member.version,
        ...(kind === "REMOVE" ? { kind } : kind === "POSITION" ? { kind, positionId: Number(positionId) } : kind === "PERMISSIONS" ? { kind, permissionCodes: [...permissions].sort() } : { kind, positionId: Number(positionId), permissionCodes: [...permissions].sort() }) };
      intent.current = { command, self, selfDemotion: self && !(kind === "POSITION" && positionsRepresentative(data.positions, Number(positionId)) && caps.canAppointSelfRepresentative), beforePositionId: data.member.positionId, beforePermissions: [...data.member.permissions], wasRepresentative: data.member.positionType === "REPRESENTATIVE", direct: self || (kind === "POSITION" ? caps.canChangePosition : kind === "PERMISSIONS" ? caps.canChangePermissions : kind === "REMOVE" ? caps.canRemove : false) };
    }
    const operation = intent.current;
    if (!operation) return;
    generation.current += 1; pendingGeneration.current += 1;
    lock.current = true; setBusy(true); setError(null); setNotice(null);
    try {
      const command = operation.command;
      const direct = async () => {
        const version = command.expectedMembershipVersion;
        if (operation.selfDemotion) {
          return demoteMyCompanyMembership(accessToken, memberId, version, operation.wasRepresentative ? ("positionId" in command ? command.positionId : operation.beforePositionId) : undefined, "permissionCodes" in command ? command.permissionCodes : operation.beforePermissions);
        }
        if (command.kind === "POSITION") return changeCompanyMembershipPosition(accessToken, memberId, version, command.positionId);
        if (command.kind === "PERMISSIONS") return changeCompanyMembershipPermissions(accessToken, memberId, version, command.permissionCodes);
        if (command.kind === "REMOVE") return removeCompanyMembership(accessToken, memberId, version);
        throw new CompanyTeamApiError(409, "CMC007", "이 조합은 직접 변경 대상입니다. 직급과 권한을 각각 저장해 주세요. 함께 적용하는 직접 변경 API는 없습니다.");
      };
      let applied = false;
      let removed = false;
      if (operation.direct) {
        try { const result = await direct(); applied = true; removed = result.status !== "ACTIVE"; }
        catch (cause) {
          if (!(cause instanceof CompanyTeamApiError) || cause.code !== "CM008" || operation.self) throw cause;
          operation.direct = false;
        }
      }
      if (!operation.direct) {
        try {
          const result = await createMembershipChangeRequest(accessToken, memberId, command);
          const returnedRequest = result.request;
          setPending(returnedRequest?.status === "PENDING" ? returnedRequest : null);
          setReceipt(returnedRequest ? { id: returnedRequest.changeRequestId, status: returnedRequest.status } : null);
          if (result.outcome === "NO_CHANGE") setNotice("변경할 내용이 없어 요청을 만들지 않았습니다.");
          else if (returnedRequest?.status === "PENDING") setNotice(result.outcome === "REUSED" ? "같은 내용의 기존 요청을 다시 확인했습니다. 대상자의 수락을 기다립니다." : "동의 요청을 보냈습니다. 대상자가 수락하기 전에는 팀원 정보가 변경되지 않습니다.");
          else if (returnedRequest) {
            setNotice(`기존 요청의 현재 처리 결과: ${{ APPLIED: "적용 완료", REJECTED: "거절", CANCELED: "취소", INVALIDATED: "무효" }[returnedRequest.status]}`);
            applied = returnedRequest.status === "APPLIED";
            removed = applied && returnedRequest.proposedMembershipStatus === "REMOVED";
          }
        } catch (cause) {
          if (!(cause instanceof CompanyTeamApiError) || cause.code !== "CMC007") throw cause;
          operation.direct = true;
          const result = await direct(); applied = true; removed = result.status !== "ACTIVE";
        }
      }
      intent.current = null; setUncertain(false);
      if (applied) {
        setNotice(removed ? "팀원 내보내기가 적용되었습니다." : "팀원 정보 변경이 적용되었습니다.");
        setEnded(removed);
        await Promise.all([loadPending(), removed ? Promise.resolve() : load()]);
        try { await refreshContext(); } catch { setError("변경은 적용되었지만 내 회사 권한 갱신에 실패했습니다. 최신 상태 다시 확인을 눌러 주세요."); }
      } else await loadPending();
    } catch (cause) {
      const ambiguous = !(cause instanceof CompanyTeamApiError) || cause.status >= 500;
      setUncertain(ambiguous);
      setError(ambiguous ? "응답을 확인하지 못했습니다. 같은 내용·버전·요청 키로 재시도해 결과를 확인해 주세요." : changeErrorMessage(cause));
      if (!ambiguous) { intent.current = null; await load(); await loadPending(); }
    } finally { lock.current = false; setBusy(false); }
  }

  async function cancelPending() {
    if (lock.current || uncertain) return;
    if (!cancelIntent.current) {
      if (!pending?.capabilities.canCancel) return;
      cancelIntent.current = { changeRequestId: pending.changeRequestId, requestKey: crypto.randomUUID(), expectedRequestVersion: pending.requestVersion };
    }
    const { changeRequestId, requestKey, expectedRequestVersion } = cancelIntent.current;
    generation.current += 1; pendingGeneration.current += 1;
    lock.current = true; setBusy(true); setError(null);
    try {
      await cancelMembershipChangeRequest(accessToken, changeRequestId, { requestKey, expectedRequestVersion });
      cancelIntent.current = null; setCancelUncertain(false); setPending(null); setNotice("기존 요청을 취소했습니다. 최신 팀원 정보를 확인한 뒤 새 요청을 보내세요.");
      await load(); await loadPending();
    } catch (cause) {
      setError(changeErrorMessage(cause));
      setCancelUncertain(!(cause instanceof CompanyTeamApiError) || cause.status >= 500);
      if (cause instanceof CompanyTeamApiError && cause.status < 500) { cancelIntent.current = null; setCancelUncertain(false); await loadPending(); }
    } finally { lock.current = false; setBusy(false); }
  }

  const recoveryControls = <>
    {uncertain && <Button disabled={busy} onClick={() => void save(intent.current!.command.kind, true)}>같은 요청 재시도</Button>}
    {cancelUncertain && <Button disabled={busy} onClick={() => void cancelPending()}>기존 요청 취소 재시도</Button>}
  </>;
  if (loading && !uncertain && !cancelUncertain) return <p role="status">팀원 정보와 편집 권한을 불러오고 있어요.</p>;
  if (!data) return <div><p role="alert">{error}</p>{recoveryControls}<Button disabled={busy || uncertain || cancelUncertain} onClick={() => void load()}>다시 불러오기</Button></div>;
  const { member, definitions, positions } = data;
  const caps = member.capabilities;
  const canPosition = caps.canChangePosition || caps.canRequestPositionChange || (member.positionType === "REPRESENTATIVE" && caps.canSelfDemote) || caps.canAppointSelfRepresentative;
  const canPermissions = caps.canChangePermissions || caps.canRequestPermissionChange || caps.canSelfDemote;
  const positionDirty = Number(positionId) !== member.positionId;
  const permissionsDirty = [...permissions].sort().join() !== [...member.permissions].sort().join();
  const disabled = busy || uncertain || ended;
  const selectedRepresentative = positions.find((position) => position.id === Number(positionId))?.type === "REPRESENTATIVE";
  const selectable = caps.canAppointSelfRepresentative ? positions.filter((position) => position.id === member.positionId || position.type === "REPRESENTATIVE") : positions.filter((position) => position.type !== "REPRESENTATIVE" || position.id === member.positionId || caps.canRequestPositionChange);
  return <div className="space-y-6">
    <div><p className="type-body-8 text-grayscale-500">{member.contactEmail}</p><h1 className="type-heading-5">{member.displayName ?? "이름 미제공"} 팀원 정보</h1><p>현재 {({ VIEWER: "뷰어", AGENT: "대리인", ADMIN: "관리자" })[resolvePermissionPreset(new Set(member.permissions), definitions.presets)]}</p><p>현재 직급: {member.positionName} · 소속 버전 {member.version}</p></div>
    <Link className="text-primary-700 underline" href="/my/team/change-requests">구성원 변경 요청 목록</Link>
    {notice && <p role="status" className="rounded-lg bg-success-surface p-4">{notice}</p>}
    {error && <p role="alert" className="rounded-lg bg-grayscale-50 p-4">{error}</p>}
    {recoveryControls}
    {receipt && <Link className="text-primary-700 underline" href={`/my/team/change-requests/${receipt.id}`}>요청 #{receipt.id} 처리 내역 확인</Link>}
    <Button variant="outline" disabled={disabled || cancelUncertain} onClick={async () => { setError(null); await load(); await loadPending(); try { await refreshContext(); } catch { setError("내 회사 권한 갱신에 실패했습니다. 다시 시도해 주세요."); } }}>최신 상태 다시 확인</Button>
    {pendingError && <div role="alert">대기 요청 조회 실패: {pendingError}<Button disabled={busy} onClick={() => void loadPending()}>대기 요청 다시 조회</Button></div>}
    {pending && <section className="rounded-xl border border-primary-200 p-5"><h2 className="type-heading-9">이미 대기 중인 요청</h2><ChangeRequestSummary request={pending} definitions={definitions} /><Link className="text-primary-700 underline" href={`/my/team/change-requests/${pending.changeRequestId}`}>요청 상세</Link><p>다른 내용으로 바꾸려면 현재 담당자가 기존 요청을 명시적으로 취소해야 합니다.</p>{pending.capabilities.canCancel && !cancelUncertain && <Button disabled={disabled} onClick={() => void cancelPending()}>기존 요청 취소{cancelUncertain ? " 재시도" : ""}</Button>}</section>}
    {!canPosition && !canPermissions && <p>현재 계정은 이 팀원의 직급이나 권한을 변경할 수 없습니다.</p>}
    <section className="rounded-xl border border-grayscale-200 p-6"><h2 className="type-heading-9">직급</h2>
      <Select ariaLabel="직급" disabled={!canPosition || disabled} onValueChange={setPositionId} options={selectable.map((position) => ({ label: position.name, value: String(position.id) }))} value={positionId} />
      {selectedRepresentative && <p className="mt-3">대표자 지정에는 모든 관리자 권한이 함께 적용됩니다. 다른 팀원은 본인이 수락해야 하며 기존 대표자의 추가 승인은 필요하지 않습니다.</p>}
      {caps.canSelfDemote && member.positionType === "REPRESENTATIVE" && <p>일반 직급을 선택하면 관리자 권한을 유지한 채 대표자에서 내려올 수 있습니다.</p>}
      <Button className="mt-4" disabled={disabled || !canPosition || !positionDirty || cancelUncertain} onClick={() => void save("POSITION")}>직급 저장</Button>
    </section>
    <section className="rounded-xl border border-grayscale-200 p-6"><h2 className="type-heading-9">최종 권한</h2><p className="type-body-8">프리셋을 선택하거나 개별 권한을 조정하세요. 최종 권한 집합의 적격성은 서버에서 확인합니다.</p>
      <CompanyPermissionSelector canManagePermissions={canPermissions} definitions={definitions} disabled={disabled || !canPermissions} exactPermissionCodes={permissions} onExactPermissionChange={setPermissions} extraPermissionCodes={permissions} preset={resolvePermissionPreset(permissions, definitions.presets)} onSelectionChange={(preset, extras) => setPermissions(new Set([...permissionCodesForPreset(definitions.presets, preset), ...extras]))} readOnlyMessage="이 팀원의 권한을 변경할 권한이 없습니다." />
      <Button disabled={disabled || !canPermissions || !permissionsDirty || cancelUncertain} onClick={() => void save("PERMISSIONS")}>권한 저장</Button>
    </section>
    {canPosition && canPermissions && <Button disabled={disabled || !positionDirty || !permissionsDirty || cancelUncertain} onClick={() => void save("POSITION_AND_PERMISSIONS")}>직급과 권한 함께 요청</Button>}
    {(caps.canRemove || caps.canRequestRemoval) && <section className="rounded-xl border border-grayscale-200 p-6"><h2 className="type-heading-9">팀원 내보내기</h2><p>서버가 직접 변경 또는 대상자 동의 필요 여부를 판단합니다. 동의 요청은 수락 전까지 소속을 유지합니다.</p><label className="my-4 flex gap-2"><input type="checkbox" disabled={disabled} checked={removeConfirmed} onChange={(event) => setRemoveConfirmed(event.target.checked)} />이 팀원의 회사 소속을 종료하는 변경임을 확인했습니다.</label><Button disabled={disabled || !removeConfirmed || cancelUncertain} onClick={() => void save("REMOVE")}>내보내기 진행</Button></section>}
  </div>;
}

function positionsRepresentative(positions: readonly CompanyPositionResponse[], id: number): boolean { return positions.some((position) => position.id === id && position.type === "REPRESENTATIVE"); }
