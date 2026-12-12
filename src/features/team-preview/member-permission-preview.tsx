"use client";

import { AccountPhotoEditor } from "./account-photo-editor";
import { CompanyMembershipLeave } from "./company-membership-leave";
import Link from "@/components/ui/fixture-link";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { CompanySubpage } from "@/features/company-profile/company-subpage";
import { Select } from "@/components/ui/select";
import type { CompanyPermissionDefinitionResponse, CompanyPositionResponse, CompanyTeamMemberResponse, MembershipChangeCommand, MembershipChangeKind, MembershipChangeRequest } from "@/data/company-team/api-types";
import { cancelMembershipChangeRequest, changeCompanyMembershipPermissions, changeCompanyMembershipPosition, CompanyTeamApiError, createMembershipChangeRequest, demoteMyCompanyMembership, getCompanyMember, getCompanyPermissionDefinitions, getCompanyPositions, getMembershipChangeRequests, removeCompanyMembership } from "@/data/company-team/client";
import { CompanyPermissionSelector } from "./company-permission-selector";
import { permissionCodesForPreset, resolvePermissionPreset } from "@/data/company-team/permission-selection";
import { useCompanyTeamSession } from "./company-team-access";
import { changeErrorMessage, ChangeRequestSummary } from "./membership-change-requests";

type EditorData = { member: CompanyTeamMemberResponse; definitions: CompanyPermissionDefinitionResponse; positions: readonly CompanyPositionResponse[] };
type Intent = { command: MembershipChangeCommand; direct: boolean; self: boolean; selfDemotion: boolean; beforePositionId: number; beforePermissions: readonly string[]; wasRepresentative: boolean };

function displayDate(value: string | null | undefined, time = false) {
  const date = value ? new Date(value) : null;
  return date && Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit", ...(time ? { hour: "numeric", minute: "2-digit" } as const : {}) }).format(date) : "기록 없음";
}

export function MemberPermissionPreviewConnected({ memberId, fullPage = false }: { readonly memberId: number; readonly fullPage?: boolean }) {
  const session = useCompanyTeamSession();
  return <MemberPermissionEditor {...session} memberId={memberId} fullPage={fullPage} key={`${session.accountId}:${session.companyId}:${memberId}`} />;
}

function MemberPermissionEditor({ accessToken, accountId, companyId, memberId, fullPage, refreshContext }: { readonly accessToken: string; readonly accountId: number; readonly companyId: number; readonly memberId: number; readonly fullPage: boolean; readonly refreshContext: () => Promise<void> }) {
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
  const photoRevision = useRef(0);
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
    const photoAtStart = photoRevision.current;
    try {
      const [member, definitions, positions] = await Promise.all([getCompanyMember(accessToken, companyId, memberId), getCompanyPermissionDefinitions(accessToken), getCompanyPositions(accessToken, companyId)]);
      if (current !== generation.current) return false;
      const photoSavedDuringLoad = photoAtStart !== photoRevision.current;
      setData(previous => ({
        member: photoSavedDuringLoad && previous?.member.accountId === member.accountId
          ? { ...member, profileImageUrl: previous.member.profileImageUrl }
          : member,
        definitions, positions,
      }));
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
  const caps = data?.member.capabilities;
  const canPosition = Boolean(caps && (caps.canChangePosition || caps.canRequestPositionChange || (data?.member.positionType === "REPRESENTATIVE" && caps.canSelfDemote) || caps.canAppointSelfRepresentative));
  const canPermissions = Boolean(caps && (caps.canChangePermissions || caps.canRequestPermissionChange || caps.canSelfDemote));
  const renderPage = (content: ReactNode) => fullPage ? <CompanySubpage contentClassName={data && !canPosition && !canPermissions ? "xl:-translate-x-[41px]" : ""} breadcrumbs={[{ label: "함께하는 팀원", href: "/my/team" }, { label: data?.member.displayName ? `${data.member.displayName}님 정보` : "팀원 정보" }]}>{content}</CompanySubpage> : content;
  if (loading && !uncertain && !cancelUncertain) return renderPage(<p role="status">팀원 정보와 편집 권한을 불러오고 있어요.</p>);
  if (!data || !caps) return renderPage(<div><p role="alert">{error}</p>{recoveryControls}<Button disabled={busy || uncertain || cancelUncertain} onClick={() => void load()}>다시 불러오기</Button></div>);
  const { member, definitions, positions } = data;
  const positionDirty = Number(positionId) !== member.positionId;
  const permissionsDirty = [...permissions].sort().join() !== [...member.permissions].sort().join();
  const disabled = busy || uncertain || ended;
  const selectedRepresentative = positions.find((position) => position.id === Number(positionId))?.type === "REPRESENTATIVE";
  const selectable = caps.canAppointSelfRepresentative ? positions.filter((position) => position.id === member.positionId || position.type === "REPRESENTATIVE") : positions.filter((position) => position.type !== "REPRESENTATIVE" || position.id === member.positionId || caps.canRequestPositionChange);
  return renderPage(<div className="group/member-editor space-y-4">
    <section className="rounded-[20px] bg-white p-6 shadow-[0_0_40px_#0000000a]">
      <div className="flex min-h-20 items-center gap-6">
        <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-full bg-grayscale-50">
          {member.profileImageUrl
            ? <Image src={member.profileImageUrl} unoptimized referrerPolicy="no-referrer" width={80} height={80} className="size-full object-cover" alt="" />
            : <Image src="/icon/24dp/ceo.svg" width={60} height={60} alt="" />}
        </div>
        <div className="min-w-0 break-all"><h1 className="flex items-center gap-2 text-2xl font-bold leading-[34px]">{member.displayName ? `${member.displayName}님` : "이름 미제공"} <span className={`inline-flex h-[29px] w-[66px] items-center justify-center rounded-md ${resolvePermissionPreset(new Set(member.permissions), definitions.presets) === "VIEWER" ? "bg-grayscale-50 text-grayscale-800" : "bg-primary-50 text-primary-400"} text-base font-semibold leading-[22px]`}>{({ VIEWER: "뷰어", AGENT: "대리인", ADMIN: "관리자" })[resolvePermissionPreset(new Set(member.permissions), definitions.presets)]}</span></h1><p className="mt-2 text-sm font-medium leading-5 text-grayscale-500">{member.contactEmail}</p></div>
        {member.accountId === accountId && <AccountPhotoEditor accessToken={accessToken} onSaved={profileImageUrl => {
          photoRevision.current += 1;
          setData(current => current?.member.accountId === accountId
            ? { ...current, member: { ...current.member, profileImageUrl } }
            : current);
        }} />}
      </div>
      <div className="mt-6 grid gap-2 sm:grid-cols-2">{[["마지막 로그인", displayDate(member.lastLoginAt, true)], ["가입일", displayDate(member.joinedAt)], ["생년월일", "미제공"], ["핸드폰번호", "미제공"]].map(([label, value]) => <div key={label} className="min-h-[94px] rounded-xl bg-grayscale-50 p-4"><p className="text-sm font-medium leading-5 text-grayscale-600">{label}</p><p className="mt-5 text-base font-semibold leading-[22px]">{value}</p></div>)}</div></section>
    {notice && <p role="status" className="rounded-lg bg-success-surface p-4">{notice}</p>}
    {error && <p role="alert" className="rounded-lg bg-grayscale-50 p-4">{error}</p>}
    {recoveryControls}
    {receipt && <Link className="text-primary-700 underline" href={`/my/team/change-requests/${receipt.id}`}>요청 #{receipt.id} 처리 내역 확인</Link>}
    {pendingError && <div role="alert">대기 요청 조회 실패: {pendingError}<Button disabled={busy} onClick={() => void loadPending()}>대기 요청 다시 조회</Button></div>}
    {pending && <section className="rounded-xl border border-primary-200 p-5"><h2 className="type-heading-9">이미 대기 중인 요청</h2><ChangeRequestSummary request={pending} definitions={definitions} /><Link className="text-primary-700 underline" href={`/my/team/change-requests/${pending.changeRequestId}`}>요청 상세</Link><p>다른 내용으로 바꾸려면 현재 담당자가 기존 요청을 명시적으로 취소해야 합니다.</p>{pending.capabilities.canCancel && !cancelUncertain && <Button disabled={disabled} onClick={() => void cancelPending()}>기존 요청 취소{cancelUncertain ? " 재시도" : ""}</Button>}</section>}
    {!canPosition && !canPermissions && <p className="sr-only">현재 계정은 이 팀원의 직급이나 권한을 변경할 수 없습니다.</p>}
    <section className="rounded-[20px] bg-white p-6 shadow-[0_0_40px_#0000000a]"><h2 className="mb-6 text-lg font-bold leading-[25px]">직급설정</h2>
      {positionDirty && <p aria-label="현재 직급" className="mb-2 text-sm text-grayscale-600">현재 직급 {member.positionName}</p>}
      <label className="block text-base font-medium leading-[22px]">직급<Select className="mt-2 flex! w-full" boxClassName="h-12! w-full justify-between! px-3! text-base! font-medium! leading-[22px]! text-grayscale-800! disabled:bg-white!" menuClassName="w-full" ariaLabel="직급" disabled={!canPosition || disabled} onValueChange={setPositionId} options={selectable.map((position) => ({ label: position.name, value: String(position.id) }))} value={positionId} /></label>
      {selectedRepresentative && <p className="mt-3">대표자 지정에는 모든 관리자 권한이 함께 적용됩니다. 다른 팀원은 본인이 수락해야 하며 기존 대표자의 추가 승인은 필요하지 않습니다.</p>}
      {caps.canSelfDemote && member.positionType === "REPRESENTATIVE" && <p>일반 직급을 선택하면 관리자 권한을 유지한 채 대표자에서 내려올 수 있습니다.</p>}
    </section>
    <section className="rounded-[20px] bg-white p-6 shadow-[0_0_40px_#0000000a]"><h2 className="mb-6 text-lg font-bold leading-[25px]">역할설정</h2>
      <CompanyPermissionSelector expandedGroupSpacing readOnlyMessageHidden roleLabel="부여된 역할" canManagePermissions={canPermissions} definitions={definitions} disabled={disabled || !canPermissions} exactPermissionCodes={permissions} onExactPermissionChange={setPermissions} extraPermissionCodes={permissions} preset={resolvePermissionPreset(permissions, definitions.presets)} onSelectionChange={(preset, extras) => setPermissions(new Set([...permissionCodesForPreset(definitions.presets, preset), ...extras]))} readOnlyMessage="이 팀원의 권한을 변경할 권한이 없습니다." />

    </section>
    <div className="flex flex-wrap justify-end gap-2 group-has-[[aria-expanded=true]]/member-editor:pt-2"><Link href="/my/team" className="flex h-12 w-[151px] items-center justify-center rounded-xl bg-grayscale-50 text-base font-semibold leading-[22px]">목록으로 돌아가기</Link>{canPosition && positionDirty && <Button className="h-12! text-base! leading-[22px]!" disabled={disabled || cancelUncertain} onClick={() => void save("POSITION")}>직급 저장</Button>}{canPermissions && <Button className="h-12! w-[123px] rounded-xl! text-base! leading-[22px]! group-has-[[aria-expanded=true]]/member-editor:w-[151px]" aria-label="권한 저장" disabled={disabled || !permissionsDirty || cancelUncertain} onClick={() => void save("PERMISSIONS")}>권한 저장하기</Button>}</div>
    {canPosition && canPermissions && positionDirty && permissionsDirty && <Button disabled={disabled || !positionDirty || !permissionsDirty || cancelUncertain} onClick={() => void save("POSITION_AND_PERMISSIONS")}>직급과 권한 함께 요청</Button>}
    <div className="flex flex-wrap items-center gap-4 border-t border-grayscale-100 pt-4"><Link className="text-primary-700 underline" href="/my/team/change-requests">구성원 변경 요청 목록</Link><Button variant="outline" disabled={disabled || cancelUncertain} onClick={async () => { setError(null); await load(); await loadPending(); try { await refreshContext(); } catch { setError("내 회사 권한 갱신에 실패했습니다. 다시 시도해 주세요."); } }}>최신 상태 다시 확인</Button></div>
    <CompanyMembershipLeave member={member} accountId={accountId} accessToken={accessToken} refreshContext={refreshContext} reload={load} />
    {(caps.canRemove || caps.canRequestRemoval) && <section className="rounded-[20px] bg-white p-6 shadow-[0_0_40px_#0000000a]"><h2 className="type-heading-9">팀원 내보내기</h2><p>상황에 따라 팀원의 동의가 필요할 수 있어요. 동의가 필요한 경우 수락 전까지 회사 소속이 유지돼요.</p><label className="my-4 flex gap-2"><input type="checkbox" disabled={disabled} checked={removeConfirmed} onChange={(event) => setRemoveConfirmed(event.target.checked)} />이 팀원의 회사 소속을 종료하는 변경임을 확인했습니다.</label><Button disabled={disabled || !removeConfirmed || cancelUncertain} onClick={() => void save("REMOVE")}>내보내기 진행</Button></section>}
  </div>);
}

function positionsRepresentative(positions: readonly CompanyPositionResponse[], id: number): boolean { return positions.some((position) => position.id === id && position.type === "REPRESENTATIVE"); }
