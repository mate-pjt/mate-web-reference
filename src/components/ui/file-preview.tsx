"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { PdfPreview } from "./pdf-preview";
import { FileDownloadLink } from "./file-download-link";
import { fixtureFileUnavailable, isFixtureFileAllowed } from "@/data/reference-preview/fixture-files";

/** Read authorized PDF/image content through CORS; API framing headers remain intact. */
export function FilePreview({ url, title, className = "h-[65dvh]", variant = "default" }: { url: string; title: string; className?: string; variant?: "default" | "company-document" }) {
  const [resource, setResource] = useState<{ source: string; objectUrl?: string; image?: boolean; error?: string } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    let objectUrl: string | undefined;
    void (async () => {
      try {
        if (!isFixtureFileAllowed(url)) throw new Error(fixtureFileUnavailable);
        const response = await fetch(url, { signal: controller.signal, credentials: "omit", cache: "no-store" });
        if (!response.ok) throw new Error("파일을 불러오지 못했어요.");
        const blob = await response.blob();
        const type = blob.type.split(";")[0].toLowerCase();
        const image = ["image/png", "image/jpeg", "image/webp", "image/gif"].includes(type);
        if (type !== "application/pdf" && !image) throw new Error("이 파일 형식은 원본을 내려받아 확인해 주세요.");
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        setResource({ source: url, objectUrl, image });
      } catch (cause) {
        if (!controller.signal.aborted) setResource({ source: url, error: cause instanceof Error ? cause.message : "미리보기를 열지 못했어요." });
      }
    })();
    return () => { controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [url]);

  if (resource?.source !== url) return <div role="status" className={`${className} flex items-center justify-center rounded-lg bg-grayscale-50 text-sm text-grayscale-500`}>서류를 불러오고 있어요.</div>;
  if (resource.error || !resource.objectUrl) return <div role="alert" className={`${className} flex flex-col items-center justify-center gap-4 rounded-lg bg-grayscale-50 p-6 text-center text-sm`}><p>{resource.error}</p><FileDownloadLink href={url} target="_blank" rel="noreferrer" className="text-primary-400 underline">새 창에서 원본 보기</FileDownloadLink></div>;
  return resource.image ? <div>{variant === "company-document" && <h2 className="mb-6 flex h-9 items-center text-lg font-bold leading-[25px]">미리보기</h2>}<div className={`${className} relative overflow-auto rounded-lg bg-grayscale-50`}><Image unoptimized src={resource.objectUrl} alt={title} fill className="object-contain" /></div></div> : <PdfPreview key={resource.objectUrl} title={title} url={resource.objectUrl} className={className} variant={variant} />;
}
