import assert from "node:assert/strict";
import path from "node:path";
import test, { before, after } from "node:test";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { createServer } from "vite";

let dom, vite, Board;
const rootPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const mocks = {
  "@/lib/fixture-aware-router": 'export function useRouter(){return {push(){},replace(){},refresh(){},back(){}};}',
  "@/components/ui/figma-image": 'import React from "react"; export default function Image({src,alt}) { return React.createElement("img", {src,alt}); }',
  "@/components/ui/fixture-link": 'import React from "react"; export default function Link({children,...p}) { return React.createElement("a",p,children); }',
  "@/components/icons": 'export function RightArrowIcon() { return null; }',
  "@/components/ui/figma-page": 'import React from "react"; export function FigmaPageHeading(){return null;} export function FigmaToast({children}){return React.createElement("p",null,children);}',
  "@/components/my-page-shell": 'import React from "react"; export function MyPageShell({children}){return React.createElement("main",null,children);}',
  "@/components/ui/reference-controls": 'import React from "react"; export function ActionButton({children,tone,...p}){return React.createElement("button",p,children);}',
  "@/components/ui/reference-dialog": 'import React from "react"; export function ReferenceDialog({children,title,footer}){return React.createElement("section",{role:"dialog"},title,children,footer);}',
  "@/features/auth/session/auth-session-provider": 'export function useAuthSession(){return globalThis.__alertTest.session;}',
  "@/data/bid-alerts/client": 'export function getBidAlerts(...args){return globalThis.__alertTest.list(...args);} export function releaseBidAlerts(...args){return globalThis.__alertTest.release(...args);}',
  "@/data/bids/detail-reader": 'export function loadPublicBidDetail(){return Promise.reject(Error("no detail"));}',
  "@/data/company-profile/client": 'export function getCompanyProfileChangeProposals(){return Promise.resolve({items:[]});}',
};
before(async () => {
  dom = new JSDOM("<html><body></body></html>", { url: "http://localhost/my/alerts" });
  Object.defineProperties(globalThis, { window: { configurable: true, value: dom.window }, document: { configurable: true, value: dom.window.document }, HTMLElement: { configurable: true, value: dom.window.HTMLElement }, MouseEvent: { configurable: true, value: dom.window.MouseEvent }, IS_REACT_ACT_ENVIRONMENT: { configurable: true, value: true } });
  vite = await createServer({ root: rootPath, appType: "custom", logLevel: "silent", resolve: { alias: [...Object.keys(mocks).map(find => ({ find, replacement: "virtual:alert-test:" + find })), { find: "@", replacement: path.join(rootPath, "src") }] }, server: { middlewareMode: true }, plugins: [{ name: "alert-release-tests", enforce: "pre", resolveId(id) { if (id.startsWith("virtual:alert-test:")) return "\0" + id; }, load(id) { if (id.startsWith("\0virtual:alert-test:")) return mocks[id.slice("\0virtual:alert-test:".length)]; } }] });
  Board = (await vite.ssrLoadModule("/src/features/bid-alerts/bid-alert-board.tsx")).BidAlertBoard;
});
after(async () => { await vite?.close(); dom?.window.close(); delete globalThis.__alertTest; });

const counts = total => ({ total, general: total, corrected: 0, closed: 0, resultCompleted: 0 });
const alert = id => ({ bidNoticeId: id, bidNtceNo: "R" + id, bidNtceOrd: "000", noticeName: "공고" + id, category: "GENERAL", status: "NORMAL", progressState: "OPEN", bidBeginAt: null, bidCloseAt: null, openAt: null, registeredAt: `2026-10-19T01:00:0${id}Z` });
function fixture(ids) {
  const state = { ids: [...ids], releases: [] };
  return Object.assign(state, {
    session: { status: "authenticated", authentication: { account: { id: 1 }, accessToken: "token-1" }, refreshAuthentication: async () => {} },
    list: async (token, category) => ({ category, page: 0, size: 20, totalPages: 1, totalElements: state.ids.length, content: category === "GENERAL" ? state.ids.map(alert) : [], counts: counts(state.ids.length) }),
  });
}
async function mount() { const host = document.createElement("div"); document.body.replaceChildren(host); const root = createRoot(host); await act(async () => { root.render(React.createElement(Board)); }); await settle(); return root; }
async function settle(fn = () => {}) { await act(async () => { await fn(); await new Promise(resolve => setTimeout(resolve, 0)); }); }
function button(text) { const result = [...document.querySelectorAll("button")].find(b => b.textContent.trim() === text); assert.ok(result, `button ${text}`); return result; }
async function click(element) { await settle(() => element.dispatchEvent(new MouseEvent("click", { bubbles: true }))); }
const cards = () => document.querySelectorAll("article").length;

test("선택 해제는 고른 공고만 한 요청으로 해제하고 응답 counts로 배지를 바꾼다", async () => {
  const h = globalThis.__alertTest = fixture([1, 2, 3, 4]);
  h.release = async (token, target) => { h.releases.push({ token, target }); return { releasedCount: 2, counts: counts(2) }; };
  const root = await mount();
  assert.equal(cards(), 4);
  await click(button("편집"));
  assert.equal(button("선택 해제").disabled, true);
  await click(document.querySelector('[aria-label="공고1 1 선택"]'));
  await click(document.querySelector('[aria-label="공고3 3 선택"]'));
  await click(button("선택 해제"));
  assert.match(document.body.textContent, /공고 알림을 해제할까요\?/);
  await click(button("해제하기"));
  assert.deepEqual(h.releases, [{ token: "token-1", target: { scope: "SELECTED", bidNoticeIds: [1, 3] } }]);
  assert.equal(cards(), 2);
  assert.ok(button("전체2"));
  assert.match(document.body.textContent, /공고 알림을 해제했어요/);
  await settle(() => root.unmount());
});

test("전체 해제는 ALL 범위로 요청하고 목록과 배지를 비운다", async () => {
  const h = globalThis.__alertTest = fixture([1, 2, 3]);
  h.release = async (token, target) => { h.releases.push(target); return { releasedCount: 3, counts: counts(0) }; };
  const root = await mount();
  await click(button("편집"));
  await click(button("전체 해제"));
  assert.match(document.body.textContent, /모든 공고 알림을 해제할까요\?/);
  assert.match(document.body.textContent, /화면에 불러오지 않은 공고까지 모두 해제돼요/);
  await click(button("해제하기"));
  assert.deepEqual(h.releases, [{ scope: "ALL" }]);
  assert.equal(cards(), 0);
  assert.match(document.body.textContent, /아직 설정된 알림이 없어요/);
  await settle(() => root.unmount());
});

test("서버가 400으로 거절하면 1,000개 상한 안내를 보여 주고 목록을 그대로 둔다", async () => {
  const h = globalThis.__alertTest = fixture([1, 2]);
  h.release = async () => { throw new Error("ALERT_HTTP_400"); };
  const root = await mount();
  await click(button("편집"));
  await click(button("전체선택"));
  await click(button("선택 해제"));
  await click(button("해제하기"));
  assert.match(document.querySelector('[role="alert"]').textContent, /한 번에 최대 1,000개까지 해제할 수 있어요/);
  assert.equal(cards(), 2);
  assert.ok(button("전체2"));
  h.release = async () => { throw new Error("ALERT_HTTP_500"); };
  await click(button("해제하기"));
  assert.match(document.querySelector('[role="alert"]').textContent, /공고 알림을 해제하지 못했어요/);
  await settle(() => root.unmount());
});
