"use client";

import type { ReactNode } from "react";
import Image from "@/components/ui/figma-image";
import { ReferenceDialog } from "@/components/ui/reference-dialog";

export function BidDeadlineCountdown({ seconds }: { seconds: number }) {
  const days = Math.floor(seconds / 86400);
  const time = [Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60]
    .map(value => String(value).padStart(2, "0"));
  return <span className="flex items-center gap-4 whitespace-nowrap">
    <span className="flex gap-0.5"><span className="w-[19px]">D-</span><span className="min-w-[11px]">{days}</span></span>
    <span className="flex items-center gap-2">{time.map((value, index) => <span key={index} className="contents">{index > 0 ? <span>:</span> : null}<span>{value}</span></span>)}</span>
  </span>;
}

/** Shared Figma presentation; callers own authentication, real API state and fixture state. */
export function BidAlertPrompt({ signedOut, active, countdown, children }: { signedOut: boolean; active: boolean; countdown: ReactNode; children: ReactNode }) {
  return <>
    <Image unoptimized src={`/icon/24dp/${signedOut ? "lock" : active ? "calendar_alarm" : "alarm_color"}.svg`} width={80} height={80} className="mx-auto" alt="" />
    <p className={`mx-auto mt-4 max-w-full whitespace-pre-line text-center text-lg font-bold leading-[25px] text-[#343a40] ${signedOut ? "w-[283px]" : "w-[250px]"}`}>{signedOut ? "우리 회사에 딱 맞는 입찰공고,\n로그인하고 실시간 알림으로 받아보세요!" : active ? "이 입찰공고의 알림을 받고 있어요!" : "현재 보는 입찰공고를\n놓치지 않도록 알림을 켜둘까요?"}</p>
    <div className="mt-[25px] flex h-14 items-center justify-between rounded-lg bg-grayscale-50 px-4 text-base font-bold leading-[22px] text-[#343a40]">
      <span className="flex items-center gap-2"><Image unoptimized src="/icon/24dp/clock_pri.svg" width={24} height={24} alt="" /><span className="min-w-14">입찰마감</span></span>{countdown}
    </div>
    {children}
  </>;
}

export function BidAlertSettingsDialog({ value, unchanged, busy = false, error, onChange, onClose, onSave, offsetY = 0, active = false }: {
  value: boolean; unchanged: boolean; busy?: boolean; error?: string; active?: boolean; offsetY?: number;
  onChange: (value: boolean) => void; onClose: () => void; onSave: () => void;
}) {
  return <ReferenceDialog variant="form" offsetY={offsetY} title={"이 입찰공고 놓치는 일 없게,\n메이트가 미리 알려드릴게요!"} onClose={onClose} footer={<>
    <button className="bg-grayscale-50 text-grayscale-600 disabled:opacity-40" disabled={busy} onClick={onClose}>다음에 하기</button>
    <button className="bg-primary-400 text-white disabled:opacity-40" disabled={busy || unchanged} onClick={onSave}>{busy ? "변경 중…" : "알림 설정하기"}</button>
  </>}>
    <div className="flex h-6 items-start justify-between text-base font-bold leading-[22px]"><span>입찰공고 알림 받기</span><button type="button" role="switch" aria-label="입찰공고 알림 받기" aria-checked={value} disabled={busy} onClick={() => onChange(!value)} className={`relative h-6 w-12 rounded-full disabled:opacity-40 ${value ? "bg-primary-400" : "bg-grayscale-100"}`}><span className={`absolute top-0.5 size-5 rounded-full bg-white shadow-sm ${value ? "right-0.5" : "left-0.5"}`} /></button></div>
    <div className="mt-4 grid h-14 grid-cols-3 items-center gap-4 rounded-xl bg-grayscale-50 px-4">{[["fix", "정정"], ["siren", "마감"], ["gold_trophy", "개찰 완료"]].map(([icon, label]) => <span key={label} className="flex items-center justify-center gap-1 text-base font-semibold leading-[22px]"><Image unoptimized src={icon === "siren" ? "/icon/24dp/siren.svg" : `/icon/figma/bid-alert-${icon}.png`} width={24} height={24} alt="" />{label}</span>)}</div>
    <ul className="mt-2 text-sm font-medium leading-5 text-grayscale-600">{[
      "알림이 오지 않는다면 마이페이지 > 알림 설정을 확인해주세요.",
      active || value ? "나의 알림에서 모든 알림을 관리할 수 있어요." : "나의 알림에서 모든 알림 관리가 가능합니다.",
    ].map(text => <li key={text} className="relative pl-5 before:absolute before:left-2 before:top-[8.5px] before:size-[3px] before:rounded-full before:bg-current">{text}</li>)}</ul>
    {error ? <p role="alert" className="mt-3 text-sm text-danger">{error}</p> : null}
  </ReferenceDialog>;
}
