"use client";
import { useRef, useState } from "react";
import { ActionButton } from "@/components/ui/reference-controls";
import { CompanyTeamApiError, leaveMyCompanyMembership } from "@/data/company-team/client";
import type { CompanyTeamMemberResponse } from "@/data/company-team/api-types";
export function CompanyMembershipLeave({ member, accountId, accessToken, refreshContext, reload }: { member: CompanyTeamMemberResponse; accountId: number; accessToken: string; refreshContext: () => Promise<void>; reload: () => Promise<unknown> }) {
  const [confirmed, setConfirmed] = useState(false); const [busy, setBusy] = useState(false); const [message, setMessage] = useState(""); const [ended, setEnded] = useState(false); const [hasAttempt, setHasAttempt] = useState(false);
  const lock = useRef(false); const version = useRef<number | null>(null);
  const [reloadFailed, setReloadFailed] = useState(false);
  if (member.accountId !== accountId || (!member.capabilities.canLeave && !hasAttempt && !ended)) return null;
  async function leave() {
    if (lock.current || !confirmed || ended || reloadFailed) return;
    lock.current = true; setBusy(true); setHasAttempt(true); version.current ??= member.version;
    try {
      await leaveMyCompanyMembership(accessToken, member.membershipId, version.current); setEnded(true); setMessage("회사 소속을 종료했어요.");
      try { await refreshContext(); } catch { setMessage("회사 소속은 종료됐지만 로그인 상태를 갱신하지 못했어요. 페이지를 새로 열어 주세요."); }
    } catch (cause) {
      if (cause instanceof CompanyTeamApiError && cause.status < 500) {
        version.current = null; setHasAttempt(false); setConfirmed(false);
        try { await reload(); setReloadFailed(false); setMessage("회사 상태가 변경됐거나 지금은 탈퇴할 수 없어요. 최신 정보를 확인해 주세요."); }
        catch { setReloadFailed(true); setMessage("탈퇴하지 못했고 최신 회사 상태도 확인하지 못했어요. 회사 정보를 다시 불러온 뒤 확인해 주세요."); }
      }
      else setMessage("탈퇴 결과를 확인하지 못했어요. 같은 버전으로 다시 확인해 주세요.");
    } finally { lock.current = false; setBusy(false); }
  }
  return <section className="rounded-xl border border-grayscale-200 p-6"><h2 className="font-bold">내 회사 소속 종료</h2><p className="my-3 text-sm">회사에서 나가면 회사 자료에 접근할 수 없어요. 마지막 관리자나 대표자는 현재 상태에 따라 탈퇴가 제한돼요.</p>{!ended && <><label className="mb-4 flex gap-2"><input type="checkbox" disabled={busy || reloadFailed} checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />내 회사 소속을 종료하는 것을 확인했습니다.</label><ActionButton tone="danger" disabled={!confirmed || busy || reloadFailed} onClick={() => void leave()}>{busy ? "처리 중…" : "회사에서 나가기"}</ActionButton></>}{message && <p role="status" className="mt-3">{message}</p>}{reloadFailed && <ActionButton disabled={busy} onClick={async () => { setBusy(true); try { await reload(); setReloadFailed(false); setMessage("최신 회사 상태를 확인했어요. 탈퇴 가능 여부를 다시 확인해 주세요."); } catch { setMessage("회사 정보를 불러오지 못했어요. 잠시 후 다시 시도해 주세요."); } finally { setBusy(false); } }}>회사 정보 다시 불러오기</ActionButton>}</section>;
}
