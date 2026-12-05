import assert from "node:assert/strict";
import path from "node:path";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import test, { after, before } from "node:test";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { createServer } from "vite";

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
let vite, dom, cacheDir, AppVersionNotice;

before(async () => {
  dom = new JSDOM("<!doctype html><body><div id='root'></div></body>", { url: "https://local.mate-bid.com/" });
  Object.defineProperties(globalThis, {
    window: { configurable: true, value: dom.window },
    document: { configurable: true, value: dom.window.document },
    Node: { configurable: true, value: dom.window.Node },
    HTMLElement: { configurable: true, value: dom.window.HTMLElement },
    IS_REACT_ACT_ENVIRONMENT: { configurable: true, value: true, writable: true },
  });
  cacheDir = await mkdtemp(path.join(tmpdir(), "mate-app-version-test-"));
  vite = await createServer({
    root: PROJECT_ROOT, cacheDir, appType: "custom", logLevel: "silent", server: { middlewareMode: true },
    resolve: { alias: [{ find: /^next\/navigation$/, replacement: "virtual:app-version:navigation" }, { find: "@", replacement: path.join(PROJECT_ROOT, "src") }] },
    plugins: [{
      name: "app-version-navigation", enforce: "pre",
      resolveId(id) { if (id === "virtual:app-version:navigation") return "\0" + id; },
      // 실제 라우터 대신 테스트가 정한 경로를 돌려준다.
      load(id) { if (id === "\0virtual:app-version:navigation") return "export function usePathname(){return globalThis.__appVersionPathname ?? '/';}"; },
    }],
  });
  ({ AppVersionNotice } = await vite.ssrLoadModule("/src/features/app-version/app-version-notice.tsx"));
});
after(async () => { await vite?.close(); dom?.window.close(); if (cacheDir) await rm(cacheDir, { recursive: true, force: true }); });

async function render(appVersion, data, pathname = "/") {
  globalThis.__appVersionPathname = pathname;
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; return { ok: true, status: 200, json: async () => ({ isSuccess: true, data }) }; };
  document.body.innerHTML = "<div id='root'></div>";
  const root = createRoot(document.getElementById("root"));
  try {
    await act(async () => { root.render(React.createElement(AppVersionNotice, { appVersion })); });
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
  } finally { globalThis.fetch = original; }
  return { root, calls: () => calls };
}

test("최소 지원 버전보다 낮으면 닫을 수 없는 업데이트 화면을 보여 준다", async () => {
  const { root } = await render("1.0.0", { latestVersion: "2.0.0", minimumVersion: "1.5.0" });
  const dialog = document.querySelector("[role=alertdialog]");
  assert.match(dialog.textContent, /업데이트가 필요해요/);
  assert.equal(document.querySelector("[aria-label='새 버전 안내 닫기']"), null);
  assert.deepEqual([...dialog.querySelectorAll("button")].map(button => button.textContent), ["새로고침"]);
  assert.equal(document.activeElement.textContent, "새로고침");
  assert.equal(document.body.style.overflow, "hidden");
  await act(async () => { dialog.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true })); });
  assert.equal(document.activeElement.textContent, "새로고침");
  act(() => root.unmount());
  assert.equal(document.body.style.overflow, "");
});

test("최신 버전보다만 낮으면 안내 띠를 보여 주고 닫으면 사라진다", async () => {
  const { root } = await render("1.5.0", { latestVersion: "2.0.0", minimumVersion: "1.5.0" });
  assert.match(document.querySelector("[role=status]").textContent, /새 버전이 있어요/);
  await act(async () => { document.querySelector("[aria-label='새 버전 안내 닫기']").dispatchEvent(new window.MouseEvent("click", { bubbles: true })); });
  assert.equal(document.querySelector("[role=status]"), null);
  act(() => root.unmount());
});

test("최신 버전이거나 값이 없으면 아무것도 보여 주지 않는다", async () => {
  for (const data of [{ latestVersion: "2.0.0", minimumVersion: "1.0.0" }, { latestVersion: null, minimumVersion: null }]) {
    const { root } = await render("2.0.0", data);
    assert.equal(document.getElementById("root").innerHTML, "");
    act(() => root.unmount());
  }
});

test("앱 버전이 없으면 서버를 부르지 않는다", async () => {
  const { root, calls } = await render(undefined, { latestVersion: "9.0.0", minimumVersion: "9.0.0" });
  assert.equal(calls(), 0);
  assert.equal(document.getElementById("root").innerHTML, "");
  act(() => root.unmount());
});

test("미리보기 화면에서는 서버를 부르지 않고 안내도 보여 주지 않는다", async () => {
  for (const pathname of ["/preview", "/preview/live/alarms"]) {
    const { root, calls } = await render("1.0.0", { latestVersion: "9.0.0", minimumVersion: "9.0.0" }, pathname);
    assert.equal(calls(), 0);
    assert.equal(document.getElementById("root").innerHTML, "");
    act(() => root.unmount());
  }
});
