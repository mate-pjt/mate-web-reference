"use client";
import Image from "@/components/ui/figma-image";
import Link from "@/components/ui/fixture-link";
import { RightArrowIcon } from "@/components/icons";
import { NotificationPopoverEmpty } from "./notification-popover-empty";
import { useRouter } from "@/lib/fixture-aware-router";
import { useEffect, useRef, useState } from "react";
import { useAuthSession } from "@/features/auth/session/auth-session-provider";
import { useNotificationRealtime } from "@/features/notifications/notification-realtime-provider";
import { getMyNotifications, markMyNotificationRead } from "@/data/notifications/client";
import type { AccountNotificationResponse } from "@/data/notifications/api-types";
import { readReferenceNotificationItems } from "@/data/reference-preview/notifications";
import { formatNotificationDate, notificationActionPath, notificationIcon, resolveAlarmContent } from "./alarm-list-item";

type Props = { preview?: boolean; unreadCount: number | null | undefined };
export function NotificationBell(props: Props) {
  const { authentication } = useAuthSession();
  return <AccountNotificationBell key={props.preview ? "preview" : authentication?.account.id ?? "guest"} {...props} />;
}

function AccountNotificationBell({ preview = false, unreadCount }: Props) {
  const { authentication } = useAuthSession();
  const { resyncRevision, requestResync } = useNotificationRealtime();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [items, setItems] = useState<readonly AccountNotificationResponse[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [pendingId, setPendingId] = useState<number | null>(null);
  const [readFailure, setReadFailure] = useState<{ id: number; path: string } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const mounted = useRef(false);
  const token = authentication?.accessToken;
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    if (!open) return;
    let active = true;
    const request = preview ? Promise.resolve({ content: readReferenceNotificationItems() }) : token ? getMyNotifications(token, 0, 5) : Promise.resolve({ content: [] });
    void request.then(result => { if (active) { setItems(result.content); setError(""); } }).catch(() => { if (active) setError("알림을 불러오지 못했어요."); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [open, preview, token, attempt, resyncRevision]);
  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => { if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") { setOpen(false); trigger.current?.focus(); } };
    document.addEventListener("pointerdown", close); document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", escape); };
  }, [open]);

  async function readAndOpen(item: AccountNotificationResponse, path: string) {
    if (pendingId !== null || !token) return;
    setPendingId(item.notificationId);
    setReadFailure(null);
    try {
      const updated = await markMyNotificationRead(token, item.notificationId);
      if (!mounted.current) return;
      setItems(current => current.map(value => value.notificationId === item.notificationId ? updated : value));
      requestResync();
      setOpen(false);
      router.push(path);
    } catch {
      if (mounted.current) setReadFailure({ id: item.notificationId, path });
    } finally { if (mounted.current) setPendingId(null); }
  }
  const count = preview ? 4 : unreadCount;
  const href = preview ? "/preview/alarms" : "/alarms";
  return <div ref={root} className="relative">
    <button ref={trigger} type="button" aria-label={count ? `읽지 않은 알림 ${count}개` : "알림 확인"} aria-expanded={open} aria-controls="notification-popover" className="relative grid size-8 place-items-center" onClick={() => { setError(""); setReadFailure(null); setLoading(true); setOpen(!open); }}><Image src="/icon/24dp/alarm.svg" alt="" width={32} height={32} />{count ? <span aria-hidden className="absolute right-[3px] top-[2px] size-1 rounded-full bg-primary-400" /> : null}</button>
    {open ? <section id="notification-popover" aria-label="최근 알림" className="absolute right-0 top-[54px] z-40 flex h-[711px] max-h-[calc(100dvh-100px)] w-[480px] max-w-[calc(100vw-32px)] flex-col rounded-2xl bg-white p-6 shadow-[0_0_12px_#f1f3f5] ring-1 ring-inset ring-grayscale-200">
      <div className="flex h-[25px] shrink-0 items-center justify-between"><h2 className="text-lg font-bold leading-[25px] text-grayscale-800">알림</h2>{token || preview ? <Link href={preview ? "/preview/my/settings/notifications" : "/my/settings/notifications"} aria-label="알림 설정" onClick={() => setOpen(false)}><Image src="/icon/24dp/setting.svg" width={24} height={24} alt="" /></Link> : null}</div>
      {readFailure ? <div role="alert" className="mt-4 rounded-lg bg-danger-surface p-3 text-sm leading-5 text-danger">읽음 처리에 실패했어요. 알림을 다시 눌러 재시도해 주세요.<Link href={readFailure.path} onClick={() => setOpen(false)} className="mt-2 block underline">읽음 처리 없이 열기</Link></div> : null}
      <div className={`mt-4 min-h-0 flex-1 overflow-y-auto ${!items.length ? "mb-[62px]" : ""}`}>{loading ? <p role="status" className="p-8 text-center text-sm text-grayscale-500">알림을 불러오고 있어요.</p> : error ? <p role="alert" className="p-8 text-center text-sm">{error}<button type="button" className="ml-2 text-primary-400" onClick={() => { setLoading(true); setError(""); setAttempt(a => a + 1); }}>다시 시도</button></p> : !items.length ? <NotificationPopoverEmpty signedOut={!token && !preview} loginHref="/auth?returnTo=/alarms" /> : <ul>{items.map((item, index) => {
        const content = resolveAlarmContent(item);
        const destination = notificationActionPath(item) ?? "/alarms";
        const path = preview ? `/preview${destination}` : destination;
        return <li key={item.notificationId}><Link href={path} aria-busy={pendingId === item.notificationId} onClick={event => {
          if (!preview && token && !item.readAt && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && event.button === 0) { event.preventDefault(); void readAndOpen(item, path); }
          else setOpen(false);
        }} className={`block min-h-28 rounded-2xl px-4 py-[22px] ${index % 2 === 0 ? "bg-grayscale-50" : "bg-white"} hover:bg-grayscale-100`}><div className="flex items-center gap-2"><Image src={`/icon/24dp/${notificationIcon(item.type, content.label)}.svg`} width={20} height={20} alt="" /><h3 className="min-w-0 flex-1 text-sm font-bold leading-5 text-grayscale-900">{content.label}</h3><time dateTime={item.createdAt} className="min-w-[63px] shrink-0 text-right text-xs font-normal leading-[17px] text-grayscale-600">{formatNotificationDate(item.createdAt)}</time><span className="grid size-4 shrink-0 place-items-center">{!item.readAt ? <span className="size-[5px] rounded-full bg-primary-400" /> : null}</span></div><p className="mt-2 line-clamp-2 max-w-[376px] whitespace-pre-wrap text-sm font-medium leading-5 text-grayscale-600">{content.lines.join(" ")}</p></Link></li>;
      })}</ul>}</div>
      {items.length > 0 && !loading && !error ? <Link href={href} onClick={() => setOpen(false)} className="flex h-[38px] shrink-0 items-center justify-center gap-1 text-base font-semibold leading-[22px] text-grayscale-600"><span className="min-w-[119px]">모든 알림 확인하기</span><RightArrowIcon className="size-4" /></Link> : null}
    </section> : null}
  </div>;
}
