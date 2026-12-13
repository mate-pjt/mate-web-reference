"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

import { CalendarIcon, LeftArrowIcon, RightArrowIcon } from "@/components/icons";

import { localDate } from "./signup-validation";

type BirthDateFieldProps = {
  readonly label: string;
  readonly autoComplete: string;
  readonly placeholder: string;
  readonly className: string;
  readonly min: string;
  readonly max: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
};

const weekdays = ["일", "월", "화", "수", "목", "금", "토"];

function focusInView(element: HTMLElement | null) {
  element?.focus({ preventScroll: true });
  element?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
}

export function BirthDateField({
  label, autoComplete, className, placeholder, min, max, value, onChange,
}: BirthDateFieldProps) {
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const activeDay = useRef<HTMLButtonElement>(null);
  const inputId = useId();
  const calendarId = useId();
  const [cursor, setCursor] = useState<Date | null>(null);
  const open = cursor !== null;

  useEffect(() => {
    if (cursor) focusInView(activeDay.current);
  }, [cursor]);

  function close() {
    setCursor(null);
    focusInView(input.current);
  }

  useEffect(() => {
    if (!open) return;
    function dismiss(event: Event) {
      if (event.target instanceof window.Node && !root.current?.contains(event.target)) setCursor(null);
    }
    function escape(event: globalThis.KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      close();
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    document.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
      document.removeEventListener("keydown", escape, true);
    };
  }, [open]);

  function move(date: Date) {
    const first = new Date(min + "T12:00:00");
    const last = new Date(max + "T12:00:00");
    if (Number.isNaN(date.getTime()) || date > last) setCursor(last);
    else setCursor(date < first ? first : date);
  }

  function toggle() {
    if (open) close();
    else move(new Date((value || max) + "T12:00:00"));
  }

  const year = cursor?.getFullYear() ?? 0;
  const month = (cursor?.getMonth() ?? 0) + 1;
  const monthLabel = `${year}년 ${month}월`;
  const first = new Date(year, month - 1, 1, 12);
  const last = new Date(year, month, 0, 12);

  function moveMonth(offset: number) {
    if (!cursor) return;
    const next = new Date(year, month + offset, 0, 12);
    next.setDate(Math.min(next.getDate(), cursor.getDate()));
    move(next);
  }

  function navigate(event: KeyboardEvent<HTMLButtonElement>) {
    if (!cursor) return;
    if (event.key === "PageUp" || event.key === "PageDown") {
      event.preventDefault();
      moveMonth((event.key === "PageUp" ? -1 : 1) * (event.shiftKey ? 12 : 1));
      return;
    }
    const offsets: Record<string, number> = {
      ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7,
      Home: -cursor.getDay(), End: 6 - cursor.getDay(),
    };
    const offset = offsets[event.key];
    if (offset === undefined) return;
    event.preventDefault();
    move(new Date(year, month - 1, cursor.getDate() + offset, 12));
  }

  return (
    <>
      <label htmlFor={inputId} className="mb-2 block text-base font-medium leading-[22px] text-grayscale-800">{label}(선택)</label>
      <div ref={root} className="relative">
        <div className={`relative flex items-center gap-2 focus-within:border-primary-400 ${className}`}>
          <span aria-hidden className={`min-w-0 flex-1 truncate ${value ? "" : "text-grayscale-500"}`}>
            {value ? value.replaceAll("-", ".") : placeholder}
          </span>
          <CalendarIcon aria-hidden className="size-5 shrink-0 text-grayscale-600" />
          <input
            id={inputId}
            ref={input}
            aria-label={label}
            aria-controls={open ? calendarId : undefined}
            aria-haspopup="dialog"
            type="date"
            min={min}
            max={max}
            autoComplete={autoComplete}
            value={value}
            className="absolute inset-0 size-full cursor-pointer opacity-0 [&::-webkit-calendar-picker-indicator]:hidden"
            onChange={event => onChange(event.target.value)}
            onClick={event => { event.preventDefault(); toggle(); }}
            onKeyDown={event => {
              if (event.key === "Enter" || event.key === " " || (event.altKey && event.key === "ArrowDown")) {
                event.preventDefault();
                toggle();
              }
            }}
          />
        </div>
        {cursor && (
          <div
            id={calendarId}
            role="dialog"
            aria-label={label + " 달력"}
            className="absolute inset-x-0 top-[calc(100%+10px)] z-10 min-h-[344px] rounded-lg border border-grayscale-200 bg-white p-[23px] text-center text-sm font-medium leading-5"
          >
            <div className="flex h-[22px] items-center justify-center gap-2">
              <button type="button" aria-label="이전 달" disabled={localDate(first) <= min} onClick={() => moveMonth(-1)}>
                <LeftArrowIcon aria-hidden className="size-5 text-grayscale-700" />
              </button>
              <span aria-live="polite" className="text-base font-bold leading-[22px] text-grayscale-800">{monthLabel}</span>
              <button type="button" aria-label="다음 달" disabled={localDate(last) >= max} onClick={() => moveMonth(1)}>
                <RightArrowIcon aria-hidden className="size-5 text-grayscale-500 hover:text-grayscale-700" />
              </button>
            </div>
            <div aria-hidden className="mt-4 grid grid-cols-[repeat(7,min(32px,14.28%))] justify-between text-grayscale-700">
              {weekdays.map(day => <span key={day} className="first:text-primary-400">{day}</span>)}
            </div>
            <div className="mt-[30px] grid grid-cols-[repeat(7,min(32px,14.28%))] justify-between gap-y-3">
              {Array.from({ length: last.getDate() }, (_, index) => {
                const day = index + 1;
                const iso = localDate(new Date(year, month - 1, day, 12));
                const selected = iso === value;
                const current = day === cursor.getDate();
                const sunday = (first.getDay() + index) % 7 === 0;
                return (
                  <button
                    key={iso}
                    type="button"
                    disabled={iso < min || iso > max}
                    aria-label={`${monthLabel} ${day}일`}
                    aria-pressed={selected}
                    tabIndex={current ? 0 : -1}
                    ref={current ? activeDay : undefined}
                    style={index === 0 ? { gridColumnStart: first.getDay() + 1 } : undefined}
                    className={`h-8 rounded-full focus-visible:outline-2 focus-visible:outline-primary-300 disabled:text-grayscale-400 ${selected
                      ? "bg-primary-400 text-white"
                      : sunday ? "text-primary-400 enabled:hover:bg-primary-100" : "text-grayscale-600 enabled:hover:bg-primary-100"}`}
                    onKeyDown={navigate}
                    onClick={() => { onChange(iso); close(); }}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </>
  );
}
