"use client";
import Link from "@/components/ui/fixture-link";
import { usePathname } from "next/navigation";
export function PreviewBadge() {
  const path = usePathname();
  if (path.startsWith("/preview/frames/") || path.startsWith("/preview/live")) return null;
  return <div className="fixed bottom-3 left-3 z-40 flex items-center gap-3 rounded-full border border-grayscale-200 bg-white/95 px-4 py-2 text-xs text-grayscale-600 shadow-sm"><Link href="/preview" className="font-semibold text-primary-500">화면 목록</Link><span>가상 데이터 · 실제 저장 없음</span></div>;
}
