"use client";
import type { AnchorHTMLAttributes } from "react";
import { fixtureFileUnavailable, isFixtureFileAllowed } from "@/data/reference-preview/fixture-files";

export function FileDownloadLink({ href = "", children, ...props }: AnchorHTMLAttributes<HTMLAnchorElement>) {
  const allowed = isFixtureFileAllowed(href);
  return <a {...props} href={allowed ? href : undefined} aria-disabled={!allowed || undefined} title={allowed ? props.title : fixtureFileUnavailable} onClick={event => {
    if (!isFixtureFileAllowed(href)) { event.preventDefault(); return; }
    props.onClick?.(event);
  }}>{children}</a>;
}
