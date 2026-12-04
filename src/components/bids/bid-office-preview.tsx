"use client";
import { useEffect, useState } from "react";
import { OFFICE_PREVIEW_LIMITS, readOfficePreview, type OfficePreview } from "@/data/bids/office-preview";
import { fixtureFileUnavailable, isFixtureFileAllowed } from "@/data/reference-preview/fixture-files";

export function BidOfficePreview({ url, kind }: { url: string; kind: "HWPX" | "SPREADSHEET" }) {
  const [state, setState] = useState<{ data?: OfficePreview; error?: string }>({});
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      if (!isFixtureFileAllowed(url)) throw new Error(fixtureFileUnavailable);
      const response = await fetch(url, { signal: controller.signal, credentials: "omit", cache: "no-store" });
      if (!response.ok) throw new Error("문서를 불러오지 못했어요.");
      if (Number(response.headers.get("content-length")) > OFFICE_PREVIEW_LIMITS.fileBytes) throw new Error("16MB 이하 파일만 내용 미리보기를 지원해요.");
      const reader = response.body?.getReader();
      if (!reader) throw new Error("문서 내용을 읽을 수 없어요.");
      const chunks: Uint8Array[] = []; let length = 0;
      try {
        while (true) {
          const next = await reader.read(); if (next.done) break;
          length += next.value.length;
          if (length > OFFICE_PREVIEW_LIMITS.fileBytes) throw new Error("16MB 이하 파일만 내용 미리보기를 지원해요.");
          chunks.push(next.value);
        }
      } finally { await reader.cancel(); }
      const bytes = new Uint8Array(length); let offset = 0;
      for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
      const data = await readOfficePreview(bytes, kind, controller.signal);
      if (!controller.signal.aborted) setState({ data });
    })().catch(error => { if (!controller.signal.aborted) setState({ error: error instanceof Error ? error.message : "문서를 미리볼 수 없어요." }); });
    return () => controller.abort();
  }, [url, kind, attempt]);
  return <div className="space-y-4"><p className="text-sm text-grayscale-600">{kind === "HWPX" ? "본문 텍스트" : "시트별 저장된 셀 값"} 미리보기예요. 그림·서식·수식 계산은 포함하지 않으며, 원본은 아래 다운로드로 확인할 수 있어요.</p>{state.data?.kind === "sheets" && state.data.truncated ? <p role="status" className="text-sm text-grayscale-600">처음 20개 시트만 표시했어요. 전체 시트는 원본 파일에서 확인해 주세요.</p> : null}{state.error ? <div role="alert" className="rounded-lg bg-grayscale-50 p-5">{state.error}<button className="ml-2 underline" onClick={() => { setState({}); setAttempt(value => value + 1); }}>다시 시도</button><p className="mt-2 text-sm">계속 열리지 않으면 원본 파일을 내려받아 확인해 주세요.</p></div> : !state.data ? <p role="status">문서 내용을 불러오고 있어요.</p> : state.data.kind === "text" ? <div className="max-h-[60vh] overflow-auto whitespace-pre-wrap rounded-lg border border-grayscale-200 p-5">{state.data.paragraphs.length ? state.data.paragraphs.map((text, index) => <p className="mb-2 text-sm" key={index}>{text}</p>) : <p>표시할 본문 텍스트가 없어요.</p>}{state.data.truncated ? <p>일부 본문만 표시했어요. 전체 내용은 원본에서 확인해 주세요.</p> : null}</div> : state.data.sheets.map((sheet, index) => <section key={index}><h3 className="mb-2 font-semibold">{sheet.name}</h3><div className="max-h-[50vh] overflow-auto"><table className="border-collapse text-sm"><tbody>{sheet.rows.map((row, y) => <tr key={y}><th className="border border-grayscale-200 bg-grayscale-50 px-2">{sheet.rowNumbers[y]}</th>{row.map((cell, x) => <td className="max-w-[400px] whitespace-pre-wrap break-words border border-grayscale-200 p-2" key={x}>{cell}</td>)}</tr>)}</tbody></table></div>{sheet.truncated ? <p className="mt-2 text-xs">최대 200행·50열까지 표시해요. 전체 내용은 원본에서 확인해 주세요.</p> : null}</section>)}</div>;
}
