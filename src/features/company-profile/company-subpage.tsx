import Link from "@/components/ui/fixture-link";
import { RightArrowIcon } from "@/components/icons";
import type { ReactNode } from "react";

/** Company detail surfaces share the 1100px sheet in Figma 3135:68106 / 3135:75782. */
export function CompanySubpage({ children, breadcrumbs, contentClassName = "" }: { children: ReactNode; breadcrumbs: readonly { label: string; href?: string }[]; contentClassName?: string }) {
  return <div className="min-h-[calc(100dvh-56px)] bg-grayscale-50 px-5 pb-20 pt-[30px]"><div className={`mx-auto max-w-[1100px] ${contentClassName}`}>
    <nav aria-label="현재 위치" className="mb-4 flex min-h-[22px] flex-wrap items-center gap-1 text-base font-medium leading-[22px] text-grayscale-600">{breadcrumbs.map((item, index) => <span key={`${index}:${item.label}`} className="flex items-center gap-1">{index > 0 && <RightArrowIcon className="size-4" />}{item.href ? <Link href={item.href}>{item.label}</Link> : <span className="font-bold text-grayscale-800">{item.label}</span>}</span>)}</nav>
    {children}
  </div></div>;
}
