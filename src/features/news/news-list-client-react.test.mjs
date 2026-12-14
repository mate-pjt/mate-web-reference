import assert from "node:assert/strict";
import path from "node:path";
import { tmpdir } from "node:os";
import test, { after, before } from "node:test";
import { fileURLToPath } from "node:url";

import { JSDOM } from "jsdom";
import React, { act } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { getNewsArticle } from "../../data/news/client.ts";

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

let dom;
let vite;
let createRoot;
let NewsListClient;
let NewsArticleScreen;

// 화면이 부른 getNewsPage 요청을 쌓아 두고, 테스트가 원하는 순서로 응답·실패시킨다.
const calls = [];
globalThis.__mateNewsCalls = calls;

before(async () => {
  dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", { url: "http://localhost/news" });
  Object.defineProperties(globalThis, {
    window: { configurable: true, value: dom.window },
    document: { configurable: true, value: dom.window.document },
    HTMLElement: { configurable: true, value: dom.window.HTMLElement },
    MouseEvent: { configurable: true, value: dom.window.MouseEvent },
    IS_REACT_ACT_ENVIRONMENT: { configurable: true, value: true, writable: true },
  });
  ({ createRoot } = await import("react-dom/client"));
  const mocks = {
    "@/components/ui/figma-image": `import React from "react"; export default function Image({ unoptimized, priority, ...props }) { return React.createElement("img", props); }`,
    "@/components/ui/fixture-link": `import React from "react"; export default function Link({ href, ...props }) { return React.createElement("a", { href, ...props }); }`,
    "@/components/ui/figma-page": `import React from "react"; export function FigmaPageHeading({ title }) { return React.createElement("h1", null, title); } export function PageTopButton() { return null; }`,
    "@/data/news/client": `export function getNewsPage(category, cursor, signal) { return new Promise((resolve, reject) => { globalThis.__mateNewsCalls.push({ category, cursor, signal, resolve, reject }); }); }`,
  };
  vite = await createServer({
    root: PROJECT_ROOT,
    cacheDir: path.join(tmpdir(), "mate-news-tests", "news-list-client-react.test.mjs"),
    appType: "custom",
    logLevel: "silent",
    resolve: { alias: [{ find: /^@\/(?!components\/ui\/(figma-image|fixture-link|figma-page)$|data\/news\/client$)/, replacement: `${path.join(PROJECT_ROOT, "src")}/` }] },
    server: { middlewareMode: true },
    plugins: [{
      name: "mate-news-list-mocks",
      enforce: "pre",
      resolveId(source) { return source in mocks ? `\0mate-test:${source}` : null; },
      load(id) { return id.startsWith("\0mate-test:") ? mocks[id.slice("\0mate-test:".length)] : null; },
    }],
  });
  ({ NewsListClient } = await vite.ssrLoadModule("/src/features/news/news-list-client.tsx"));
  ({ NewsArticleScreen } = await vite.ssrLoadModule("/src/features/news/news-article.tsx"));
});

after(async () => {
  await vite?.close();
  dom?.window.close();
});

const item = (id, type = "UPDATE") => ({ id: String(id), type, date: "2026.12.04", title: `소식 ${id}`, summary: "요약" });

test("공개 소식의 본문을 제목과 안내 상자, 목록, 강조 및 링크로 표시한다", async t => {
  const body = [
    "> ### 💡 핵심 정리", ">", "> - 첫째", "> - 둘째", "",
    "## 검토 순서", "", "**회사 정보**  ", "[목록으로](/news)", "",
    "3. 회사명 확인", "4. 팀원 확인", "",
    "> ### 📣 꼭 확인하세요", ">", "> 마지막 단계입니다.",
  ].join("\n");
  t.mock.method(globalThis, "fetch", async () => Response.json({ isSuccess: true, data: {
    id: 35, category: "UPDATE", title: "회사 통합", summary: "요약", body, publishedAt: "2026-05-24T00:00:00+09:00",
  } }));
  const article = await getNewsArticle("35");
  const view = JSDOM.fragment(renderToStaticMarkup(React.createElement(NewsArticleScreen, { article })));
  assert.equal(view.querySelector("h2").textContent, "검토 순서");
  assert.deepEqual([...view.querySelectorAll("blockquote ul li")].map(x => x.textContent), ["첫째", "둘째"]);
  const steps = view.querySelector("ol");
  assert.equal(steps.start, 3);
  assert.deepEqual([...steps.querySelectorAll("li")].map(x => x.textContent), ["회사명 확인", "팀원 확인"]);
  assert.deepEqual([...view.querySelectorAll("blockquote h3 img")].map(x => x.getAttribute("src")), ["/icon/24dp/important.svg", "/icon/figma/pin.png"]);
  assert.equal(view.querySelector("strong").textContent, "회사 정보");
  assert.equal(view.querySelector("strong + br + a").getAttribute("href"), "/news");
});

test("공지의 HTML 태그와 외부 이미지는 그리지 않고 이미지 설명을 남긴다", () => {
  const article = {
    ...item(4, "NOTICE"),
    body: '공지 <span id="raw">안내</span> ![자료 설명](https://example.invalid/image.png)\n\n[열기](javascript:alert)\n\n<script>문서</script>',
  };
  const view = JSDOM.fragment(renderToStaticMarkup(React.createElement(NewsArticleScreen, { article })));
  assert.equal(view.querySelector("#raw, script, img[src^='http'], a[href^='javascript']"), null);
  assert.match(view.textContent, /자료 설명/);
  assert.doesNotMatch(view.textContent, /<span|<script|example\.invalid/);
});

const titles = () => [...document.querySelectorAll("h2")].map(node => node.textContent);
const button = text => [...document.querySelectorAll("button")].find(node => node.textContent.includes(text));
async function click(node) { await act(async () => node.click()); }
async function settle(call, action) { await act(async () => { action(call); await Promise.resolve(); }); }

async function mount(run) {
  calls.length = 0;
  document.getElementById("root").replaceChildren();
  const root = createRoot(document.getElementById("root"));
  try { await act(async () => root.render(React.createElement(NewsListClient))); await run(); }
  finally { await act(async () => root.unmount()); }
}

test("탭을 바꾸면 이전 탭 요청을 취소하고 늦게 온 이전 응답은 화면에 넣지 않는다", async () => {
  await mount(async () => {
    const first = calls.at(-1);
    assert.equal(first.category, undefined);
    await click(button("공지사항"));
    assert.equal(first.signal.aborted, true);
    const notice = calls.at(-1);
    assert.equal(notice.category, "NOTICE");
    assert.equal(notice.cursor, null);
    await settle(first, call => call.resolve({ items: [item(1)], nextCursor: null }));
    assert.match(document.body.textContent, /소식을 불러오고 있어요/);
    await settle(notice, call => call.resolve({ items: [item(2, "NOTICE")], nextCursor: null }));
    assert.deepEqual(titles(), ["소식 2"]);
  });
});

test("더 보기는 nextCursor로 이어 읽어 붙이고, 실패하면 같은 커서로 다시 시도한다", async () => {
  await mount(async () => {
    const cursor = { publishedAt: "2026-12-03T16:30:00Z", id: 1 };
    await settle(calls.at(-1), call => call.resolve({ items: [item(1)], nextCursor: cursor }));
    await click(button("더 보기"));
    const more = calls.at(-1);
    assert.deepEqual(more.cursor, cursor);
    await settle(more, call => call.reject(new Error("network")));
    assert.match(document.body.textContent, /다음 소식을 불러오지 못했어요/);
    assert.deepEqual(titles(), ["소식 1"]);
    await click(button("다시 시도"));
    const retry = calls.at(-1);
    assert.notEqual(retry, more);
    assert.deepEqual(retry.cursor, cursor);
    await settle(retry, call => call.resolve({ items: [item(2)], nextCursor: null }));
    assert.deepEqual(titles(), ["소식 1", "소식 2"]);
    assert.equal(button("더 보기"), undefined);
  });
});

test("첫 페이지를 못 읽으면 오류를 보이고 다시 시도하면 처음부터 다시 읽는다", async () => {
  await mount(async () => {
    await settle(calls.at(-1), call => call.reject(new Error("network")));
    assert.match(document.body.textContent, /소식을 불러오지 못했어요/);
    await click(button("다시 시도"));
    const retry = calls.at(-1);
    assert.equal(retry.cursor, null);
    await settle(retry, call => call.resolve({ items: [], nextCursor: null }));
    assert.match(document.body.textContent, /아직 소식이 없어요/);
  });
});
