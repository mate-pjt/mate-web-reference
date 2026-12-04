import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test, { before, after } from "node:test";
import { fileURLToPath } from "node:url";
import React, { act } from "react";
import { JSDOM } from "jsdom";
import { createServer } from "vite";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const cacheDir = mkdtempSync(path.join(tmpdir(), "mate-pdf-preview-"));
let dom, vite, PdfPreview, createRoot;
before(async () => {
  dom = new JSDOM("<html><body></body></html>", { url: "http://localhost/my/documents/1" });
  for (const [key, value] of Object.entries({ window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true, ResizeObserver: class { constructor(callback) { this.callback = callback; } observe() { this.callback([{ contentRect: { width: 600 } }]); } disconnect() {} } })) Object.defineProperty(globalThis, key, { value, writable: true, configurable: true });
  ({ createRoot } = await import("react-dom/client"));
  globalThis.__pdfPages = [];
  vite = await createServer({
    root: rootDir, cacheDir, appType: "custom", logLevel: "silent", server: { middlewareMode: true },
    resolve: { alias: [{ find: "pdfjs-dist", replacement: "virtual:pdf-library" }, { find: "@", replacement: path.join(rootDir, "src") }] },
    plugins: [{ name: "pdf-preview-test", resolveId(id) { return id === "virtual:pdf-library" ? "\0pdf-library" : null; }, load(id) { return id === "\0pdf-library" ? 'export const GlobalWorkerOptions={}; export function getDocument(){return {promise:Promise.resolve({numPages:2,getPage:async page=>{globalThis.__pdfPages.push(page); return {getViewport:({scale})=>({width:600*scale,height:700*scale}),render:()=>({promise:Promise.resolve(),cancel(){}})}}}),destroy:async()=>{}}}' : null; } }],
  });
  ({ PdfPreview } = await vite.ssrLoadModule("/src/components/ui/pdf-preview.tsx"));
});
after(async () => { await vite?.close(); dom?.window.close(); rmSync(cacheDir, { recursive: true, force: true }); });
const settle = async () => { await act(async () => { await new Promise(resolve => setTimeout(resolve, 15)); }); };
async function mount(t, variant) {
  const host = document.createElement("div"); document.body.append(host);
  const root = createRoot(host);
  t.after(async () => { await act(async () => root.unmount()); host.remove(); });
  await act(async () => root.render(React.createElement(PdfPreview, { url: "blob:test", title: "서류", className: "h-[773px]", variant })));
  await settle();
  return host;
}
async function click(button) { await act(async () => button.dispatchEvent(new window.MouseEvent("click", { bubbles: true }))); await settle(); }

test("company document places zoom next to the heading and functional pagination below the canvas", async t => {
  const host = await mount(t, "company-document");
  const heading = host.querySelector("h2");
  assert.equal(heading.textContent, "미리보기");
  assert.ok(heading.parentElement.querySelector('button[aria-label="PDF 확대"]'));
  const canvasPanel = host.querySelector("canvas").parentElement;
  assert.ok(canvasPanel.classList.contains("h-[773px]"));
  const pagination = host.querySelector('nav[aria-label="PDF 페이지 이동"]');
  assert.equal(canvasPanel.contains(pagination), false);
  assert.ok(canvasPanel.compareDocumentPosition(pagination) & window.Node.DOCUMENT_POSITION_FOLLOWING);
  await click(host.querySelector('button[aria-label="PDF 확대"]'));
  assert.match(heading.parentElement.textContent, /125%/);
  await click(pagination.querySelector('button[aria-label="다음 페이지"]'));
  assert.equal(host.querySelector("canvas").getAttribute("aria-label"), "서류 · 2페이지");
  assert.equal(globalThis.__pdfPages.at(-1), 2);
});
test("default preview retains its compact top page toolbar", async t => {
  const host = await mount(t, "default");
  assert.equal(host.querySelector("h2"), null);
  const previous = host.querySelector('button[aria-label="PDF 이전 페이지"]');
  assert.ok(previous); assert.equal(previous.disabled, true);
  await click(host.querySelector('button[aria-label="PDF 다음 페이지"]'));
  assert.equal(host.querySelector("canvas").getAttribute("aria-label"), "서류 · 2페이지");
});
