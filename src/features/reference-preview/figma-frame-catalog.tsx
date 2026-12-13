"use client";
import Link from "@/components/ui/fixture-link";
import { useState } from "react";
import { figmaInventory, figmaFrames, framePath, implementedFrames, comparedFrames } from "@/data/reference-preview/figma-coverage";
import { referenceCategories } from "@/data/reference-preview/reader";
export function FigmaFrameCatalog() {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  return <div className="mx-auto w-full max-w-[1280px] px-6 py-10">
    <h1 className="text-[32px] font-bold">Figma 화면 대조 목록</h1><p className="mt-3 text-grayscale-600">Figma 페이지 1개 ({figmaInventory.page.name}) · 원본 프레임 ID를 기준으로 같은 URL의 모달·편집·오류 상태까지 각각 집계합니다.</p>
    <div className="my-8 grid grid-cols-2 gap-4 lg:grid-cols-4">{[["원본 카테고리", figmaInventory.categories.length], ["Figma 화면", figmaFrames.length], ["개별 상태 연결", implementedFrames.size], ["실제 화면 검증 완료", comparedFrames.size]].map(([label, value]) => <div className="rounded-2xl bg-grayscale-50 p-6" key={label}><p className="text-sm text-grayscale-600">{label}</p><p className="mt-2 text-3xl font-bold">{value}</p></div>)}</div>
    <p className="mb-6 text-sm text-grayscale-600">실제 API 화면을 원본과 다시 비교하고 있습니다. 이전 302개 캡처는 미리보기 전용 화면이었으므로 실제 화면의 완료 근거에서 제외했습니다. 폰트·문구·이미지·배치와 동작을 실제 화면에서 모두 확인한 상태만 검증 완료로 집계합니다.</p>
    <div className="mb-6 flex gap-3"><input aria-label="Figma 화면 검색" value={query} onChange={e => setQuery(e.target.value)} placeholder="화면 이름 또는 프레임 ID 검색" className="h-12 flex-1 rounded-xl border border-grayscale-200 px-4" /><select aria-label="대조 상태" value={filter} onChange={e => setFilter(e.target.value)} className="rounded-xl border border-grayscale-200 px-4"><option value="all">전체 화면</option><option value="connected">개별 상태 연결</option><option value="pending">상태 연결 대기</option><option value="verified">실제 화면 검증 완료</option></select></div>
    <div className="space-y-4">{figmaInventory.categories.map((category, index) => {
      const screens = category.screens.filter(screen => (!query || `${screen.name} ${screen.id}`.toLowerCase().includes(query.toLowerCase())) && (filter === "all" || filter === "connected" && implementedFrames.has(screen.id) || filter === "pending" && !implementedFrames.has(screen.id) || filter === "verified" && comparedFrames.has(screen.id)));
      if (!screens.length) return null;
      const linked = category.screens.filter(screen => implementedFrames.has(screen.id)).length;
      const compared = category.screens.filter(screen => comparedFrames.has(screen.id)).length;
      const existing = referenceCategories[index];
      return <details key={category.id} open={!!query || filter !== "all"} className="overflow-hidden rounded-2xl border border-grayscale-200"><summary className="cursor-pointer bg-grayscale-50 px-6 py-5 text-lg font-semibold">{category.name.replace("_", " ")} <span className="ml-3 text-sm font-medium text-grayscale-600">원본 {category.screens.length} · 상태 연결 {linked} · 실제 검증 완료 {compared}</span></summary>{existing && <div className="flex gap-5 border-b border-grayscale-100 px-6 py-4 text-sm"><Link className="text-primary-500" href={existing.href}>카테고리 기본 화면</Link><Link className="text-grayscale-600" href={existing.live}>API 연결 화면</Link></div>}<ul className="divide-y divide-grayscale-100">{screens.map(screen => <li className="flex items-center gap-4 px-6 py-4" key={screen.id}><div className="min-w-0 flex-1"><p className="break-words text-sm font-medium">{screen.name}</p><p className="mt-1 text-xs text-grayscale-500">{screen.id} · {screen.width} × {screen.height}</p></div><span className={`shrink-0 rounded-md px-2 py-1 text-xs ${comparedFrames.has(screen.id) ? "bg-green-50 text-green-700" : "bg-grayscale-50 text-grayscale-600"}`}>{comparedFrames.has(screen.id) ? "실제 화면 검증 완료" : implementedFrames.has(screen.id) ? "실제 화면 미검증" : "상태 연결 대기"}</span>{implementedFrames.has(screen.id) ? <Link href={framePath(screen.id)} className="shrink-0 text-sm font-semibold text-primary-500">상태 열기 ›</Link> : null}</li>)}</ul></details>;
    })}</div>
  </div>;
}
