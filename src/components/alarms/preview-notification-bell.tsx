"use client";
import Image from "@/components/ui/figma-image";
import Link from "@/components/ui/fixture-link";
import { RightArrowIcon } from "@/components/icons";
import { NotificationPopoverEmpty } from "./notification-popover-empty";
import { useEffect, useRef, useState } from "react";
import { notificationFrames, notificationPopoverFrames } from "@/data/reference-preview/figma-coverage";
import { figmaPopoverNotifications } from "@/data/reference-preview/figma-notifications";

export function PreviewNotificationBell({ frameId }: { frameId?: string }) {
  const [open, setOpen] = useState(!!frameId && notificationPopoverFrames.includes(frameId));
  const [read, setRead] = useState<number[]>(frameId === "2855:113245" ? [1, 3, 4] : frameId === "2855:112837" ? [3] : []);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const signedOut = frameId === "2855:113653";
  const empty = frameId === "2853:109292";
  // The exported popover frames retain the GNB dot even for guest/all-read.
  const unread = frameId && notificationPopoverFrames.includes(frameId)
    ? !empty
    : (!frameId || notificationFrames.slice(0, 5).includes(frameId)) && read.length < 3 && frameId !== "2304:89973";
  useEffect(() => {
    if (!open) return;
    const pointer = (event: PointerEvent) => { if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false); };
    const keyboard = (event: KeyboardEvent) => { if (event.key === "Escape") { setOpen(false); trigger.current?.focus(); } };
    document.addEventListener("pointerdown", pointer); document.addEventListener("keydown", keyboard);
    return () => { document.removeEventListener("pointerdown", pointer); document.removeEventListener("keydown", keyboard); };
  }, [open]);
  return <div ref={root} className="relative"><button ref={trigger} aria-label="알림 확인" aria-expanded={open} onClick={() => setOpen(!open)} className="relative grid size-8 place-items-center"><Image unoptimized loading="eager" src="/icon/24dp/alarm.svg" width={32} height={32} alt="" />{unread ? <span className="absolute right-[3px] top-[2px] size-1 rounded-full bg-primary-400" /> : null}</button>
    {open ? <section aria-label="최근 알림" className={`absolute top-[54px] z-40 flex h-[711px] w-[480px] max-w-[calc(100vw-32px)] flex-col rounded-2xl bg-white p-6 shadow-[0_0_12px_#f1f3f5] ring-1 ring-inset ring-grayscale-200 ${signedOut ? "right-0" : "right-0"}`}>
      <div className="flex h-[25px] shrink-0 items-center justify-between"><h2 className="text-lg font-bold leading-[25px] text-[#2e3338]">알림</h2>{!signedOut ? <Link href="/preview/my/settings/notifications" aria-label="알림 설정"><Image unoptimized loading="eager" src="/icon/24dp/setting.svg" width={24} height={24} alt="" /></Link> : null}</div>
      {empty || signedOut ? <div className="mb-[62px] mt-4 min-h-0 flex-1"><NotificationPopoverEmpty signedOut={signedOut} loginHref="/preview/auth/signup" /></div> : <><ul className="mt-4 flex-1">{figmaPopoverNotifications.map((notice, index) => <li key={notice.id}><button onClick={() => setRead([...new Set([...read, notice.id])])} className={`block h-28 w-full rounded-2xl px-4 py-[22px] text-left ${index % 2 === 0 ? "bg-grayscale-50" : "bg-white"}`}><div className="flex items-center gap-2"><Image unoptimized loading="eager" src={`/icon/24dp/${notice.icon}.svg`} width={20} height={20} alt="" /><h3 className="text-sm font-bold leading-5 text-[#222529]">{notice.title}</h3><time className="ml-auto min-w-[63px] text-right text-xs font-normal leading-[17px] text-grayscale-600">2026.05.24</time><span className="grid size-4 place-items-center">{!read.includes(notice.id) ? <i className="size-[5px] rounded-full bg-primary-400" /> : null}</span></div><p className="mt-2 line-clamp-2 max-w-[376px] whitespace-pre-wrap text-sm font-medium leading-5 text-grayscale-600">{notice.body}</p></button></li>)}</ul><Link href="/preview/alarms" onClick={() => setOpen(false)} className="flex h-[38px] items-center justify-center gap-1 text-base font-semibold leading-[22px] text-grayscale-600"><span className="min-w-[119px]">모든 알림 확인하기</span><RightArrowIcon className="size-4" /></Link></>}
    </section> : null}
  </div>;
}
