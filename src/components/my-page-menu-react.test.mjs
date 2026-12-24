import assert from "node:assert/strict";
import path from "node:path";
import test, { after, before } from "node:test";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import React, { act } from "react";
import { createServer } from "vite";

const project = fileURLToPath(new URL("../../", import.meta.url));
const stubs = {
  "@/lib/fixture-aware-router": "export function useRouter() { return { push() {}, replace() {} }; }",
  "@/components/ui/figma-image": "export default function Image() { return null; }",
  "@/components/ui/fixture-link": 'import React from "react"; export default function Link({ children, ...props }) { return React.createElement("a", props, children); }',
  "@/features/auth/session/auth-session-provider": "export function useAuthSession() { return globalThis.__menuTest; }",
  "@/data/bid-alerts/client": "export function getBidAlerts() { return new Promise(() => {}); } export function releaseBidAlerts() {}",
  "@/data/company-team/client": "export function getCurrentCompanyPermissions() { return new Promise(() => {}); }",
};
let dom, vite, createRoot, screens;

before(async () => {
  dom = new JSDOM("<body></body>", { url: "http://localhost/my/settings" });
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true });
  ({ createRoot } = await import("react-dom/client"));
  vite = await createServer({
    root: project, appType: "custom", logLevel: "silent", server: { middlewareMode: true },
    resolve: { alias: [
      ...Object.keys(stubs).map(find => ({ find, replacement: "virtual:" + find })),
      { find: "@", replacement: path.join(project, "src") },
    ] },
    plugins: [{
      name: "my-page-menu", enforce: "pre",
      resolveId(source) { return source.startsWith("virtual:") ? "\0" + source : null; },
      load(id) { return id.startsWith("\0virtual:") ? stubs[id.slice(9)] : null; },
    }],
  });
  screens = {
    "설정 및 관리": (await vite.ssrLoadModule("/src/features/settings/settings-screen.tsx")).SettingsScreen,
    "알림 설정 공고": (await vite.ssrLoadModule("/src/features/bid-alerts/bid-alert-board.tsx")).BidAlertBoard,
  };
});
after(async () => { await vite?.close(); dom?.window.close(); delete globalThis.__menuTest; });

async function menu(screen, companyContext) {
  globalThis.__menuTest = {
    status: "authenticated", logout: async () => {}, refreshAuthentication: async () => {},
    authentication: { account: { id: 1, email: "user@example.com" }, accessToken: "token", companyContext },
  };
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  await act(async () => root.render(React.createElement(screens[screen])));
  const labels = [...host.querySelectorAll('nav[aria-label="마이페이지 메뉴"] a')].map(link => link.textContent);
  await act(async () => root.unmount());
  host.remove();
  return labels;
}

for (const screen of ["설정 및 관리", "알림 설정 공고"]) {
  test(`${screen} 화면은 소속 회사가 없으면 팀원과 회사 통합 메뉴를 보이지 않는다`, async () => {
    assert.deepEqual(await menu(screen, null), ["나의 회사 정보", "알림 설정 공고", "설정 및 관리"]);
  });

  test(`${screen} 화면은 소속 회사가 있으면 모든 메뉴를 보인다`, async () => {
    assert.deepEqual(await menu(screen, { companyId: 7, role: "OWNER" }), ["나의 회사 정보", "함께하는 팀원", "나의 회사 통합", "알림 설정 공고", "설정 및 관리"]);
  });
}
