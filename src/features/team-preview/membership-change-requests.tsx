"use client";

import Link from "@/components/ui/fixture-link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import type { CompanyPermissionDefinitionResponse, MembershipChangeRequest, MembershipChangePage, MembershipChangeStatus } from "@/data/company-team/api-types";
import { cancelMembershipChangeRequest, CompanyTeamApiError, decideMembershipChangeRequest, getCompanyMember, getCompanyPermissionDefinitions, getCurrentCompanyPermissions, getMembershipChangeRequest, getMembershipChangeRequests } from "@/data/company-team/client";
import { useAuthSession } from "@/features/auth/session/auth-session-provider";

const statusLabels: Record<MembershipChangeStatus, string> = { PENDING: "동의 대기", APPLIED: "적용 완료", REJECTED: "거절", CANCELED: "취소", INVALIDATED: "무효" };
const kindLabels = { POSITION: "직급 변경", PERMISSIONS: "권한 변경", POSITION_AND_PERMISSIONS: "직급·권한 변경", REMOVE: "내보내기" };

/** Authentication only: the original target can read receipts after membership ends. */
export function MembershipChangeAccess({ requestId }: { readonly requestId?: number }) {
  const { authentication, status } = useAuthSession();
  const returnTo = `/my/team/change-requests${requestId ? `/${requestId}` : ""}`;
  if (status === "loading") return <p role="status">로그인 상태를 확인하고 있어요.</p>;
  if (status !== "authenticated" || !authentication) return <div><p>변경 요청을 확인하려면 로그인해 주세요.</p><ButtonLink href={`/auth?returnTo=${encodeURIComponent(returnTo)}`}>Google 로그인</ButtonLink></div>;
  return <main className="mx-auto max-w-4xl space-y-6 px-6 py-12"><nav className="flex gap-5"><Link href="/my">나의 메이트</Link><Link href="/my/team/change-requests">변경 요청 목록</Link>{authentication.companyContext && <Link href="/my/team">팀원 목록</Link>}</nav>
    {requestId ? <MembershipChangeDetail accessToken={authentication.accessToken} requestId={requestId} key={`${authentication.account.id}:${requestId}`} /> : <MembershipChangeList accessToken={authentication.accessToken} companyId={authentication.companyContext?.companyId} key={authentication.account.id} />}
  </main>;
}

function MembershipChangeList({ accessToken, companyId }: { readonly accessToken: string; readonly companyId?: number }) {
  const [scope, setScope] = useState<"me" | "company">("me");
  const [status, setStatus] = useState<MembershipChangeStatus | "">("");
  const [page, setPage] = useState(0);
  const [result, setResult] = useState<MembershipChangePage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const generation = useRef(0);
  const load = useCallback(async () => {
    const current = ++generation.current;
    setLoading(true); setError(null);
    try {
      const next = await getMembershipChangeRequests(accessToken, { ...(scope === "company" && companyId ? { companyId } : {}), ...(status ? { status } : {}), page });
      if (current === generation.current) setResult(next);
    } catch (cause) { if (current === generation.current) { setError(changeErrorMessage(cause)); setResult(null); } }
    finally { if (current === generation.current) setLoading(false); }
  }, [accessToken, companyId, page, scope, status]);
  useEffect(() => { void Promise.resolve().then(load); return () => { generation.current += 1; }; }, [load]);
  return <div className="space-y-6"><h1 className="type-heading-5">구성원 변경 요청</h1><p>본인에게 온 요청은 과거 회사 소속의 처리 결과까지 확인할 수 있습니다. 요청은 시간 경과로 자동 수락되거나 만료되지 않습니다.</p>
    <div className="flex flex-wrap gap-4"><Button variant="outline" aria-pressed={scope === "me"} onClick={() => { setScope("me"); setPage(0); }}>내가 받은 요청</Button>{companyId && <Button variant="outline" aria-pressed={scope === "company"} onClick={() => { setScope("company"); setPage(0); }}>회사 요청</Button>}<label>상태 <select aria-label="요청 상태" value={status} onChange={(event) => { setStatus(event.target.value as MembershipChangeStatus | ""); setPage(0); }}><option value="">전체</option>{Object.entries(statusLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label><Button variant="outline" disabled={loading} onClick={() => void load()}>새로고침</Button></div>
    {scope === "company" && <p>현재 서버 권한으로 조회 가능한 요청만 표시합니다. 다른 담당자가 발행한 요청도 현재 담당 권한이 있으면 취소할 수 있습니다.</p>}
    {loading ? <p role="status">변경 요청을 불러오고 있어요.</p> : error ? <div role="alert"><p>{error}</p><Button onClick={() => void load()}>다시 시도</Button></div> : result?.content.length ? <><p>총 {result.totalElements}건</p><ul className="space-y-4">{result.content.map((request) => <li className="rounded-xl border border-grayscale-200 p-5" key={request.changeRequestId}><Link className="type-heading-9 text-primary-700 underline" href={`/my/team/change-requests/${request.changeRequestId}`}>#{request.changeRequestId} {kindLabels[request.kind]} · {statusLabels[request.status]}</Link><p>회사 #{request.companyId} · 대상 소속 #{request.targetMembershipId}</p><p>요청자 {request.issuerName ?? `계정 #${request.issuerAccountId}`} · {dateLabel(request.createdAt)}</p></li>)}</ul><div className="flex items-center gap-4"><Button disabled={page === 0} onClick={() => setPage(page - 1)}>이전</Button><span>{page + 1} / {Math.max(1, result.totalPages)}</span><Button disabled={page + 1 >= result.totalPages} onClick={() => setPage(page + 1)}>다음</Button></div></> : <p>표시할 변경 요청이 없습니다.</p>}
  </div>;
}

function MembershipChangeDetail({ accessToken, requestId }: { readonly accessToken: string; readonly requestId: number }) {
  const { refreshAuthentication } = useAuthSession();
  const [request, setRequest] = useState<MembershipChangeRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [uncertain, setUncertain] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [definitions, setDefinitions] = useState<CompanyPermissionDefinitionResponse>();
  const [definitionsError, setDefinitionsError] = useState(false);
  const loadDefinitions = useCallback(async () => { try { setDefinitions(await getCompanyPermissionDefinitions(accessToken)); setDefinitionsError(false); } catch { setDefinitionsError(true); } }, [accessToken]);
  useEffect(() => { void Promise.resolve().then(loadDefinitions); }, [loadDefinitions]);
  const lock = useRef(false);
  const loadGeneration = useRef(0);
  const intent = useRef<{ requestId: number; action: "ACCEPT" | "REJECT" | "CANCEL"; expectedRequestVersion: number; requestKey: string } | null>(null);
  const load = useCallback(async () => {
    const current = ++loadGeneration.current;
    try { const next = await getMembershipChangeRequest(accessToken, requestId); if (current !== loadGeneration.current) return null; setRequest(next); return next; }
    catch (cause) { if (current === loadGeneration.current) { setRequest(null); setError(changeErrorMessage(cause)); } return null; }
    finally { if (current === loadGeneration.current) setLoading(false); }
  }, [accessToken, requestId]);
  useEffect(() => { void Promise.resolve().then(load); return () => { loadGeneration.current += 1; }; }, [load]);

  async function refreshApplied(applied: MembershipChangeRequest) {
    try {
      const authentication = await refreshAuthentication();
      const companyId = authentication.companyContext?.companyId;
      if (companyId) {
        const results = await Promise.allSettled([
          getCurrentCompanyPermissions(authentication.accessToken, companyId),
          ...(companyId === applied.companyId && applied.proposedMembershipStatus !== "REMOVED" ? [getCompanyMember(authentication.accessToken, companyId, applied.targetMembershipId)] : []),
        ]);
        if (results.some((result) => result.status === "rejected")) setError("요청은 적용되었습니다. 최신 팀원·권한 정보 일부를 조회하지 못했습니다. 최신 상태 다시 확인을 눌러 주세요.");
      } else setNotice("변경이 적용되어 현재 개인 상태입니다. 이 화면에서 과거 요청 결과를 계속 확인할 수 있습니다.");
    } catch { setError("요청은 적용되었지만 로그인·회사 상태를 갱신하지 못했습니다. 최신 상태 다시 확인을 눌러 주세요."); }
  }

  async function act(action: "ACCEPT" | "REJECT" | "CANCEL", retry = false) {
    if (lock.current || (uncertain && !retry)) return;
    if (!retry) {
      if (!request) return;
      const caps = request.capabilities;
      if (!(action === "ACCEPT" ? caps.canAccept && confirmed : action === "REJECT" ? caps.canReject : caps.canCancel)) return;
      intent.current = { requestId, action, expectedRequestVersion: request.requestVersion, requestKey: crypto.randomUUID() };
    }
    const operation = intent.current;
    if (!operation) return;
    loadGeneration.current += 1;
    lock.current = true; setBusy(true); setError(null); setNotice(null);
    try {
      const command = { requestKey: operation.requestKey, expectedRequestVersion: operation.expectedRequestVersion };
      const result = operation.action === "CANCEL" ? await cancelMembershipChangeRequest(accessToken, operation.requestId, command) : await decideMembershipChangeRequest(accessToken, operation.requestId, { ...command, decision: operation.action });
      setRequest(result); intent.current = null; setUncertain(false); setConfirmed(false);
      setNotice(`요청 처리 결과: ${statusLabels[result.status]}`);
      await load();
      if (result.status === "APPLIED") await refreshApplied(result);
    } catch (cause) {
      const ambiguous = !(cause instanceof CompanyTeamApiError) || cause.status >= 500;
      setUncertain(ambiguous);
      setError(ambiguous ? "처리 응답을 확인하지 못했습니다. 같은 결정·버전·요청 키로 재시도해 주세요." : changeErrorMessage(cause));
      if (!ambiguous) { intent.current = null; setConfirmed(false); await load(); }
    } finally { lock.current = false; setBusy(false); }
  }

  if (loading) return <p role="status">변경 요청 상세를 불러오고 있어요.</p>;
  return <div className="space-y-6"><h1 className="type-heading-5">구성원 변경 요청 #{requestId}</h1>
    {notice && <p role="status" className="rounded-xl bg-success-surface p-4">{notice}</p>}{error && <p role="alert" className="rounded-xl bg-grayscale-50 p-4">{error}</p>}
    <Button variant="outline" disabled={busy || uncertain} onClick={async () => { setError(null); const next = await load(); if (next?.status === "APPLIED") await refreshApplied(next); }}>최신 상태 다시 확인</Button>
    {uncertain && <Button disabled={busy} onClick={() => void act(intent.current!.action, true)}>같은 결정 재시도</Button>}
    {request && <><ChangeRequestSummary request={request} definitions={definitions} />{definitionsError && <p>권한 이름 조회에 실패해 원본 권한 코드를 표시합니다. <Button variant="outline" onClick={() => void loadDefinitions()}>권한 이름 다시 조회</Button></p>}
      <p>요청자 {request.issuerName ?? `계정 #${request.issuerAccountId}`} · 회사 #{request.companyId} · 대상 소속 #{request.targetMembershipId}</p>
      <p>요청일 {dateLabel(request.createdAt)}{request.processedAt ? ` · 처리일 ${dateLabel(request.processedAt)}` : ""}</p>
      <p>요청 버전 {request.requestVersion} · 기준 소속 버전 {request.expectedMembershipVersion}{request.appliedMembershipVersion !== null ? ` · 적용 소속 버전 ${request.appliedMembershipVersion}` : ""}</p>
      {request.status === "PENDING" && <p>대상자 본인만 수락·거절할 수 있습니다. 요청자의 퇴사만으로 무효가 되지 않으며, 대상 소속이나 관련 조건이 바뀌면 적용할 수 없습니다. 자동 수락·만료는 없습니다.</p>}
      {request.capabilities.blockingReason && <p role="status">현재 제한: {reasonLabel(request.capabilities.blockingReason)}</p>}
      {request.capabilities.canAccept && <label className="flex gap-3"><input type="checkbox" disabled={busy || uncertain} checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />변경 전후의 직급·전체 권한{request.kind === "REMOVE" ? " 및 회사 소속 종료" : ""}를 확인했고 적용에 동의합니다.</label>}
      <div className="flex flex-wrap gap-3">{request.capabilities.canAccept && <Button disabled={busy || uncertain || !confirmed} onClick={() => void act("ACCEPT")}>수락하여 적용</Button>}{request.capabilities.canReject && <Button variant="outline" disabled={busy || uncertain} onClick={() => void act("REJECT")}>거절</Button>}{request.capabilities.canCancel && <Button variant="outline" disabled={busy || uncertain} onClick={() => void act("CANCEL")}>요청 취소</Button>}</div>
    </>}
  </div>;
}

export function ChangeRequestSummary({ request, definitions: providedDefinitions }: { readonly request: MembershipChangeRequest; readonly definitions?: CompanyPermissionDefinitionResponse }) {
  return <RequestSnapshot request={request} definitions={providedDefinitions} />;
}

function RequestSnapshot({ request, definitions }: { readonly request: MembershipChangeRequest; readonly definitions?: CompanyPermissionDefinitionResponse }) {
  const names = new Map(definitions?.categories.flatMap((category) => category.permissions.map((permission) => [permission.code, permission.name] as const)) ?? []);
  const permissions = (codes: readonly string[] | null) => codes?.map((code) => names.get(code) ?? code).join(", ") || "없음";
  return <div className="space-y-3"><h2 className="type-heading-9">{kindLabels[request.kind]} · {statusLabels[request.status]}</h2><div className="grid gap-4 sm:grid-cols-2"><section className="rounded-xl bg-grayscale-50 p-4"><h3>변경 전</h3><p>직급: {request.beforePosition.name}</p><p className="break-words">전체 권한: {permissions(request.beforePermissionCodes)}</p></section><section className="rounded-xl bg-grayscale-50 p-4"><h3>제안된 변경 후</h3>{request.kind === "REMOVE" ? <p>회사 소속 종료 (내보내기)</p> : <><p>직급: {request.proposedPosition?.name ?? "제공되지 않음"}</p><p className="break-words">전체 권한: {permissions(request.proposedPermissionCodes)}</p></>}</section></div>{request.invalidationReason && <p>무효 사유: {reasonLabel(request.invalidationReason)}</p>}</div>;
}
function dateLabel(value: string): string { const date = new Date(value); return Number.isNaN(date.getTime()) ? value : date.toLocaleString("ko-KR"); }
function reasonLabel(reason: string): string {
  return ({ LAST_ADMIN_REQUIRED: "마지막 관리자 보호로 수락할 수 없습니다. 거절은 가능합니다.", COMPANY_CHANGE_LOCKED: "회사 변경이 일시적으로 잠겨 있습니다.", TARGET_CHANGED: "대상 소속이 변경되었습니다.", TARGET_ENDED: "대상 소속이 종료되었습니다.", TARGET_UNAVAILABLE: "대상 소속을 사용할 수 없습니다.", PROPOSED_POSITION_UNAVAILABLE: "제안 직급을 사용할 수 없습니다.", PROPOSED_POSITION_CHANGED: "제안 직급 정의가 변경되었습니다.", PROPOSED_PERMISSIONS_INVALID: "제안 권한이 더 이상 유효하지 않습니다." } as Record<string, string>)[reason] ?? reason;
}
export function changeErrorMessage(cause: unknown): string {
  if (!(cause instanceof CompanyTeamApiError)) return "응답을 확인하지 못했습니다. 다시 시도해 주세요.";
  const messages: Record<string, string> = {
    CMC001: "요청이 없거나 현재 계정으로 조회할 수 없습니다.", CMC002: "이미 처리되었거나 요청 상태가 달라졌습니다. 최신 결과를 확인해 주세요.", CMC003: "다른 처리가 먼저 반영되었습니다. 최신 요청을 확인하고 다시 결정해 주세요.", CMC004: "다른 내용의 요청이 대기 중입니다. 현재 요청을 명시적으로 취소한 뒤 새 요청을 보내세요.", CMC005: "같은 요청 키에 다른 내용을 보낼 수 없습니다. 최신 상태를 확인해 주세요.", CMC006: "대상이나 관련 조건이 바뀌어 요청이 무효입니다. 최신 상태에서 새 요청을 작성해 주세요.", CM010: "다른 변경이 먼저 반영되었습니다. 최신 팀원 정보를 확인해 주세요.", CM006: "회사에 관리자가 한 명 이상 남아 있어야 합니다.", CM009: "대표자는 모든 관리자 권한을 유지해야 합니다.",
  };
  if (cause.code && messages[cause.code]) return messages[cause.code];
  if (cause.status === 403) return "이 작업을 수행할 현재 권한이 없습니다.";
  if (cause.status === 401) return "로그인이 만료되었습니다. 다시 로그인해 주세요.";
  if (cause.status === 404) return "대상이 없거나 조회할 수 없습니다.";
  return cause.message;
}
