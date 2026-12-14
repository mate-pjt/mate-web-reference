"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";

import { CalendarIcon, LeftArrowIcon, RightArrowIcon } from "@/components/icons";

type BidDateFieldProps = {
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly className: string;
  readonly iconSize: 16 | 20;
};

const weekdays = ["일", "월", "화", "수", "목", "금", "토"];

function monthEnd(date: Date, offset = 0) {
  const end = new Date(date);
  end.setMonth(date.getMonth() + offset + 1, 0);
  return end;
}

function twoDigits(value: number) {
  return String(value).padStart(2, "0");
}

function scrollNearest(element: HTMLElement | null) {
  element?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
}

export function BidDateField({ label, value, onChange, className, iconSize }: BidDateFieldProps) {
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const monthControls = useRef<HTMLDivElement>(null);
  const activeDay = useRef<HTMLButtonElement>(null);
  const dialogId = useId();
  const [cursor, setCursor] = useState<Date | null>(null);
  const open = cursor !== null;

  useLayoutEffect(() => {
    const calendar = dialog.current;
    const day = activeDay.current;
    if (!calendar || !day) return;

    const focusedMonthButton = () => monthControls.current?.querySelector<HTMLButtonElement>("button:enabled:focus");
    const position = () => {
      const viewport = document.documentElement;
      calendar.style.left = "";
      calendar.style.right = "";
      calendar.style.maxWidth = `${viewport.clientWidth - 16}px`;
      const { left, right, height } = calendar.getBoundingClientRect();
      const shift = Math.max(8 - left, Math.min(0, viewport.clientWidth - 8 - right));
      if (shift) {
        calendar.style.left = `${calendar.offsetLeft + shift}px`;
        calendar.style.right = "auto";
      }
      scrollNearest(height <= viewport.clientHeight ? calendar : focusedMonthButton() ?? day);
    };

    if (!focusedMonthButton()) day.focus({ preventScroll: true });
    position();
    let frame = 0;
    const resize = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(position);
    };
    window.addEventListener("resize", resize);
    return () => {
      window.removeEventListener("resize", resize);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [cursor]);

  useEffect(() => {
    if (!open) return;
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setCursor(null);
    }
    function closeOnEscape(event: globalThis.KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      close();
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", closeOnEscape, true);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", closeOnEscape, true);
    };
  }, [open]);

  function toggle() {
    if (open) {
      close();
      return;
    }
    const parsed = new Date(value + "T12:00:00");
    setCursor(Number.isNaN(parsed.getTime()) ? new Date() : parsed);
  }

  function close() {
    setCursor(null);
    input.current?.focus({ preventScroll: true });
    scrollNearest(input.current);
  }

  function moveMonth(offset: number) {
    if (!cursor) return;
    const next = monthEnd(cursor, offset);
    next.setDate(Math.min(cursor.getDate(), next.getDate()));
    if (next.getFullYear() >= 1 && next.getFullYear() <= 9999) setCursor(next);
  }

  function moveDay(event: KeyboardEvent<HTMLButtonElement>) {
    if (!cursor) return;
    if (event.key === "PageUp" || event.key === "PageDown") {
      event.preventDefault();
      moveMonth(event.key === "PageUp" ? -1 : 1);
      return;
    }
    const offsets: Record<string, number> = {
      ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7,
      Home: -cursor.getDay(), End: 6 - cursor.getDay(),
    };
    if (!(event.key in offsets)) return;
    event.preventDefault();
    const next = new Date(cursor);
    next.setDate(cursor.getDate() + offsets[event.key]);
    if (next.getFullYear() >= 1 && next.getFullYear() <= 9999) setCursor(next);
  }

  const year = cursor?.getFullYear() ?? 0;
  const month = (cursor?.getMonth() ?? 0) + 1;
  const monthLabel = `${year}년 ${month}월`;
  const first = cursor && new Date(cursor);
  first?.setDate(1);

  return (
    <div
      ref={root}
      className={`group/date relative flex items-center gap-2 focus-within:border-primary-400 ${className}`}
      onBlur={event => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setCursor(null);
      }}
    >
      <span aria-hidden className={`min-w-0 flex-1 truncate ${value ? "" : "text-grayscale-500"}`}>
        {value ? value.replaceAll("-", ".") : "날짜를 선택해주세요."}
      </span>
      <CalendarIcon aria-hidden className={`shrink-0 text-grayscale-600 ${iconSize === 16 ? "size-4" : "size-5"}`} />
      <input
        ref={input}
        aria-label={label}
        aria-controls={open ? dialogId : undefined}
        aria-haspopup="dialog"
        type="date"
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
      {cursor && first && (
        <div
          ref={dialog}
          role="dialog"
          aria-label={label + " 달력"}
          id={dialogId}
          className="absolute top-[calc(100%+10px)] z-10 min-h-[344px] w-[320px] scroll-mb-px rounded-lg border border-grayscale-200 bg-white p-[23px] max-[336px]:px-[15px] text-center text-sm font-medium leading-5 group-first/date:-left-px group-last/date:-right-px"
        >
          <div ref={monthControls} className="flex h-[22px] items-center justify-center gap-2">
            <button type="button" aria-label="이전 달" disabled={year === 1 && month === 1} onClick={() => moveMonth(-1)}>
              <LeftArrowIcon aria-hidden className="size-5 text-grayscale-700" />
            </button>
            <span aria-live="polite" className="text-base font-bold leading-[22px] text-grayscale-800">{monthLabel}</span>
            <button type="button" aria-label="다음 달" disabled={year === 9999 && month === 12} onClick={() => moveMonth(1)}>
              <RightArrowIcon aria-hidden className="size-5 text-grayscale-500 hover:text-grayscale-700" />
            </button>
          </div>
          <div aria-hidden className="mt-4 grid grid-cols-7 gap-2 text-grayscale-700">
            {weekdays.map(day => <span className="first:text-primary-400" key={day}>{day}</span>)}
          </div>
          <div className="mt-[30px] grid grid-cols-7 gap-x-2 gap-y-3">
            {Array.from({ length: monthEnd(cursor).getDate() }, (_, index) => {
              const day = index + 1;
              const iso = `${String(year).padStart(4, "0")}-${twoDigits(month)}-${twoDigits(day)}`;
              const selected = iso === value;
              const current = cursor.getDate() === day;
              const sunday = (first.getDay() + index) % 7 === 0;
              return (
                <button
                  type="button"
                  key={iso}
                  aria-label={`${monthLabel} ${day}일`}
                  aria-pressed={selected}
                  tabIndex={current ? 0 : -1}
                  ref={current ? activeDay : undefined}
                  style={index === 0 ? { gridColumnStart: first.getDay() + 1 } : undefined}
                  className={`size-8 rounded-full focus-visible:outline-2 focus-visible:outline-primary-300 ${selected
                    ? "bg-primary-400 text-white"
                    : sunday ? "text-primary-400 hover:bg-primary-100" : "text-grayscale-600 hover:bg-primary-100"}`}
                  onKeyDown={moveDay}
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
  );
}
