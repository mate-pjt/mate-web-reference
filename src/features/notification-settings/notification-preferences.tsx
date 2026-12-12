"use client";
import { useEffect, useRef, useState } from "react";
import { DownArrowIcon } from "@/components/icons";
import { Switch } from "@/components/ui/reference-controls";
import {
  getMatchedEmailSetting, getNotificationSetting, setDetailAlertsEnabled,
  setMatchedEmailSetting, setNightAlertsEnabled, type NotificationSetting,
} from "@/data/bid-alerts/client";
import { useAuthSession } from "@/features/auth/session/auth-session-provider";

type AlertSettings =
  | { status: "loading" | "failed"; value?: NotificationSetting }
  | { status: "ready" | "saving"; value: NotificationSetting; message?: string };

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
  const [alerts, setAlerts] = useState<AlertSettings>(preview
    ? { status: "ready", value: { detailAlertsEnabled: true, nightAlertsEnabled: true } }
    : { status: "loading" });
  const [busy, setBusy] = useState(!preview);
  const [message, setMessage] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (preview || !latestAuthentication.current) return;
    let active = true;
    void getMatchedEmailSetting(latestAuthentication.current.accessToken).then(result => { if (active) { setMatched(result.enabled); setLoaded(true); setMessage(""); } }).catch(() => { if (active) setMessage("맞춤 공고 알림 설정을 불러오지 못했어요."); }).finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [preview, attempt]);
  useEffect(() => {
    if (alerts.status !== "loading" || !latestAuthentication.current) return;
    let active = true;
    void getNotificationSetting(latestAuthentication.current.accessToken)
      .then(value => { if (active) setAlerts({ status: "ready", value }); })
      .catch(() => { if (active) setAlerts(previous => ({ status: "failed", value: previous.value })); });
    return () => { active = false; };
  }, [alerts.status]);

  async function changeAlerts(field: keyof NotificationSetting, enabled: boolean) {
    if (alerts.status !== "ready") return;
    if (preview) {
      setAlerts({ status: "ready", value: { ...alerts.value, [field]: enabled } });
      return;
    }
    if (!authentication) return;

    // 상세와 야간 설정은 같은 응답으로 갱신한다. 한 항목을 저장하는 동안 두 스위치를 잠근다.
    setAlerts({ status: "saving", value: alerts.value });
    const isDetail = field === "detailAlertsEnabled";
    const save = isDetail ? setDetailAlertsEnabled : setNightAlertsEnabled;
    try {
      const value = await save(authentication.accessToken, enabled);
      if (!active.current) return;
      const message = isDetail
        ? (value.detailAlertsEnabled ? "입찰공고 상세 알림을 켰어요." : "입찰공고 상세 알림을 껐어요.")
        : value.nightAlertsEnabled
          ? "야간 수신에 동의했어요. 미뤄 둔 알림도 지금 알림 목록에서 볼 수 있어요."
          : "야간 수신 동의를 해제했어요. 마감 알림을 제외한 야간 알림은 오전 9시에 보여 드려요.";
      setAlerts({ status: "ready", value, message });
    } catch {
      if (!active.current) return;
      // 저장 응답이 유실됐을 수 있으므로 현재 선택을 다시 읽는다.
      try {
        const value = await getNotificationSetting(authentication.accessToken);
        if (!active.current) return;
        const message = value[field] === enabled
          ? "저장 응답을 받지 못해 현재 설정을 다시 불러왔어요."
          : `${isDetail ? "상세 알림" : "야간 수신"} 설정을 저장하지 못했어요. 다시 시도해 주세요.`;
        setAlerts({ status: "ready", value, message });
      } catch {
        if (active.current) setAlerts({ status: "failed", value: alerts.value });
      }
    }
  }

  async function changeMatched(enabled: boolean) {
    if (preview) { setMatched(enabled); return; }
    if (!authentication || busy) return;
    setBusy(true);
    try { const result = await setMatchedEmailSetting(authentication.accessToken, enabled); if (!active.current) return; setMatched(result.enabled); setMessage("맞춤 공고 이메일 수신 설정을 저장했어요."); }
    catch { if (active.current) setMessage("설정을 저장하지 못했어요. 다시 시도해 주세요."); }
    finally { if (active.current) setBusy(false); }
  }
  return <div className="mt-6">
    <PreferenceRow
      preview={preview} title="나에게 맞는 입찰공고 알림"
      detail={preview ? "우리 회사에 딱 맞는 공고를 찾아 실시간으로 알려드려요!" : "저장한 맞춤 조건에 맞는 공고를 매일 오전 8시 30분(한국 시간)에 이메일로 모아 보내요. 발송 서비스가 운영 중일 때 적용돼요."}
      checked={matched} disabled={busy || !loaded} onChange={v => void changeMatched(v)}
    />
    <PreferenceRow
      preview={preview} title="입찰공고 상세 알림"
      detail={preview ? "마감 직전 공고부터 바뀐 내용까지,놓치지 않게 실시간으로 알려드릴게요!" : "알림을 켠 공고의 정정, 재공고, 마감 임박, 입찰 결과를 메이트 알림으로 알려 드려요."}
      checked={alerts.value?.detailAlertsEnabled ?? false} disabled={alerts.status !== "ready"}
      onChange={v => void changeAlerts("detailAlertsEnabled", v)}
    />
    <div className="mb-4 mt-4 border-t border-grayscale-200" />
    <PreferenceRow
      titleWidth={compactNightTitle ? 167 : 188} preview={preview} title="실시간 알림 야간 수신 동의"
      detail={preview ? "야간 수신 미동의시 오후 9시 ~ 오전 9시 사이엔 실시간 알림이 발송되지 않으며, 오전 9시 일괄 알림 드릴게요!" : "야간 수신에 동의하지 않으면 오후 9시부터 오전 9시까지(한국 시간) 쌓인 알림을 오전 9시에 모아서 한 건씩 보여 드려요. 마감 알림은 예정된 시각에 바로 보내요."}
      checked={alerts.value?.nightAlertsEnabled ?? false} disabled={alerts.status !== "ready"}
      onChange={v => void changeAlerts("nightAlertsEnabled", v)}
    />
    {alerts.status === "failed" && <p role="alert" className="pt-2 text-sm text-grayscale-600">
      {alerts.value
        ? "저장 결과를 확인하지 못했어요. 마지막으로 확인한 설정을 표시하고 있어요."
        : "상세·야간 알림 설정을 불러오지 못했어요."}
      <button type="button" className="ml-2 text-primary-400" onClick={() => setAlerts({ status: "loading", value: alerts.value })}>알림 설정 다시 시도</button>
    </p>}
    {alerts.status === "ready" && alerts.message && <p role="status" className="pt-2 text-sm text-grayscale-600">{alerts.message}</p>}
    {message && !preview ? <p role="status" className="pt-5 text-sm text-grayscale-600">{message}{message.includes("불러오지") ? <button className="ml-2 text-primary-400" onClick={() => { setBusy(true); setAttempt(a => a + 1); }}>다시 시도</button> : null}</p> : null}
  </div>;
}
function PreferenceRow({ title, detail, checked, onChange, disabled, preview, titleWidth = 188 }: { title: string; detail: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; preview: boolean; titleWidth?: number }) {
  const [open, setOpen] = useState(true);
  return <div className="py-4"><div className="flex h-[46px] items-center justify-between gap-5 pr-5"><button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="text-left"><span className="flex items-center gap-2 text-base font-bold leading-[22px] text-[#343a40]"><span className="relative top-px" style={{ width: titleWidth }}>{title}</span><DownArrowIcon className={`relative -top-px size-5 ${open ? "rotate-180" : ""}`} /></span><span className="mt-1 block text-sm font-medium leading-5 text-grayscale-600">{preview ? "2022.00.00 00:00:00" : "알림 수신 설정"}</span></button><Switch wide label={title} checked={checked} disabled={disabled} onChange={onChange} /></div>{open ? <p className="relative mt-2 rounded-lg bg-grayscale-50 py-4 pl-9 pr-4 text-sm font-medium leading-5 text-grayscale-600"><span aria-hidden="true" className="absolute left-[25px] top-[25px] size-[3.5px] rounded-full bg-current" />{detail}</p> : null}</div>;
}
