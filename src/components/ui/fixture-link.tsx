"use client";
import NextLink from "next/link";
import type { ComponentProps } from "react";
import { fixtureNavigationTarget } from "@/lib/fixture-aware-router";
import { isLiveFixturePath } from "@/data/reference-preview/live-transport";

export default function FixtureAwareLink(props: ComponentProps<typeof NextLink>) {
  const path = typeof window === "undefined" ? "" : window.location.pathname;
  if (!isLiveFixturePath(path)) return <NextLink {...props} />;
  const prefix = (href: string) => fixtureNavigationTarget(href, path, window.location.search);
  const href = typeof props.href === "string" ? prefix(props.href) : props.href.pathname ? { ...props.href, pathname: prefix(props.href.pathname).split("?")[0] } : props.href;
  return <NextLink {...props} href={href} />;
}
