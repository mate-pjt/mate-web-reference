"use client";
import { AlarmEmpty } from "@/components/alarms/alarm-empty";
import Image from "@/components/ui/figma-image";
import Link from "@/components/ui/fixture-link";
import { useState } from "react";
import { FigmaPageHeading, FigmaToast, PageTopButton } from "@/components/ui/figma-page";
import { figmaNotifications } from "@/data/reference-preview/figma-notifications";
export { FigmaNotificationSettings as PreviewNotificationSettings } from "./figma-notification-settings";
export function PreviewNotifications({ frameId = "2304:29131" }: { frameId?: string }) {
  const [notices, setNotices] = useState(() => frameId === "2304:89973" ? [] : frameId === "2305:29539" ? figmaNotifications.slice(2) : figmaNotifications);
  const [hasDeleted, setHasDeleted] = useState(frameId === "2305:29539");
  const [editing, setEditing] = useState(["2304:88975", "2304:89462"].includes(frameId));
  const [selected, setSelected] = useState<number[]>(frameId === "2304:89462" ? [1, 2] : []);
  const [read, setRead] = useState<number[]>(frameId === "2304:89716" ? figmaNotifications.map(notice => notice.id) : []);
  const [message, setMessage] = useState(frameId === "2304:89973" ? "소식을 삭제했어요!" : frameId === "2305:29539" ? "선택한 소식을 삭제했어요!" : "");
  function removeSelected() {
    const remaining = notices.filter(n => !selected.includes(n.id));
    setNotices(remaining); setSelected([]); setEditing(false); setHasDeleted(true);
    setMessage(remaining.length ? "선택한 소식을 삭제했어요!" : "소식을 삭제했어요!");
  }
  return <>
    {notices.length ? <section className="mx-auto w-[calc(100%-40px)] max-w-[1180px] pb-16 pt-[30px] min-[1600px]:-translate-x-[6px]" data-figma-screen={frameId}>
      <FigmaPageHeading title="메이트가 사장님의 소식을 가져왔어요!" description="메이트의 소식, 입찰 소식 사장님의 모든 소식을 한 곳에서" />
      <div className="mb-6 mt-8 flex h-[38px] items-center justify-between">
        {editing ? <button onClick={() => setSelected(selected.length === notices.length ? [] : notices.map(n => n.id))} className="h-[38px] w-[88px] rounded-lg border border-grayscale-200 text-base font-semibold leading-[22px] text-grayscale-700">{selected.length === notices.length ? "전체해제" : "전체선택"}</button> : <span />}
        <div className="flex gap-2">{editing ? <><button onClick={removeSelected} disabled={!selected.length} className="h-[38px] w-[60px] rounded-lg bg-[#ffebee] text-base font-semibold leading-[22px] text-[#ee2f3f] disabled:opacity-40">삭제</button><button onClick={() => { setEditing(false); setSelected([]); }} className="h-[38px] w-[60px] rounded-lg bg-primary-400 text-base font-semibold leading-[22px] text-white">완료</button></> : <button onClick={() => { setEditing(true); setMessage(""); }} className="h-[38px] w-[60px] rounded-lg bg-grayscale-50 text-base font-semibold leading-[22px] text-grayscale-700">편집</button>}</div>
      </div>
      <ul>{notices.map((notice, index) => <li key={notice.id} className={`flex min-h-32 items-center rounded-2xl p-4 ${!editing && index % 2 === 0 && !hasDeleted ? "bg-grayscale-50" : "bg-white"}`}>
        {editing ? <div className="mr-4 flex w-10 shrink-0 justify-center"><button role="checkbox" aria-checked={selected.includes(notice.id)} aria-label={`${notice.title} ${notice.id} 선택`} onClick={() => setSelected(selected.includes(notice.id) ? selected.filter(id => id !== notice.id) : [...selected, notice.id])} className="grid size-10 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-primary"><Image alt="" aria-hidden width={40} height={40} src={`/icon/24dp/${selected.includes(notice.id) ? "check_circle" : "check_circle_unselected"}.svg`} /></button></div> : null}
        <Link href={notice.href} onClick={e => { e.preventDefault(); if (editing) setSelected(selected.includes(notice.id) ? selected.filter(id => id !== notice.id) : [...selected, notice.id]); else setRead([...read, notice.id]); }} className="block min-w-0 flex-1">
          <div className="flex items-center gap-2"><Image unoptimized loading="eager" src={`/icon/24dp/${notice.icon}.svg`} width={32} height={32} alt="" /><h2 className="text-lg font-bold leading-[25px] text-grayscale-800">{notice.title}</h2><time className="ml-auto min-w-[86px] text-right text-base font-medium leading-[22px] text-grayscale-600">2026.05.24</time><span className="ml-0 grid size-4 shrink-0 self-start place-items-center">{!editing && !read.includes(notice.id) ? <i className="size-[6.67px] rounded-full bg-primary-400" /> : null}</span></div>
          <p className="mt-2 whitespace-pre-line text-base font-medium leading-[22px] text-grayscale-600">{editing && notice.id < 3 ? notice.body.replace("R25BK01252718-000 ", "[R25BK01252718-000] ") : notice.body}</p>
        </Link>
      </li>)}</ul>
    </section> : <div data-figma-screen={frameId}><AlarmEmpty /></div>}
    {message ? <FigmaToast className="bg-[#212529]!">{message}</FigmaToast> : notices.length ? <PageTopButton /> : null}
  </>;
}
