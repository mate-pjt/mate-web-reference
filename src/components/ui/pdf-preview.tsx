"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy, PDFDocumentLoadingTask } from "pdfjs-dist";
import { AddIcon, MinusIcon } from "@/components/icons";
import { Pagination } from "@/components/ui/pagination";

/** Canvas rendering also supports browsers without a built-in PDF viewer. */
export function PdfPreview({ url, title, className, variant = "default" }: { url: string; title: string; className: string; variant?: "default" | "company-document" }) {
  const companyDocument = variant === "company-document";
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(1), [zoom, setZoom] = useState(1), [width, setWidth] = useState(640);
  const [error, setError] = useState("");
  const container = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let active = true;
    let task: PDFDocumentLoadingTask | undefined;
    void import("pdfjs-dist").then(async library => {
      if (!active) return;
      library.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
      task = library.getDocument({ url });
      const loaded = await task.promise;
      if (active) setPdf(loaded);
    }).catch(() => { if (active) setError("PDF를 표시하지 못했어요. 다운로드하여 확인해 주세요."); });
    return () => { active = false; void task?.destroy(); };
  }, [url]);
  useEffect(() => {
    if (!container.current) return;
    const observer = new ResizeObserver(entries => setWidth(Math.max(240, entries[0].contentRect.width - (companyDocument ? 0 : 32))));
    observer.observe(container.current);
    return () => observer.disconnect();
  }, [companyDocument]);
  useEffect(() => {
    if (!pdf || !canvas.current) return;
    let active = true;
    let cancel: (() => void) | undefined;
    void pdf.getPage(page).then(async documentPage => {
      if (!active || !canvas.current) return;
      const viewport = documentPage.getViewport({ scale: 1 });
      const displayScale = width / viewport.width * zoom;
      const renderViewport = documentPage.getViewport({ scale: displayScale * Math.min(window.devicePixelRatio || 1, 2) });
      const surface = canvas.current;
      surface.width = Math.ceil(renderViewport.width);
      surface.height = Math.ceil(renderViewport.height);
      surface.style.width = `${viewport.width * displayScale}px`;
      surface.style.height = `${viewport.height * displayScale}px`;
      const render = documentPage.render({ canvas: surface, viewport: renderViewport });
      cancel = () => render.cancel();
      await render.promise;
    }).catch(() => { if (active) setError("이 페이지를 표시하지 못했어요. 원본을 내려받아 확인해 주세요."); });
    return () => { active = false; cancel?.(); };
  }, [pdf, page, zoom, width]);
  if (companyDocument) return <div data-pdf-variant="company-document">
    <div className="flex h-9 items-center justify-between gap-3">
      <h2 className="text-lg font-bold leading-[25px]">미리보기</h2>
      <div className="flex items-center gap-2 text-sm font-medium leading-5 text-grayscale-600">
        <button type="button" aria-label="PDF 확대" disabled={!pdf || zoom >= 2} onClick={() => setZoom(value => Math.min(2, value + 0.25))} className="grid size-8 place-items-center disabled:opacity-30"><AddIcon aria-hidden className="size-5" /></button>
        <button type="button" aria-label="PDF 축소" disabled={!pdf || zoom <= 0.75} onClick={() => setZoom(value => Math.max(0.75, value - 0.25))} className="grid size-8 place-items-center disabled:opacity-30"><MinusIcon aria-hidden className="size-5" /></button>
        <span aria-live="polite" className="w-[60.085px] text-center">{Math.round(zoom * 100)}%</span>
      </div>
    </div>
    <div ref={container} className={`${className} mt-6 overflow-auto rounded-2xl bg-grayscale-50 px-9 py-12`}>
      {error ? <p role="alert" className="p-6 text-center text-sm">{error}</p> : !pdf ? <p role="status" className="p-6 text-center text-sm">PDF를 준비하고 있어요.</p> : null}
      <canvas ref={canvas} role="img" aria-label={`${title} · ${page}페이지`} className="mx-auto bg-white shadow-[0_4px_8px_#00000026]" hidden={!pdf || Boolean(error)} />
    </div>
    <div className="mt-6 flex justify-center"><Pagination ariaLabel="PDF 페이지 이동" page={page} totalPages={pdf?.numPages ?? 1} onPageChange={setPage} /></div>
  </div>;
  return <div className={`${className} flex min-h-64 flex-col overflow-hidden rounded-lg border border-grayscale-200 bg-grayscale-100`}>
    <div className="flex flex-wrap items-center justify-center gap-3 border-b border-grayscale-200 bg-white p-3 text-xs">
      <button aria-label="PDF 이전 페이지" disabled={!pdf || page === 1} onClick={() => setPage(value => value - 1)} className="rounded border border-grayscale-200 px-2 py-1 disabled:opacity-30">‹</button>
      <span aria-live="polite">{page} / {pdf?.numPages ?? "–"}</span>
      <button aria-label="PDF 다음 페이지" disabled={!pdf || page === pdf.numPages} onClick={() => setPage(value => value + 1)} className="rounded border border-grayscale-200 px-2 py-1 disabled:opacity-30">›</button>
      <button aria-label="PDF 축소" disabled={zoom <= 0.75} onClick={() => setZoom(value => value - 0.25)} className="ml-3 px-2 disabled:opacity-30">−</button><span>{Math.round(zoom * 100)}%</span><button aria-label="PDF 확대" disabled={zoom >= 2} onClick={() => setZoom(value => value + 0.25)} className="px-2 disabled:opacity-30">＋</button>
    </div>
    <div ref={container} className="min-h-0 flex-1 overflow-auto p-4">
      {error ? <p role="alert" className="p-6 text-center text-sm">{error}</p> : !pdf ? <p role="status" className="p-6 text-center text-sm">PDF를 준비하고 있어요.</p> : null}
      <canvas ref={canvas} role="img" aria-label={`${title} · ${page}페이지`} className="mx-auto bg-white shadow-sm" hidden={!pdf || Boolean(error)} />
    </div>
  </div>;
}
