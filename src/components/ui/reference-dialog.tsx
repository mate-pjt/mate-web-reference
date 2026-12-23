"use client";

import Image from "@/components/ui/figma-image";
import { CloseIcon } from "@/components/icons";
import { useEffect, useId, useRef, type ReactNode } from "react";

// 중첩 창의 닫힘 순서와 관계없이 첫 창을 열기 전의 설정으로 복구한다.
let dialogCount = 0;
let previousOverflow = "";

export function ReferenceDialog({ title, children, onClose, footer, wide = false, variant = "default", icon = "exclamation", leading, backdropOpacity = 0.3, footerGap, offsetY = 0, titleClassName = "", paddingBottom, panelClassName = "" }: {
  title: string; children?: ReactNode; onClose: () => void; footer?: ReactNode; wide?: boolean; variant?: "default" | "notice" | "form" | "flow"; icon?: string; leading?: ReactNode; backdropOpacity?: number; footerGap?: number; offsetY?: number; titleClassName?: string; paddingBottom?: number; panelClassName?: string;
}) {
  const titleId = useId();
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; }, [onClose]);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    if (dialogCount === 0) {
      previousOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
    dialogCount += 1;
    ref.current?.focus();
    return () => {
      dialogCount -= 1;
      if (dialogCount === 0) document.body.style.overflow = previousOverflow;
      previous?.focus();
    };
  }, []);
  return <div className={`fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto p-5`} style={{ backgroundColor: `rgba(0,0,0,${backdropOpacity})` }} onMouseDown={e => { if (e.target === e.currentTarget) close.current(); }}>
    <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} style={{ ...(offsetY ? { transform: `translateY(${offsetY}px)` } : {}), ...(paddingBottom !== undefined ? { paddingBottom } : {}) }} className={`${panelClassName} relative max-h-[90dvh] w-full overflow-y-auto bg-white outline-none ${variant === "notice" ? "max-w-[420px] rounded-3xl px-6 pb-6 pt-[58px]" : variant === "flow" ? "max-w-[640px] rounded-[20px] p-6 pr-[22px]" : variant === "form" ? `rounded-3xl px-6 pb-6 pt-[58px] ${wide ? "max-w-[640px]" : "max-w-[458px]"}` : `rounded-2xl p-6 shadow-xl sm:p-8 ${wide ? "max-w-[760px]" : "max-w-[480px]"}`}`} onKeyDown={e => {
      if (e.key === "Escape") { e.stopPropagation(); close.current(); }
      if (e.key !== "Tab") return;
      const elements = Array.from(ref.current?.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]') ?? []).filter(el => !el.closest("[inert]") && el.getClientRects().length);
      const first = elements[0], last = elements.at(-1);
      if (!first) { e.preventDefault(); return; }
      if (e.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) { e.preventDefault(); last?.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || document.activeElement === ref.current)) { e.preventDefault(); first.focus(); }
    }}>
      <button aria-label="닫기" type="button" className={variant !== "default" ? "absolute right-6 top-6 grid size-6 place-items-center text-2xl leading-none text-grayscale-700" : "absolute right-5 top-4 p-2 text-xl text-grayscale-500"} onClick={onClose}><CloseIcon className="size-6" /></button>
      {variant === "notice" ? <Image loading="eager" src={icon.startsWith("figma/") ? `/icon/${icon}.png` : `/icon/24dp/${icon}.svg`} width={80} height={80} alt="" className="mx-auto mb-4" /> : null}
      {leading ? <div className="mb-6 h-6">{leading}</div> : null}
      {title ? <h2 id={titleId} className={`${variant === "notice" ? "whitespace-pre-line text-center text-xl font-bold leading-7 text-grayscale-800" : "whitespace-pre-line pr-8 text-xl font-bold leading-7 text-grayscale-800"} ${titleClassName}`}>{title}</h2> : <span id={titleId} className="sr-only">서류 업로드</span>}
      {children ? <div className={variant === "notice" ? "mt-2 text-center text-base font-medium leading-[22px] text-grayscale-600" : (variant === "form" || variant === "flow") ? `${title ? "mt-6" : ""} text-base leading-[22px] text-grayscale-700` : "mt-5 text-sm leading-relaxed text-grayscale-700"}>{children}</div> : null}
      {footer ? <div style={footerGap !== undefined ? { marginTop: footerGap } : undefined} className={variant === "notice" ? "mt-[30px] flex gap-[10px] [&>*]:h-16 [&>*]:flex-1 [&>*]:min-w-0 [&>*]:px-0 [&>*]:rounded-2xl [&>*]:text-lg [&>*]:font-bold [&>*]:leading-[25px]" : variant === "flow" ? "mt-[30px] flex gap-2 [&>*]:h-16 [&>*]:flex-1 [&>*]:min-w-0 [&>*]:px-0 [&>*]:rounded-2xl [&>*]:text-lg [&>*]:font-bold [&>*]:leading-[25px]" : variant === "form" ? "mt-12 flex gap-2 [&>*]:h-16 [&>*]:flex-1 [&>*]:min-w-0 [&>*]:px-0 [&>*]:rounded-2xl [&>*]:text-lg [&>*]:font-bold [&>*]:leading-[25px]" : "mt-7 flex justify-end gap-2"}>{footer}</div> : null}
    </div>
  </div>;
}
