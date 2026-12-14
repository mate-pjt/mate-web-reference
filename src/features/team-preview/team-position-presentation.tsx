"use client";

import type { ReactNode } from "react";
import Image from "@/components/ui/figma-image";
import { TextInput } from "@/components/ui/input";

export function PositionForm({ value, onChange, onSubmit, label = "직급 추가", pending = false }: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  label?: string;
  pending?: boolean;
}) {
  return <div className="space-y-4 rounded-2xl bg-white p-6">
    <form className="flex gap-2" onSubmit={event => { event.preventDefault(); onSubmit(); }}>
      <TextInput aria-label="직급 이름" className="min-w-0 flex-1" disabled={pending} maxLength={30}
        onValueChange={onChange} placeholder="추가할 직급 이름을 입력해 주세요." value={value} />
      <button type="submit" disabled={!value.trim() || pending}
        className="h-12 min-w-24 shrink-0 rounded-xl bg-primary-400 px-[18px] text-base font-semibold leading-[22px] text-white disabled:cursor-not-allowed">
        {label}
      </button>
    </form>
    <div className="flex items-center gap-1 rounded-xl bg-primary-50 p-5 text-base font-semibold leading-[22px] text-primary-400">
      <Image src="/icon/24dp/exclamation.svg" width={20} height={20} alt="" />
      대표자 직급은 수정할 수 없으며, 일반 직급은 사용 중인 구성원의 직급을 먼저 바꾼 뒤 삭제할 수 있어요.
    </div>
  </div>;
}

export function PositionRow({ name, system, pending = false, deleting = false, onRename, onDelete, children }: {
  name: ReactNode;
  system: boolean;
  pending?: boolean;
  deleting?: boolean;
  onRename: () => void;
  onDelete: () => void;
  children?: ReactNode;
}) {
  return <div className="group/position flex min-h-[78px] flex-wrap items-center gap-2 rounded-lg bg-white pr-4 pl-6 text-base font-medium leading-[22px] text-grayscale-700">
    {typeof name === "string" ? <strong className="w-[100px] break-all">{name}</strong> : name}
    <span className={`flex h-7 w-20 items-center justify-center rounded-md bg-primary-50 text-sm font-semibold leading-5 text-primary-400 ${system ? "group-only/position:w-[68px]" : ""}`}>
      {system ? "기본 설정" : "사용자 지정"}
    </span>
    <div className="ml-auto flex gap-2">
      {children ?? <>
        <button type="button" disabled={system || pending} onClick={onRename}
          className="min-w-[88px] rounded-lg bg-primary-50 px-4 py-2 font-semibold text-primary-400 disabled:opacity-40">이름변경</button>
        <button type="button" disabled={system || pending} onClick={onDelete}
          className="min-w-[60px] rounded-lg bg-danger-surface px-4 py-2 font-semibold text-danger-emphasis disabled:opacity-40">{deleting ? "삭제 중" : "삭제"}</button>
      </>}
    </div>
  </div>;
}
