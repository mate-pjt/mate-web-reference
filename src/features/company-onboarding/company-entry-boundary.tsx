"use client";
import type { MouseEvent, ReactNode } from "react";
import { useRouter } from "@/lib/fixture-aware-router";
import { companyEntryTarget } from "./company-entry";

/** Carries the explicit My-page origin through the shared company onboarding links. */
export function CompanyEntryBoundary({ children }: { children: ReactNode }) {
  const router = useRouter();
  function capture(event: MouseEvent<HTMLDivElement>) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const anchor = event.target instanceof Element ? event.target.closest("a") : null;
    if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
    const next = companyEntryTarget(anchor.href, window.location.href);
    if (next) { event.preventDefault(); event.stopPropagation(); router.push(next); }
  }
  return <div className="contents" onClickCapture={capture}>{children}</div>;
}
