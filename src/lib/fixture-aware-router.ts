"use client";
import { useRouter as useNextRouter } from "next/navigation";
import { useMemo } from "react";
import { isLiveFixturePath } from "@/data/reference-preview/live-transport";

export function fixtureNavigationTarget(href: string, currentPath: string, currentSearch = "") {
  if (!href.startsWith("/") || href.startsWith("//") || href.startsWith("/preview")) return href;
  const fixture = isLiveFixturePath(currentPath);
  const route = fixture && /^\/(?:[?#]|$)/.test(href) ? `/home${href.slice(1)}` : href;
  const target = new URL(`${fixture ? "/preview/live" : ""}${route}`, "https://fixture.invalid");
  const state = new URLSearchParams(currentSearch).get("state");
  if (isLiveFixturePath(currentPath) && state && !target.searchParams.has("state")) target.searchParams.set("state", state);
  const entry = new URLSearchParams(currentSearch).get("entry");
  if (entry === "my" && href.startsWith("/auth/company") && !target.searchParams.has("entry")) target.searchParams.set("entry", entry);
  return `${target.pathname}${target.search}${target.hash}`;
}

/** Uses the same navigation in real pages; keeps explicit mock sessions inside their route. */
export function useRouter(): ReturnType<typeof useNextRouter> {
  const router = useNextRouter();
  return useMemo(() => {
    const target = (href: string) => fixtureNavigationTarget(href, typeof window === "undefined" ? "" : window.location.pathname, typeof window === "undefined" ? "" : window.location.search);
    return {
      ...router,
      push: (href: string, options?: Parameters<typeof router.push>[1]) => router.push(target(href), options),
      replace: (href: string, options?: Parameters<typeof router.replace>[1]) => router.replace(target(href), options),
    };
  }, [router]);
}
