import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { readFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { createServer } from "vite";
import { bidAttachmentFixtureUrl, BID_ATTACHMENT_FIXTURE_NAME } from "./bid-attachment-fixture.ts";
import { readOfficePreview } from "../bids/office-preview.ts";

let vite, cacheDir, GET, contentUrl;
before(async () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
  cacheDir = await mkdtemp(path.join(tmpdir(), "mate-bid-files-"));
  vite = await createServer({ root, cacheDir, appType: "custom", logLevel: "silent", resolve: { alias: { "@": path.join(root, "src") } }, server: { middlewareMode: true } });
  ({ GET } = await vite.ssrLoadModule("/src/app/fixtures/bid-attachments/[bidNoticeId]/[attachmentId]/route.preview.ts"));
  ({ bidAttachmentContentUrl: contentUrl } = await vite.ssrLoadModule("/src/data/bids/detail-reader.ts"));
});
after(async () => { await vite?.close(); if (cacheDir) await rm(cacheDir, { recursive: true, force: true }); });
const request = (query = "", bidNoticeId = "1", attachmentId = "1") => GET(new Request(`https://fixture.invalid/file${query}`), { params: Promise.resolve({ bidNoticeId, attachmentId }) });

test("binary attachment links stay local only inside explicit live fixture routes", () => {
  const previous = globalThis.window;
  try {
    globalThis.window = { location: { pathname: "/preview/live/bids/1", search: "?state=detail-source-inactive" } };
    assert.equal(contentUrl(1, 2, "inline"), "/fixtures/bid-attachments/1/2?disposition=inline");
    globalThis.window.location.pathname = "/bids/1";
    assert.equal(new URL(contentUrl(1, 2, "attachment")).pathname, "/api/v1/bid-notices/1/attachments/2/content");
    assert.equal(new URL(contentUrl(1, 2, "attachment")).search, "?disposition=attachment");
    assert.equal(bidAttachmentFixtureUrl(1, 2, "inline", { pathname: "/preview/live-other/bids/1", search: "" }), null);
  } finally { if (previous === undefined) delete globalThis.window; else globalThis.window = previous; }
});

test("inline and download return identical complete HWPX bytes with the Korean source filename", async () => {
  const expected = await readFile("src/data/reference-preview/files/bid-notice-sample.hwpx");
  for (const disposition of ["inline", "attachment"]) {
    const response = await request(`?disposition=${disposition}`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "application/vnd.hancom.hwpx");
    assert.equal(response.headers.get("content-length"), String(expected.length));
    const header = response.headers.get("content-disposition");
    assert.ok(header.startsWith(disposition + ";"));
    assert.equal(decodeURIComponent(header.split("filename*=UTF-8''")[1]), BID_ATTACHMENT_FIXTURE_NAME);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), expected);
  }
});

test("the downloadable sample is parsed by the actual bounded HWPX reader", async () => {
  const dom = new JSDOM(""), previous = globalThis.DOMParser;
  globalThis.DOMParser = dom.window.DOMParser;
  try {
    const bytes = new Uint8Array(await (await request("?disposition=inline")).arrayBuffer());
    const preview = await readOfficePreview(bytes, "HWPX");
    assert.equal(preview.kind, "text"); assert.equal(preview.truncated, false);
    assert.equal(preview.paragraphs.length, 4);
    assert.equal(preview.paragraphs[0], "메이트 입찰공고 첨부파일 테스트");
    assert.match(preview.paragraphs[1], /로컬 목 데이터/);
    assert.match(preview.paragraphs[3], /108,266,400원/);
  } finally { if (previous === undefined) delete globalThis.DOMParser; else globalThis.DOMParser = previous; dom.window.close(); }
});

test("unknown files, malformed disposition and the explicit unavailable scenario do not return file bytes", async () => {
  assert.equal((await request("", "..", "1")).status, 404);
  assert.equal((await request("", "1", "99")).status, 404);
  assert.equal((await request("?disposition=unknown")).status, 400);
  assert.equal((await request("?unavailable=true")).status, 503);
  assert.match(bidAttachmentFixtureUrl(1, 1, "inline", { pathname: "/preview/live/bids/1", search: "?state=detail-source-attachment-content-error" }), /unavailable=true/);
});
