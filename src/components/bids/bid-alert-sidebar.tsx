"use client";
import { CheckIcon } from "@/components/icons";
import Link from "@/components/ui/fixture-link";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { BidAlertPrompt, BidAlertSettingsDialog, BidDeadlineCountdown } from "./bid-alert-presentation";
import { FigmaToast } from "@/components/ui/figma-page";
import { getBidAlertStatus, setBidAlert } from "@/data/bid-alerts/client";
import { useAuthSession } from "@/features/auth/session/auth-session-provider";

type SidebarProps = { bidNoticeId: number; closeAt: string | null; preview?: boolean; previewActive?: boolean; onPreviewChange?: (active: boolean) => void };
export function BidAlertSidebar(props: SidebarProps) {
  const { authentication } = useAuthSession();
  return <ScopedBidAlertSidebar key={`${authentication?.account.id ?? "guest"}:${props.bidNoticeId}`} {...props} />;
}
function ScopedBidAlertSidebar({ bidNoticeId, closeAt, preview = false, previewActive, onPreviewChange }: { bidNoticeId: number; closeAt: string | null; preview?: boolean; previewActive?: boolean; onPreviewChange?: (active: boolean) => void }) {
  const { authentication, status } = useAuthSession();
  const [active, setActive] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [draftActive, setDraftActive] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [now, setNow] = useState<number | null>(null);
  const [attempt, setAttempt] = useState(0);
  const token = authentication?.accessToken;
  const mutation = useRef<AbortController | null>(null);
  const getCurrentToken = useEffectEvent(() => token);
  const statusReady = preview || loaded;
  const isActive = preview ? (previewActive ?? active) : active;
  useEffect(() => { if (!message) return; const timer = setTimeout(() => setMessage(""), 4000); return () => clearTimeout(timer); }, [message]);
  const deadline = closeAt ? Date.parse(closeAt) : NaN;
  useEffect(() => {
    if (!Number.isFinite(deadline)) return;
    function updateClock() {
      const current = Date.now();
      setNow(current);
      const remaining = deadline - current;
      // 마감까지 남은 초가 바뀔 때 갱신하고 마감 시각에는 멈춘다.
      if (remaining > 0) timer = setTimeout(updateClock, remaining % 1000 || 1000);
    }
    let timer = setTimeout(updateClock, 0);
    return () => clearTimeout(timer);
  }, [deadline]);
  useEffect(() => {
    const accessToken = getCurrentToken();
    if (!accessToken || preview) return;
    const controller = new AbortController();
    void getBidAlertStatus(accessToken, bidNoticeId, controller.signal).then(result => {
      if (!controller.signal.aborted) { setActive(result.active); setLoaded(true); setBusy(false); setConfirm(false); setError(""); }
    }).catch(() => { if (!controller.signal.aborted) setError("알림 설정을 확인하지 못했어요."); });
    return () => { controller.abort(); mutation.current?.abort(); };
  }, [bidNoticeId, preview, attempt]);
  async function change() {
    if (preview) { setActive(draftActive); onPreviewChange?.(draftActive); setConfirm(false); return; }
    if (!token || busy || !statusReady) return;
    const controller = new AbortController(); mutation.current = controller;
    setBusy(true); setError("");
    try { const result = await setBidAlert(token, bidNoticeId, draftActive, controller.signal); if (!controller.signal.aborted) { setActive(result.active); setConfirm(false); setMessage(result.active ? "공고 알림을 설정했어요!" : "공고 알림을 해제했어요!"); } }
    catch { if (!controller.signal.aborted) setError("알림 설정을 변경하지 못했어요. 다시 시도해 주세요."); } finally { if (!controller.signal.aborted) setBusy(false); }
  }
  const seconds = now === null || !Number.isFinite(deadline) ? null : Math.max(0, Math.ceil((deadline - now) / 1000));
  const countdown = seconds === null ? (closeAt ? "일정 확인 중" : "마감일 미제공") : seconds === 0 ? "입찰 마감" : <BidDeadlineCountdown seconds={seconds} />;
  const signedOut = !preview && !token;
  return <aside className={`sticky top-5 min-w-0 rounded-[20px] bg-white p-6 shadow-[0_0_20px_rgba(0,0,0,0.02)] max-xl:mb-10 group-has-[[data-bid-results=true]]/detail:hidden ${confirm ? "z-70" : ""}`} aria-label="공고 알림">
    <BidAlertPrompt signedOut={signedOut} active={isActive} countdown={countdown}>
      {signedOut ? <Link className="mt-[10px] flex h-16 items-center justify-center rounded-2xl bg-primary-400 text-lg font-bold leading-[25px] text-white" href={`/auth?returnTo=${encodeURIComponent(`/bids/${bidNoticeId}`)}`}>{status === "loading" ? "로그인 확인 중…" : "로그인하고 알림 받기"}</Link> : <button className={`mt-[10px] flex h-16 w-full items-center justify-center gap-2 rounded-2xl text-lg font-bold leading-[25px] disabled:opacity-40 ${isActive ? "bg-primary-100 text-primary-400" : "bg-primary-400 text-white"}`} disabled={busy || !statusReady} onClick={() => { setDraftActive(isActive); setError(""); setConfirm(true); }}>{isActive ? <><CheckIcon className="size-6" />알림 받는 중</> : "입찰공고 알림 받기"}</button>}
    </BidAlertPrompt>
    {error && !confirm ? <p role="alert" className="mt-3 text-xs text-danger">{error}{!statusReady ? <button className="ml-1 underline" onClick={() => setAttempt(v => v + 1)}>다시 시도</button> : null}</p> : null}
    {confirm ? <BidAlertSettingsDialog value={draftActive} unchanged={draftActive === isActive} busy={busy} error={error} onChange={setDraftActive} onClose={() => { if (!busy) { setConfirm(false); setError(""); } }} onSave={() => void change()} /> : null}
    {message ? <FigmaToast className="w-[242px] max-w-[calc(100vw-32px)] whitespace-nowrap bg-[#212529]!" icon={isActive ? "alarm_color" : "alarm_none_cancel"}>{message}</FigmaToast> : null}
  </aside>;
}
