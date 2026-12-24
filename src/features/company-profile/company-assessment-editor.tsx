"use client";

import { useState, type ReactNode } from "react";
import type { CapabilityWrite } from "@/data/company-profile/api-types";
import { amountInputLabel } from "@/data/company-profile/money";
import { EditorCard } from "./company-basic-information-editor";

const increments = [
  ["+1천 만원", 10000000],
  ["+1억", 100000000],
  ["+10억", 1000000000],
] as const;

export function EditorChoice({ children, selected, onSelect, small, disabled }: {
  children: ReactNode; selected: boolean; onSelect: () => void; small?: boolean; disabled?: boolean;
}) {
  return <button type="button" aria-pressed={selected} onClick={onSelect} disabled={disabled}
    className={`${small ? "min-h-12" : "min-h-14"} rounded-[14px] border px-2 text-base font-semibold leading-[22px] disabled:opacity-40 ${selected ? "border-primary-400 text-primary-400" : "border-grayscale-200"}`}>
    {children}
  </button>;
}

export function AssessmentEditor({ label, value, originalAmount, onChange, action }: {
  label?: string; value: CapabilityWrite; originalAmount?: string;
  onChange: (value: CapabilityWrite) => void; action?: ReactNode;
}) {
  const [mode, setMode] = useState<"entry" | "retain">("entry");
  const creating = originalAmount === undefined;
  const amount = mode === "retain" ? "" : value.amountKrw;
  const formatted = amount && BigInt(amount).toLocaleString("ko-KR");
  const amountTitle = "가장 최근 시공능력평가액이 얼마인가요 ?";
  const licenseTitle = "우리 회사가 대표 면허를 가지고 있나요?";
  function changeAmount(amountKrw: string) {
    setMode("entry");
    onChange({ ...value, amountKrw, representativeLicense: creating && !amountKrw ? null : value.representativeLicense });
  }
  // 기존 평가의 금액은 필수다. 모름을 선택하면 입력 전의 금액을 유지한다.
  function retain() {
    setMode("retain");
    onChange({ ...value, amountKrw: originalAmount ?? "", representativeLicense: creating ? null : value.representativeLicense });
  }
  return <>
    <EditorCard title={label ? `${label} · ${amountTitle}` : amountTitle} action={action}>
      <div>
        <label className="flex h-14 items-center justify-end gap-2 rounded-xl border border-grayscale-200 px-[15px] text-lg font-medium leading-[25px] focus-within:border-primary-400">
          <span className="relative min-w-0 flex-1 text-right">
            <input aria-label={label ? `${label} 시공능력평가액` : "시공능력평가액"} value={amount}
              required={!creating && mode === "entry"} maxLength={20} inputMode="numeric" pattern="[0-9]+"
              className="peer w-full text-right text-transparent outline-none focus:text-grayscale-700" onChange={e => changeAmount(e.target.value.replace(/\D/g, ""))} />
            <span aria-hidden className="pointer-events-none absolute inset-0 truncate peer-focus:hidden">{formatted}</span>
          </span>원
        </label>
        <p className="mt-2 min-h-[22px] text-right font-semibold leading-[22px] text-primary-400">
          {amount ? amountInputLabel(amount, { compactMan: true }) : mode === "retain" ? creating ? "평가액을 등록하지 않아요." : "기존에 저장된 평가액을 유지해요." : ""}
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {increments.map(([text, step]) => {
            const result = (BigInt(amount || "0") + BigInt(step)).toString();
            return <button key={text} type="button" disabled={result.length > 20} onClick={() => changeAmount(result)}
              className="h-[38px] rounded-lg bg-grayscale-50 px-4 font-semibold leading-[22px] disabled:opacity-40">{text}</button>;
          })}
          <button className="ml-auto px-3 py-2 text-sm font-medium leading-5 text-grayscale-600 underline underline-offset-2"
            type="button" aria-pressed={mode === "retain"} onClick={retain}>잘 모르겠어요!</button>
        </div>
      </div>
    </EditorCard>
    <EditorCard title={label ? `${label} · ${licenseTitle}` : licenseTitle}>
      <div className="grid grid-cols-2 gap-2">
        {[true, false].map(choice => <EditorChoice key={String(choice)} selected={value.representativeLicense === choice} disabled={creating && !amount}
          onSelect={() => onChange({ ...value, representativeLicense: choice })}>{choice ? "네, 있어요" : "아니요, 없어요"}</EditorChoice>)}
      </div>
      {creating && !amount && <p className="text-sm text-grayscale-600">평가액을 입력하면 대표 면허도 함께 등록할 수 있어요.</p>}
    </EditorCard>
  </>;
}
