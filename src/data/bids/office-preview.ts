export const OFFICE_PREVIEW_LIMITS = { fileBytes: 16 * 1024 * 1024, entries: 256, entryBytes: 4 * 1024 * 1024, totalBytes: 32 * 1024 * 1024, rows: 200, columns: 50 } as const;
export type OfficePreview = { kind: "text"; paragraphs: string[]; truncated: boolean } | { kind: "sheets"; sheets: { name: string; rows: string[][]; rowNumbers: number[]; truncated: boolean }[]; truncated: boolean };
type Entry = { offset: number; compressed: number; size: number; method: number };

/** Read only bounded ZIP members. No paths are written or fetched, and no
 * document code, formulas, macros, HTML, or external relationships are run. */
function zipEntries(bytes: Uint8Array) {
  if (bytes.length > OFFICE_PREVIEW_LIMITS.fileBytes) throw new Error("16MB 이하 파일만 내용 미리보기를 지원해요.");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const check = (offset: number, length: number) => {
    if (offset < 0 || length < 0 || offset + length > bytes.length) throw new Error("파일이 손상됐거나 지원하지 않는 형식이에요.");
  };
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50 && i + 22 + view.getUint16(i + 20, true) === bytes.length) { end = i; break; }
  }
  if (end < 0) throw new Error("암호화되었거나 지원하지 않는 문서예요. 원본을 내려받아 확인해 주세요.");
  const count = view.getUint16(end + 10, true);
  if (count > OFFICE_PREVIEW_LIMITS.entries || view.getUint16(end + 4, true) || view.getUint16(end + 6, true)) throw new Error("항목이 너무 많거나 분할 압축된 파일은 미리볼 수 없어요.");
  let offset = view.getUint32(end + 16, true), total = 0;
  const entries = new Map<string, Entry>();
  for (let i = 0; i < count; i++) {
    check(offset, 46);
    if (view.getUint32(offset, true) !== 0x02014b50) throw new Error("문서의 압축 목록이 올바르지 않아요.");
    const flags = view.getUint16(offset + 8, true), method = view.getUint16(offset + 10, true);
    if (flags & 1) throw new Error("암호가 설정된 문서는 미리볼 수 없어요.");
    const compressed = view.getUint32(offset + 20, true), size = view.getUint32(offset + 24, true);
    const nameLength = view.getUint16(offset + 28, true), extra = view.getUint16(offset + 30, true), comment = view.getUint16(offset + 32, true);
    check(offset + 46, nameLength + extra + comment);
    total += size;
    if (total > OFFICE_PREVIEW_LIMITS.totalBytes) throw new Error("압축 해제 크기가 너무 커서 미리볼 수 없어요.");
    const name = new TextDecoder().decode(bytes.subarray(offset + 46, offset + 46 + nameLength));
    if (entries.has(name) || name.startsWith("/") || name.split("/").includes("..")) throw new Error("안전하게 열 수 없는 압축 경로예요.");
    const local = view.getUint32(offset + 42, true);
    check(local, 30);
    if (view.getUint32(local, true) !== 0x04034b50) throw new Error("문서 항목이 손상됐어요.");
    if (view.getUint16(local + 6, true) & 1) throw new Error("암호가 설정된 문서는 미리볼 수 없어요.");
    const dataOffset = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    check(dataOffset, compressed);
    entries.set(name, { offset: dataOffset, compressed, size, method });
    offset += 46 + nameLength + extra + comment;
  }
  return entries;
}

export async function readOfficePreview(bytes: Uint8Array, kind: "HWPX" | "SPREADSHEET", signal?: AbortSignal): Promise<OfficePreview> {
  const entries = zipEntries(bytes);
  let expanded = 0;
  async function xml(name: string): Promise<Document> {
    signal?.throwIfAborted();
    const entry = entries.get(name);
    if (!entry) throw new Error("문서의 필수 내용이 없어 미리볼 수 없어요.");
    if (entry.size > OFFICE_PREVIEW_LIMITS.entryBytes) throw new Error("문서 항목이 너무 커서 미리볼 수 없어요.");
    const compressed = bytes.slice(entry.offset, entry.offset + entry.compressed);
    let output: Uint8Array;
    if (entry.method === 0) output = compressed;
    else if (entry.method === 8) {
      if (typeof DecompressionStream === "undefined") throw new Error("이 브라우저는 문서 미리보기를 지원하지 않아요.");
      const reader = new Blob([compressed]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
      const chunks: Uint8Array[] = []; let length = 0;
      try {
        while (true) {
          signal?.throwIfAborted();
          const next = await reader.read(); if (next.done) break;
          length += next.value.length;
          if (length > OFFICE_PREVIEW_LIMITS.entryBytes || expanded + length > OFFICE_PREVIEW_LIMITS.totalBytes) throw new Error("압축 해제 크기가 너무 커서 미리볼 수 없어요.");
          chunks.push(next.value);
        }
      } finally { await reader.cancel(); }
      output = new Uint8Array(length); let offset = 0;
      for (const chunk of chunks) { output.set(chunk, offset); offset += chunk.length; }
    } else throw new Error("이 압축 방식은 미리보기를 지원하지 않아요.");
    if (output.length !== entry.size || output.length > OFFICE_PREVIEW_LIMITS.entryBytes) throw new Error("문서의 크기 정보가 올바르지 않아요.");
    expanded += output.length;
    if (expanded > OFFICE_PREVIEW_LIMITS.totalBytes) throw new Error("문서 내용이 너무 커서 미리볼 수 없어요.");
    const source = new TextDecoder().decode(output);
    if (/<!DOCTYPE|<!ENTITY/i.test(source)) throw new Error("외부 엔터티를 포함한 문서는 미리볼 수 없어요.");
    const document = new DOMParser().parseFromString(source, "application/xml");
    if (document.getElementsByTagName("parsererror").length) throw new Error("문서 내용을 읽을 수 없어요.");
    return document;
  }
  const nodes = (node: Document | Element, name: string) => Array.from(node.getElementsByTagNameNS("*", name));
  const texts = (node: Document | Element) => nodes(node, "t").map(t => t.textContent ?? "").join("");
  if (kind === "HWPX") {
    const sections = [...entries.keys()].filter(name => /^Contents\/section\d+\.xml$/.test(name)).sort((a, b) => Number(a.match(/\d+/)?.[0]) - Number(b.match(/\d+/)?.[0]));
    if (!sections.length) throw new Error("HWPX 본문을 찾지 못했어요.");
    const paragraphs: string[] = []; let truncated = false, characters = 0;
    for (const section of sections) {
      const document = await xml(section);
      // Leaf paragraphs avoid repeating text contained in table paragraphs.
      for (const paragraph of nodes(document, "p").filter(p => !nodes(p, "p").length)) {
        const text = texts(paragraph); if (!text.trim()) continue;
        if (paragraphs.length >= 1000 || characters + text.length > 100000) { truncated = true; break; }
        paragraphs.push(text); characters += text.length;
      }
      if (truncated) break;
    }
    return { kind: "text", paragraphs, truncated };
  }
  const workbook = await xml("xl/workbook.xml");
  const relationships = await xml("xl/_rels/workbook.xml.rels");
  const strings = entries.has("xl/sharedStrings.xml") ? nodes(await xml("xl/sharedStrings.xml"), "si").map(texts) : [];
  const relations = new Map(nodes(relationships, "Relationship").filter(r => r.getAttribute("TargetMode") !== "External").map(r => [r.getAttribute("Id"), r.getAttribute("Target") ?? ""]));
  const sheets: { name: string; rows: string[][]; rowNumbers: number[]; truncated: boolean }[] = [];
  const sourceSheets = nodes(workbook, "sheet");
  for (const sheet of sourceSheets.slice(0, 20)) {
    const target = relations.get(sheet.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id") ?? sheet.getAttribute("r:id"));
    if (!target || target.includes(":") || target.split("/").includes("..")) continue;
    const path = target.startsWith("/xl/") ? target.slice(1) : "xl/" + target;
    const document = await xml(path); const sourceRows = nodes(document, "row"), rows: string[][] = [], rowNumbers: number[] = [];
    let truncated = sourceRows.length > OFFICE_PREVIEW_LIMITS.rows;
    for (const row of sourceRows.slice(0, OFFICE_PREVIEW_LIMITS.rows)) {
      const values: string[] = [];
      for (const cell of nodes(row, "c")) {
        const letters = cell.getAttribute("r")?.match(/^[A-Z]+/)?.[0] ?? "A";
        const index = [...letters].reduce((value, c) => value * 26 + c.charCodeAt(0) - 64, 0) - 1;
        if (index >= OFFICE_PREVIEW_LIMITS.columns) { truncated = true; continue; }
        const raw = nodes(cell, "v")[0]?.textContent ?? "";
        // Only cached values are read. Formula expressions and external links are never evaluated.
        values[index] = (cell.getAttribute("t") === "s" ? strings[Number(raw)] ?? "" : cell.getAttribute("t") === "inlineStr" ? texts(cell) : raw || (nodes(cell, "f").length ? "수식 결과 미제공" : "")).slice(0, 10000);
      }
      const rowNumber = Number(row.getAttribute("r"));
      if (!Number.isSafeInteger(rowNumber) || rowNumber < 1 || rowNumber > 1048576) throw new Error("시트의 행 번호가 올바르지 않아요.");
      rowNumbers.push(rowNumber);
      rows.push(Array.from({ length: Math.max(1, values.length) }, (_, index) => values[index] ?? ""));
    }
    sheets.push({ name: sheet.getAttribute("name") ?? "시트", rows, rowNumbers, truncated });
  }
  if (!sheets.length) throw new Error("미리볼 수 있는 시트가 없어요.");
  return { kind: "sheets", sheets, truncated: sourceSheets.length > 20 };
}
