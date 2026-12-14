"use client";
import { useEffect, useRef, useState } from "react";
import { DownArrowIcon } from "@/components/icons";
import { Switch } from "@/components/ui/reference-controls";
import {
  getMatchedEmailSetting, getNotificationSetting, setDetailAlertsEnabled,
  setMatchedEmailSetting, setNightAlertsEnabled, type MatchedEmailSetting, type NotificationSetting,
} from "@/data/bid-alerts/client";
import { useAuthSession } from "@/features/auth/session/auth-session-provider";

const detailAlertScope = "알림을 켠 공고에만 적용돼요.";

type SettingState<T> =
  | { status: "loading" | "failed"; value?: T }
  | { status: "ready" | "saving"; value: T; message?: string };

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
  const [matched, setMatched] = useState<SettingState<MatchedEmailSetting>>(preview
    ? { status: "ready", value: { enabled: true, changedAt: null } }
    : { status: "loading" });
  const [alerts, setAlerts] = useState<SettingState<NotificationSetting>>(preview
    ? { status: "ready", value: { detailAlertsEnabled: true, nightAlertsEnabled: true, detailAlertsChangedAt: null, nightAlertsChangedAt: null } }
    : { status: "loading" });
  useEffect(() => {
    if (matched.status !== "loading" || !latestAuthentication.current) return;
    let active = true;
    void getMatchedEmailSetting(latestAuthentication.current.accessToken)
      .then(value => { if (active) setMatched({ status: "ready", value }); })
      .catch(() => { if (active) setMatched(previous => ({ status: "failed", value: previous.value })); });
    return () => { active = false; };
  }, [matched.status]);
  useEffect(() => {
    if (alerts.status !== "loading" || !latestAuthentication.current) return;
    let active = true;
    void getNotificationSetting(latestAuthentication.current.accessToken)
      .then(value => { if (active) setAlerts({ status: "ready", value }); })
      .catch(() => { if (active) setAlerts(previous => ({ status: "failed", value: previous.value })); });
    return () => { active = false; };
  }, [alerts.status]);

  async function changeAlerts(field: "detailAlertsEnabled" | "nightAlertsEnabled", enabled: boolean) {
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
        ? (value.detailAlertsEnabled ? `입찰공고 상세 알림을 켰어요. ${detailAlertScope}` : "입찰공고 상세 알림을 껐어요.")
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
    if (matched.status !== "ready") return;
    if (preview) { setMatched({ status: "ready", value: { ...matched.value, enabled } }); return; }
    if (!authentication) return;
    setMatched({ status: "saving", value: matched.value });
    try {
      const value = await setMatchedEmailSetting(authentication.accessToken, enabled);
      if (active.current) setMatched({ status: "ready", value, message: "맞춤 공고 이메일 수신 설정을 저장했어요." });
    } catch {
      if (!active.current) return;
      try {
        const value = await getMatchedEmailSetting(authentication.accessToken);
        if (!active.current) return;
        const message = value.enabled === enabled
          ? "저장 응답을 받지 못해 현재 설정을 다시 불러왔어요."
          : "설정을 저장하지 못했어요. 다시 시도해 주세요.";
        setMatched({ status: "ready", value, message });
      } catch {
        if (active.current) setMatched({ status: "failed", value: matched.value });
      }
    }
  }
  return <div className="mt-6">
    <PreferenceRow
      preview={preview} title="나에게 맞는 입찰공고 알림"
      detail={preview ? "우리 회사에 딱 맞는 공고를 찾아 실시간으로 알려드려요!" : "저장한 맞춤 조건에 맞는 공고를 매일 오전 8시 30분(한국 시간)에 이메일로 모아 보내요. 발송 서비스가 운영 중일 때 적용돼요."}
      changedAt={matched.value?.changedAt} checked={matched.value?.enabled ?? false} disabled={matched.status !== "ready"} onChange={v => void changeMatched(v)}
    />
    <PreferenceRow
      preview={preview} title="입찰공고 상세 알림"
      detail="마감 직전 공고부터 바뀐 내용까지,놓치지 않게 실시간으로 알려드릴게요!"
      switchDescription={preview ? undefined : detailAlertScope}
      changedAt={alerts.value?.detailAlertsChangedAt}
      checked={alerts.value?.detailAlertsEnabled ?? false} disabled={alerts.status !== "ready"}
      onChange={v => void changeAlerts("detailAlertsEnabled", v)}
    />
    <div className="mb-4 mt-4 border-t border-grayscale-200" />
    <PreferenceRow
      titleWidth={compactNightTitle ? 167 : 188} preview={preview} title="실시간 알림 야간 수신 동의"
      detail={preview ? "야간 수신 미동의시 오후 9시 ~ 오전 9시 사이엔 실시간 알림이 발송되지 않으며, 오전 9시 일괄 알림드릴게요!" : "야간 수신에 동의하지 않으면 오후 9시부터 오전 9시까지(한국 시간) 쌓인 알림을 오전 9시에 모아서 한 건씩 보여 드려요. 마감 알림은 예정된 시각에 바로 보내요."}
      changedAt={alerts.value?.nightAlertsChangedAt}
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
    {matched.status === "failed" && <p role="alert" className="pt-5 text-sm text-grayscale-600">
      {matched.value ? "저장 결과를 확인하지 못했어요. 마지막으로 확인한 맞춤 공고 설정을 표시하고 있어요." : "맞춤 공고 알림 설정을 불러오지 못했어요."}
      <button type="button" className="ml-2 text-primary-400" onClick={() => setMatched({ status: "loading", value: matched.value })}>다시 시도</button>
    </p>}
    {matched.status === "ready" && matched.message && <p role="status" className="pt-5 text-sm text-grayscale-600">{matched.message}</p>}
  </div>;
}

const koreaTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
});

function ChangedAt({ value }: { value?: string | null }) {
  if (!value) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  const parts = Object.fromEntries(koreaTime.formatToParts(date).map(part => [part.type, part.value]));
  return <time dateTime={value}>{`${parts.year}.${parts.month}.${parts.day} ${parts.hour}:${parts.minute}:${parts.second}`}</time>;
}

function PreferenceRow({ title, detail, switchDescription, checked, onChange, disabled, preview, changedAt, titleWidth = 188 }: {
  title: string; detail: string; switchDescription?: string; checked: boolean; onChange: (v: boolean) => void;
  disabled?: boolean; preview: boolean; changedAt?: string | null; titleWidth?: number;
}) {
  const [open, setOpen] = useState(true);
  return <div className="py-4">
    <div className="flex min-h-[46px] items-center justify-between gap-2 sm:gap-5 sm:pr-5">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="min-w-0 text-left">
        <span className="flex items-center gap-2 text-base font-bold leading-[22px] text-[#343a40]">
          <span className="relative top-px min-w-0 break-keep text-balance" style={{ width: titleWidth }}>{title}</span>
          <DownArrowIcon className={`relative -top-px size-5 shrink-0 ${open ? "rotate-180" : ""}`} />
        </span>
        <span className="mt-1 block min-h-5 text-sm font-medium leading-5 text-grayscale-600">{preview ? "2022.00.00 00:00:00" : <ChangedAt value={changedAt} />}</span>
      </button>
      <Switch wide label={title} description={switchDescription} checked={checked} disabled={disabled} onChange={onChange} />
    </div>
    {open ? <p className="relative mt-2 rounded-lg bg-grayscale-50 py-4 pl-9 pr-4 text-sm font-medium leading-5 text-grayscale-600"><span aria-hidden="true" className="absolute left-[25px] top-[25px] size-[3.5px] rounded-full bg-current" />{detail}</p> : null}
  </div>;
}
