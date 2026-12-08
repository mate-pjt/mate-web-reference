"use client";
import { useEffect, useRef, useState } from "react";
import { DownArrowIcon } from "@/components/icons";
import { Switch } from "@/components/ui/reference-controls";
import { getMatchedEmailSetting, getNotificationSetting, setMatchedEmailSetting, setNightAlertsEnabled } from "@/data/bid-alerts/client";
import { useAuthSession } from "@/features/auth/session/auth-session-provider";

export function NotificationPreferences({ preview = false, compactNightTitle = false }: { preview?: boolean; compactNightTitle?: boolean }) {
  const { authentication } = useAuthSession();
  return <AccountNotificationPreferences key={preview ? "preview" : authentication?.account.id ?? "guest"} preview={preview} compactNightTitle={compactNightTitle} />;
}
function AccountNotificationPreferences({ preview, compactNightTitle }: { preview: boolean; compactNightTitle: boolean }) {
  const { authentication } = useAuthSession();
  const active = useRef(false);
  const latestAuthentication = useRef(authentication);
  useEffect(() => { latestAuthentication.current = authentication; }, [authentication]);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const [loaded, setLoaded] = useState(preview);
  const [matched, setMatched] = useState(preview);
  const [detail, setDetail] = useState(preview);
  const [night, setNight] = useState(preview);
  const [busy, setBusy] = useState(!preview);
  const [message, setMessage] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [nightLoaded, setNightLoaded] = useState(preview);
  const [nightBusy, setNightBusy] = useState(!preview);
  const [nightMessage, setNightMessage] = useState("");
  const [nightAttempt, setNightAttempt] = useState(0);
  useEffect(() => {
    if (preview || !latestAuthentication.current) return;
    let active = true;
    void getMatchedEmailSetting(latestAuthentication.current.accessToken).then(result => { if (active) { setMatched(result.enabled); setLoaded(true); } }).catch(() => { if (active) setMessage("맞춤 공고 알림 설정을 불러오지 못했어요."); }).finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [preview, attempt]);
  // 야간 수신 동의는 GET/PATCH /api/v1/me/notification-settings의 nightAlertsEnabled와 연결한다.
  useEffect(() => {
    if (preview || !latestAuthentication.current) return;
    let active = true;
    void getNotificationSetting(latestAuthentication.current.accessToken).then(result => { if (active) { setNight(result.nightAlertsEnabled); setNightLoaded(true); setNightMessage(""); } }).catch(() => { if (active) setNightMessage("야간 수신 설정을 불러오지 못했어요."); }).finally(() => { if (active) setNightBusy(false); });
    return () => { active = false; };
  }, [preview, nightAttempt]);
  async function changeNight(enabled: boolean) {
    if (preview) { localChange(setNight, enabled); return; }
    if (!authentication || nightBusy) return;
    setNightBusy(true);
    try { const result = await setNightAlertsEnabled(authentication.accessToken, enabled); if (!active.current) return; setNight(result.nightAlertsEnabled); setNightMessage(result.nightAlertsEnabled ? "야간 수신에 동의했어요. 오전 9시까지 미뤄 둔 알림도 지금 알림 목록에서 볼 수 있어요." : "야간 수신 동의를 해제했어요. 오후 9시 ~ 오전 9시 알림은 오전 9시에 보여 드려요."); }
    catch { if (active.current) setNightMessage("야간 수신 설정을 저장하지 못했어요. 다시 시도해 주세요."); }
    finally { if (active.current) setNightBusy(false); }
  }
  async function changeMatched(enabled: boolean) {
    if (preview) { setMatched(enabled); return; }
    if (!authentication || busy) return;
    setBusy(true);
    try { const result = await setMatchedEmailSetting(authentication.accessToken, enabled); if (!active.current) return; setMatched(result.enabled); setMessage("맞춤 공고 이메일 수신 설정을 저장했어요."); }
    catch { if (active.current) setMessage("설정을 저장하지 못했어요. 다시 시도해 주세요."); }
    finally { if (active.current) setBusy(false); }
  }
  function localChange(setter: (v: boolean) => void, value: boolean) { setter(value); setMessage(preview ? "미리보기 설정을 변경했어요." : "이 설정은 화면에서만 변경돼요. 실제 알림 발송에는 아직 반영되지 않아요."); }
  return <div className="mt-6">
    <PreferenceRow preview={preview} title="나에게 맞는 입찰공고 알림" detail={preview ? "우리 회사에 딱 맞는 공고를 찾아 실시간으로 알려드려요!" : "저장된 맞춤 조건에 맞는 공고를 매일 오전 8시 30분(한국 시간)에 이메일로 모아 보내요. 발송 서비스가 운영 중일 때 적용돼요."} checked={matched} disabled={busy || !loaded} onChange={v => void changeMatched(v)} />
    <PreferenceRow preview={preview} title="입찰공고 상세 알림" detail={preview ? "마감 직전 공고부터 바뀐 내용까지,놓치지 않게 실시간으로 알려드릴게요!" : "상세 알림 수신 설정은 준비 중이에요. 현재 관심 공고의 정정·재공고·마감·결과 소식은 메이트 알림에서 확인할 수 있어요."} disabled={!preview} checked={detail} onChange={v => localChange(setDetail, v)} />
    <div className="mb-4 mt-4 border-t border-grayscale-200" />
    <PreferenceRow titleWidth={compactNightTitle ? 167 : 188} preview={preview} title="실시간 알림 야간 수신 동의" detail={preview ? "야간 수신 미동의시 오후 9시 ~ 오전 9시 사이엔 실시간 알림이 발송되지 않으며, 오전 9시 일괄 알림 드릴게요!" : "동의하지 않으면 오후 9시 ~ 오전 9시(한국 시간)에 생긴 알림을 오전 9시에 한 건씩 보여 드려요. 마감 알림은 시간에 맞춰 바로 보내요. 동의하면 미뤄 둔 알림도 바로 보여요."} disabled={!preview && (nightBusy || !nightLoaded)} checked={night} onChange={v => void changeNight(v)} />
    {nightMessage && !preview ? <p role="status" className="pt-2 text-sm text-grayscale-600">{nightMessage}{nightMessage.includes("불러오지") ? <button className="ml-2 text-primary-400" onClick={() => { setNightBusy(true); setNightAttempt(a => a + 1); }}>야간 설정 다시 시도</button> : null}</p> : null}
    {message && !preview ? <p role="status" className="pt-5 text-sm text-grayscale-600">{message}{message.includes("불러오지") ? <button className="ml-2 text-primary-400" onClick={() => { setBusy(true); setAttempt(a => a + 1); }}>다시 시도</button> : null}</p> : null}
  </div>;
}
function PreferenceRow({ title, detail, checked, onChange, disabled, preview, titleWidth = 188 }: { title: string; detail: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; preview: boolean; titleWidth?: number }) {
  const [open, setOpen] = useState(true);
  return <div className="py-4"><div className="flex h-[46px] items-center justify-between gap-5 pr-5"><button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="text-left"><span className="flex items-center gap-2 text-base font-bold leading-[22px] text-grayscale-900"><span style={{ width: titleWidth }}>{title}</span><DownArrowIcon className={`size-5 ${open ? "rotate-180" : ""}`} /></span><span className="mt-1 block text-sm font-medium leading-5 text-grayscale-600">{preview ? "2022-00-00 00:00:00" : "알림 수신 설정"}</span></button><Switch wide label={title} checked={checked} disabled={disabled} onChange={onChange} /></div>{open ? <p className="relative mt-2 rounded-lg bg-grayscale-50 py-4 pl-9 pr-4 text-sm font-medium leading-5 text-grayscale-600"><span aria-hidden="true" className="absolute left-[25px] top-[25px] size-[3.5px] rounded-full bg-current" />{detail}</p> : null}</div>;
}
