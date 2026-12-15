'use client';

import { useEffect, useRef, useState } from "react";

import { CheckIcon, DownArrowIcon } from "@/components/icons";
import type { PublicBidListView } from "@/data/bids/contracts";

import { publicBidViewOptions } from "./bid-list-presentation";

type BidViewSelectorProps = {
  readonly value: PublicBidListView;
  readonly matched?: boolean;
  readonly onMatchedSelect?: () => void;
  readonly onValueChange: (view: PublicBidListView) => void;
};

export function BidViewSelector({ onValueChange, value, matched = false, onMatchedSelect }: BidViewSelectorProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const options = onMatchedSelect
    ? [...publicBidViewOptions, { value: "MATCHED" as const, label: "나를 위한 맞춤 입찰공고" }]
    : publicBidViewOptions;
  const current = matched ? "MATCHED" : value;
  const selected = options.find(option => option.value === current) ?? options[0];

  useEffect(() => {
    if (!open) return;
    function close(event: PointerEvent | FocusEvent) {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", close);
    document.addEventListener("focusin", close);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("focusin", close);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  return (
    <div className="relative inline-flex" ref={rootRef}>
      <button
        aria-expanded={open}
        className="flex min-h-[45px] items-center gap-2 text-left text-[#343a40] type-heading-1"
        onClick={() => setOpen((current) => !current)}
        type="button"
      >
        {selected.label}
        <DownArrowIcon aria-hidden className="size-8 shrink-0" focusable="false" />
      </button>
      {open && (
        <div className="absolute left-0 top-[calc(100%+12px)] z-30 w-[332px] max-w-[calc(100vw-76px)] rounded-lg border border-grayscale-200 bg-white p-[7px]">
          {options.map((option) => (
            <button
              aria-current={option.value === current ? "true" : undefined}
              className={`flex h-9 w-full items-center justify-between rounded-lg px-2 text-left type-body-7 ${option.value === current ? "bg-primary-100 text-primary-400" : "text-grayscale-700 hover:bg-grayscale-50"}`}
              key={option.value}
              onClick={() => {
                setOpen(false);
                if (option.value === "MATCHED") onMatchedSelect?.();
                else onValueChange(option.value);
              }}
              type="button"
            >
              <span className="translate-y-px">{option.label}</span>
              {option.value === current && <CheckIcon aria-hidden className="size-4" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
