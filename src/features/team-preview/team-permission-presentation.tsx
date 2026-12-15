"use client";
import { useId, useState, type ReactNode } from "react";
import { DownArrowIcon } from "@/components/icons";

export function TeamRoleChoices({ label = "부여할 역할", children }: { label?: string; children: ReactNode }) {
  return <div><p className="text-base font-medium leading-[22px] text-grayscale-800">{label}</p><div className="mt-2 grid grid-cols-3 gap-2">{children}</div></div>;
}
export const teamRoleChoiceClass = (selected: boolean) => `h-12 rounded-xl border bg-white text-base font-semibold leading-[22px] disabled:cursor-not-allowed ${selected ? "border-primary-400 text-primary-400" : "border-grayscale-200 text-grayscale-800"}`;

export function TeamPermissionGroup({ title, summary, expanded = false, onExpand, children }: { title: string; summary: string; expanded?: boolean; onExpand?: () => void; children: ReactNode }) {
  const [open, setOpen] = useState(expanded);
  const id = useId();
  return <section className="rounded-xl bg-grayscale-50 px-4 py-6">
    <button type="button" aria-expanded={open} aria-controls={id} onClick={() => { if (!open) onExpand?.(); setOpen(value => !value); }} className="flex min-h-6 w-full items-center gap-2 text-left">
      <span className="text-base font-bold leading-[22px] text-grayscale-800">{title}</span>
      <span className="text-sm font-semibold leading-5 text-primary-400">{summary}</span>
      <DownArrowIcon aria-hidden className={`ml-auto size-6 shrink-0 text-grayscale-600 ${open ? "rotate-180" : ""}`} />
    </button>
    <div id={id} hidden={!open} className="mt-4 grid grid-cols-2 gap-2">{children}</div>
  </section>;
}
