import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test, { before, after } from "node:test";
import React, { act } from "react";
import { JSDOM } from "jsdom";
import { createServer } from "vite";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const cacheDir = mkdtempSync(path.join(tmpdir(), "mate-team-fidelity-"));
let dom, vite, Join, Permissions, Tabs, createHandler, createRoot;
const stubs = {
  "next/image": 'import React from "react"; export default function Image({unoptimized,priority,fill,...props}){return React.createElement("img",props)}',
  "next/link": 'import React from "react"; export default function Link({children,...props}){return React.createElement("a",props,children)}',
  "@/features/team-preview/company-team-access": 'export function useCompanyTeamSession(){return globalThis.__teamFidelity}',
  "./company-team-access": 'export function useCompanyTeamSession(){return globalThis.__teamFidelity}',
};
before(async () => {
  dom = new JSDOM("<html><body></body></html>", { url: "http://localhost/my/team/requests" });
  for (const [key, value] of Object.entries({ window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, HTMLInputElement: dom.window.HTMLInputElement, Event: dom.window.Event, MouseEvent: dom.window.MouseEvent, IS_REACT_ACT_ENVIRONMENT: true })) Object.defineProperty(globalThis, key, { value, writable: true, configurable: true });
  ({ createRoot } = await import("react-dom/client"));
  globalThis.__teamFidelity = { accountId: 42, companyId: 77, accessToken: "test", hasPermission: () => true };
  vite = await createServer({ root: rootDir, cacheDir, appType: "custom", logLevel: "silent", server: { middlewareMode: true }, resolve: { alias: [...Object.keys(stubs).map(find => ({ find, replacement: `virtual:team:${find}` })), { find: "@", replacement: path.join(rootDir, "src") }] }, plugins: [{ name: "team-fixture-test", enforce: "pre", resolveId(id) { return id.startsWith("virtual:team:") ? `\0${id}` : null; }, load(id) { return id.startsWith("\0virtual:team:") ? stubs[id.slice("\0virtual:team:".length)] : null; } }] });
  ({ TeamSectionTabs: Tabs } = await vite.ssrLoadModule("/src/features/team-preview/team-section-tabs.tsx"));
  ({ TeamJoinRequests: Join } = await vite.ssrLoadModule("/src/features/team-preview/team-join-requests.tsx"));
  ({ CompanyPermissionSelector: Permissions } = await vite.ssrLoadModule("/src/features/team-preview/company-permission-selector.tsx"));
  ({ createCompanyFixtureHandler: createHandler } = await vite.ssrLoadModule("/src/features/reference-preview/live-fixtures/company.ts"));
});
after(async () => { await vite?.close(); dom?.window.close(); rmSync(cacheDir, { recursive: true, force: true }); });
const settle = async () => { await act(async () => { await new Promise(resolve => setTimeout(resolve, 15)); }); };
async function mount(t, scenario = "team-mixed", element = React.createElement(Join)) {
  const calls = [], handler = createHandler(scenario), host = document.createElement("div");
  t.mock.method(globalThis, "fetch", async (input, init = {}) => { const url = new URL(String(input)); calls.push({ path: url.pathname, init }); return await handler(url, init) ?? Response.json({ isSuccess: false, code: "TEST_UNKNOWN" }, { status: 501 }); });
  document.body.append(host); const root = createRoot(host);
  t.after(async () => { await act(async () => root.unmount()); host.remove(); });
  await act(async () => root.render(element)); await settle(); await settle();
  return { calls, host, root, handler };
}
const button = label => { const node = [...document.querySelectorAll("button")].find(node => node.textContent.trim() === label); assert.ok(node, `missing ${label}: ${document.body.textContent}`); return node; };
async function click(node) { await act(async () => node.dispatchEvent(new window.MouseEvent("click", { bubbles: true }))); await settle(); }
async function input(node, value) { await act(async () => { Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set.call(node, value); node.dispatchEvent(new window.Event("input", { bubbles: true })); node.dispatchEvent(new window.Event("change", { bubbles: true })); }); await settle(); }

test("actual requests screen merges invitation and application rows and approves through the versioned review dialog", async t => {
  const { calls } = await mount(t);
  assert.match(document.body.textContent, /보낸 초대와 들어온 신청을 한곳에 모아뒀어요!/);
  assert.match(document.body.textContent, /2명/);
  assert.ok(button("재발송")); await click(button("검토"));
  const dialog = document.querySelector('[role="dialog"]');
  assert.ok(dialog.className.includes("max-w-[640px]")); assert.match(dialog.textContent, /팀원으로 함께할지/);
  assert.equal(calls.some(call => call.init.method === "POST"), false);
  await click(button("승인하기"));
  const approval = calls.find(call => call.path.endsWith("/approval"));
  assert.ok(approval); assert.equal(JSON.parse(approval.init.body).expectedVersion, 1);
  assert.equal(document.querySelector('[role="dialog"]'), null);
  assert.doesNotMatch(document.body.textContent, /합류신청/);
});
test("resend and cancellation require the displayed confirmation and use the current invitation version", async t => {
  const { calls } = await mount(t, "team-invitations");
  await click(button("재발송"));
  assert.equal(calls.some(call => call.path.endsWith("/resend")), false);
  const dialog = document.querySelector('[role="dialog"]');
  await click([...dialog.querySelectorAll("button")].find(node => node.textContent.trim() === "재발송"));
  assert.equal(JSON.parse(calls.find(call => call.path.endsWith("/resend")).init.body).expectedVersion, 1);
  await click(button("초대취소"));
  assert.equal(calls.some(call => call.init.method === "DELETE"), false);
  await click(button("초대 취소하기"));
  assert.ok(calls.find(call => call.init.method === "DELETE"));
  assert.match(document.body.textContent, /아직 대기 중인 초대한 팀원이나/);
});
for (const frameId of ["3137:53069", "3137:53117"]) {
  test(`합류 요청 시안 ${frameId}은 팀원 탭을 강조한 상태로 시작하고 이후 선택한 탭을 따른다`, async t => {
    const { FigmaTeam } = await vite.ssrLoadModule("/src/features/reference-preview/figma-team.tsx");
    const { host } = await mount(t, "team", React.createElement(FigmaTeam, { frameId }));
    assert.ok(button("팀원 1").classList.contains("text-white"));
    assert.match(host.textContent, /합류신청/);
    assert.equal(host.textContent.includes("초대보냄"), frameId === "3137:53069");
    await click(button("팀원 1"));
    assert.ok(host.querySelector("table"));
    assert.doesNotMatch(host.textContent, /합류신청/);
    await click(button("팀원 신청"));
    assert.ok(button("팀원 신청").classList.contains("text-white"));
    assert.match(host.textContent, /합류신청/);
    await click(button("팀원 1"));
    assert.ok(host.querySelector("table"));
  });
}

for (const frameId of ["3137:52823", "3137:52847"]) {
  test(`빈 목록과 초대 창 시안 ${frameId}은 팀원 신청 탭으로 열린다`, async t => {
    const { FigmaTeam } = await vite.ssrLoadModule("/src/features/reference-preview/figma-team.tsx");
    const { host } = await mount(t, "team", React.createElement(FigmaTeam, { frameId }));
    assert.ok(button("팀원 신청").classList.contains("text-white"));
    assert.equal(Boolean(host.querySelector('[role="dialog"]')), frameId === "3137:52847");
  });
}

test("재발송 시안은 처음에만 예시를 표시하고 펼치거나 역할을 바꾸면 실제 선택 수를 유지한다", async t => {
  const { FigmaTeam } = await vite.ssrLoadModule("/src/features/reference-preview/figma-team.tsx");
  const { host } = await mount(t, "team", React.createElement(FigmaTeam, { frameId: "3137:52911" }));
  const dialog = host.querySelector('[role="dialog"]');
  const groups = [...dialog.querySelectorAll("button[aria-expanded]")];
  assert.equal(groups.length, 2);
  for (const group of groups) assert.match(group.textContent, /1개의 권한을 선택했어요!/);
  await click(groups[0]);
  for (const group of groups) assert.match(group.textContent, /모두 선택했어요!/);
  assert.equal(dialog.querySelectorAll('input[type="checkbox"]:not(:checked)').length, 0);
  await click(groups[0]);
  assert.match(groups[0].textContent, /모두 선택했어요!/);
  await click(button("뷰어"));
  for (const group of groups) {
    const panel = document.getElementById(group.getAttribute("aria-controls"));
    const count = panel.querySelectorAll('input[type="checkbox"]:checked').length;
    assert.ok(group.textContent.includes(`${count}개의 권한을 선택했어요!`));
  }
  await click(button("관리자"));
  for (const group of groups) assert.match(group.textContent, /모두 선택했어요!/);
});

test("invitation dialog requires an explicit position and preserves the API permission command", async t => {
  const { calls } = await mount(t, "team");
  await click(button("팀원 초대하기"));
  const dialog = document.querySelector('[role="dialog"]');
  const submit = [...dialog.querySelectorAll("button")].find(node => node.textContent.trim() === "팀원 초대하기");
  assert.equal(submit.disabled, true);
  await input(dialog.querySelector('input[placeholder="초대할 팀원명을 입력해 주세요."]'), "새 팀원");
  await input(dialog.querySelector('input[type="email"]'), "new.member@example.com");
  assert.equal(submit.disabled, true);
  await act(async () => { const select = dialog.querySelector('select[aria-label="초대 직급"]'); select.value = "2"; select.dispatchEvent(new window.Event("change", { bubbles: true })); }); await settle();
  await click(button("대리인")); await click(submit);
  const create = calls.find(call => call.path.endsWith("/membership-invitations") && call.init.method === "POST");
  assert.deepEqual(JSON.parse(create.init.body), { email: "new.member@example.com", inviteeDisplayName: "새 팀원", representative: false, positionId: 2, preset: "AGENT", extraPermissionCodes: [] });
});
test("permission accordion counts real selected leaves and retains unknown backend groups", async t => {
  const definitions = { catalogVersion: "test", categories: [{ code: "COMPANY_INFORMATION", name: "회사 정보", permissions: [{ code: "COMPANY_INFORMATION_VIEW", name: "조회", description: "조회 설명" }] }, { code: "COMPANY_VERIFICATION_AND_MERGE", name: "합치기", permissions: [{ code: "COMPANY_MERGE_REQUEST", name: "합치기", description: "합치기 설명" }] }, { code: "FUTURE", name: "서버의 새 분류", permissions: [{ code: "FUTURE_PERMISSION", name: "서버의 새 권한", description: "서버의 새 설명" }] }], presets: [{ role: "VIEWER", permissionCodes: ["COMPANY_INFORMATION_VIEW"] }] };
  let next;
  await mount(t, "team", React.createElement(Permissions, { definitions, canManagePermissions: true, extraPermissionCodes: new Set(), preset: "VIEWER", onSelectionChange: (_, extras) => { next = extras; } }));
  const group = [...document.querySelectorAll('button[aria-expanded]')].find(button => button.textContent.includes("회사 정보 권한"));
  assert.equal(group.getAttribute("aria-expanded"), "false"); assert.match(group.textContent, /1개의 권한/);
  await click(group); assert.equal(group.getAttribute("aria-expanded"), "true");
  await click(document.querySelector('button[aria-label="회사 통합 요청"]'));
  assert.ok(next.has("COMPANY_MERGE_REQUEST"));
  assert.match(document.body.textContent, /서버의 새 분류/); assert.match(document.body.textContent, /서버의 새 설명/);
});


test("team count uses totalElements, clears across company changes, and ignores stale responses", async t => {
  globalThis.__teamFidelity = { accountId: 42, companyId: 77, accessToken: "test", hasPermission: () => true };
  const host = document.createElement("div"); document.body.append(host); const root = createRoot(host);
  t.after(async () => { await act(async () => root.unmount()); host.remove(); });
  const pending = [];
  t.mock.method(globalThis, "fetch", (input) => new Promise(resolve => pending.push({ url: new URL(String(input)), resolve })));
  await act(async () => root.render(React.createElement(Tabs, { current: "members" }))); await settle();
  assert.equal(pending[0].url.searchParams.get("size"), "1");
  await act(async () => pending[0].resolve(Response.json({ isSuccess: true, data: { content: [], totalElements: 42 } }))); await settle();
  const label = () => host.querySelector('a[aria-current="page"]').textContent;
  assert.equal(label(), "팀원 42");
  globalThis.__teamFidelity = { ...globalThis.__teamFidelity, companyId: 88 };
  await act(async () => root.render(React.createElement(Tabs, { current: "members" }))); await settle();
  assert.equal(label(), "팀원");
  globalThis.__teamFidelity = { ...globalThis.__teamFidelity, companyId: 99 };
  await act(async () => root.render(React.createElement(Tabs, { current: "members" }))); await settle();
  await act(async () => pending[1].resolve(Response.json({ isSuccess: true, data: { content: [], totalElements: 88 } }))); await settle();
  assert.equal(label(), "팀원");
  await act(async () => pending[2].resolve(Response.json({ isSuccess: true, data: { content: [], totalElements: 0 } }))); await settle();
  assert.equal(label(), "팀원 0");
});
test("team count is not requested without member-list permission", async t => {
  globalThis.__teamFidelity = { accountId: 42, companyId: 77, accessToken: "test", hasPermission: () => false };
  const { calls, host } = await mount(t, "team", React.createElement(Tabs, { current: "positions" }));
  assert.equal(calls.length, 0); assert.equal(host.querySelector('a[href="/my/team"]'), null);
  globalThis.__teamFidelity = { ...globalThis.__teamFidelity, hasPermission: () => true };
});
