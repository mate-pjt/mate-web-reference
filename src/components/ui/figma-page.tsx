"use client";
import Image from "@/components/ui/figma-image";
import { usePathname } from "next/navigation";
import floatingPositions from "@/data/reference-preview/figma-floating-positions.json";
import { frameIdFromPath } from "@/data/reference-preview/figma-coverage";
import { UpArrowIcon } from "@/components/icons";
export function FigmaPageHeading({ title, description }: { title: React.ReactNode; description: React.ReactNode }) {
  return <header className="flex flex-col gap-[10px] p-2"><h1 className="text-[32px] font-bold leading-[1.4] text-grayscale-900">{title}</h1><p className="text-lg font-medium leading-[1.4] text-grayscale-600">{description}</p></header>;
}
export function PageTopButton() {
  const frameId = frameIdFromPath(usePathname());
  const frameTop = frameId ? (floatingPositions as Record<string, number>)[frameId] : undefined;
  if (frameId && (frameTop === undefined || frameTop < 0)) return null;
  // Source frames retain their authored full-page position; normal pages stay viewport-fixed.
  return <button style={frameTop !== undefined && frameTop !== 966 ? { position: "absolute", top: frameTop, bottom: "auto" } : undefined} aria-label="페이지 상단으로 이동" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} className="fixed bottom-[50px] right-[50px] z-20 grid size-16 place-items-center rounded-full bg-[#343a40] text-white"><UpArrowIcon className="size-8" /></button>;
}
export function FigmaToast({ children, icon = "check_circle", bottom = 50, className = "" }: { children: React.ReactNode; icon?: string; bottom?: number; className?: string }) {
  return <div role="status" style={{ bottom }} className={`fixed bottom-[50px] left-1/2 z-30 flex h-14 -translate-x-1/2 items-center gap-2 rounded-2xl bg-grayscale-900 px-4 text-lg font-bold leading-[1.4] text-white ${className}`}><Image unoptimized loading="eager" src={icon.startsWith("figma/") ? `/icon/${icon}.png` : `/icon/24dp/${icon}.svg`} width={32} height={32} alt="" />{children}</div>;
}
