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
let vite, dom, cacheDir, AppVersionNotice, ServiceVersionInfo;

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
  ({ ServiceVersionInfo } = await vite.ssrLoadModule("/src/features/settings/service-version-info.tsx"));
});
after(async () => { await vite?.close(); dom?.window.close(); if (cacheDir) await rm(cacheDir, { recursive: true, force: true }); });

function render(appVersion, data, pathname) {
  return renderComponent(React.createElement(AppVersionNotice, { appVersion }), data, pathname);
}

async function renderComponent(element, data, pathname = "/") {
  globalThis.__appVersionPathname = pathname;
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; return { ok: true, status: 200, json: async () => ({ isSuccess: true, data }) }; };
  document.body.innerHTML = "<div id='root'></div>";
  const root = createRoot(document.getElementById("root"));
  try {
    await act(async () => { root.render(element); });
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

test("서비스 이용안내는 빌드 버전을 표시하고 서버의 최신 버전과 같을 때만 최신이라고 안내한다", async () => {
  for (const [appVersion, latestVersion, expected] of [
    ["1.2.0", "1.2", "최신 버전을 사용하고 있어요. (v1.2.0)"],
    ["1.9", "1.10", "새 버전이 있어요. (현재 v1.9)"],
    ["1.3", "1.2", "현재 버전은 v1.3이에요."],
    ["1.2", null, "최신 버전을 확인할 수 없어요. (v1.2)"],
    ["1.2", "잘못된 값", "최신 버전을 확인할 수 없어요. (v1.2)"],
  ]) {
    const { root, calls } = await renderComponent(React.createElement(ServiceVersionInfo, { appVersion }), { latestVersion, minimumVersion: null });
    assert.equal(calls(), 1);
    assert.equal(document.querySelector("[role=status]").textContent, expected);
    act(() => root.unmount());
  }
});

test("서비스 이용안내는 조회에 실패해도 현재 버전을 표시하고 빌드 버전이 없으면 조회하지 않는다", async () => {
  for (const appVersion of ["1.2", "", "v1.2"]) {
    const { root, calls } = await renderComponent(React.createElement(ServiceVersionInfo, { appVersion }), null);
    assert.equal(calls(), appVersion === "1.2" ? 1 : 0);
    assert.equal(document.querySelector("[role=status]").textContent, appVersion === "1.2" ? "최신 버전을 확인할 수 없어요. (v1.2)" : "현재 버전을 확인할 수 없어요.");
    act(() => root.unmount());
  }
});

test("서비스 이용안내 미리보기는 서버를 부르지 않고 시안의 버전을 보여 준다", async () => {
  for (const [pathname, preview] of [["/preview/my/settings/service", true], ["/preview/live/my/settings/service", false]]) {
    const { root, calls } = await renderComponent(React.createElement(ServiceVersionInfo, { preview, appVersion: "1.0" }), null, pathname);
    assert.equal(calls(), 0);
    assert.equal(document.querySelector("[role=status]").textContent, "최신 버전을 사용하고 있어요. (v1.2.0)");
    act(() => root.unmount());
  }
});
