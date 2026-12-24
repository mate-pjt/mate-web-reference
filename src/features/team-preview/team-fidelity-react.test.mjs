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
  globalThis.__teamFidelity = { accountId: 42, companyId: 77, accessToken: "test", hasPermission: () => true, refreshMemberCount: () => {} };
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
async function input(node, value) { await act(async () => { Object.getOwnPropertyDescriptor(Object.getPrototypeOf(node), "value").set.call(node, value); node.dispatchEvent(new window.Event("input", { bubbles: true })); node.dispatchEvent(new window.Event("change", { bubbles: true })); }); await settle(); }

test("actual requests screen merges invitation and application rows and approves through the versioned review dialog", async t => {
  const { calls } = await mount(t);
  assert.match(document.body.textContent, /보낸 초대와 들어온 신청을 한곳에 모아뒀어요!/);
  assert.match(document.body.textContent, /2명/);
  assert.ok(button("재발송")); await click(button("검토"));
  const dialog = document.querySelector('[role="dialog"]');
  assert.ok(dialog.className.includes("max-w-[640px]")); assert.match(dialog.textContent, /팀원으로 함께할지/);
  assert.equal(calls.some(call => call.init.method === "POST"), false);
  await input(dialog.querySelector("textarea"), "승인에는 포함하지 않는 내용");
  await click(button("승인하기"));
  const approval = calls.find(call => call.path.endsWith("/approval"));
  assert.ok(approval); assert.equal(JSON.parse(approval.init.body).expectedVersion, 1);
  assert.equal("reason" in JSON.parse(approval.init.body), false);
  assert.equal(calls.some(call => call.path.endsWith("/rejection")), false);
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
test("직급 미리보기에서 삭제한 직급의 편집만 종료하고 다른 입력은 유지한다", async t => {
  const { FigmaTeam } = await vite.ssrLoadModule("/src/features/reference-preview/figma-team.tsx");
  const { host } = await mount(t, "team", React.createElement(FigmaTeam, { frameId: "3137:53288" }));
  const field = host.querySelector('input[aria-label="직급 이름"]');
  const row = name => [...host.querySelectorAll("strong")].find(node => node.textContent === name)?.parentElement;
  const action = (name, label) => [...row(name).querySelectorAll("button")].find(node => node.textContent === label);

  await input(field, "대리");
  await click(action("사원", "삭제"));
  assert.equal(field.value, "대리");
  await click(button("직급 추가"));
  await input(field, "과장");
  await click(button("직급 추가"));

  await click(action("과장", "이름변경"));
  await input(field, "차장");
  await click(action("대리", "삭제"));
  assert.equal(field.value, "차장");
  await click(button("이름 저장"));
  assert.ok(row("차장"));
  assert.equal(row("과장"), undefined);

  await click(action("차장", "이름변경"));
  await input(field, "부장");
  await click(action("차장", "삭제"));
  assert.equal(field.value, "");
  assert.equal(button("직급 추가").disabled, true);
  assert.equal(row("차장"), undefined);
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
  t.mock.method(globalThis, "fetch", (input) => String(input).includes("/membership-change-requests")
    ? Promise.resolve(Response.json({ isSuccess: true, data: { content: [], totalElements: 0 } }))
    : new Promise(resolve => pending.push({ url: new URL(String(input)), resolve })));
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
for (const [reason, mine, company, visible] of [
  ["받은 요청과 회사 요청이 모두 없으면", 0, 0, false],
  ["받은 요청이 있으면", 1, 0, true],
  ["회사 요청이 있으면", 0, 1, true],
  ["회사 요청을 볼 권한이 없으면", 0, 403, false],
  ["요청 목록을 확인하지 못하면", 500, 0, true],
]) {
  test(`${reason} 변경 요청 링크를 ${visible ? "보여 준다" : "숨긴다"}`, async t => {
    globalThis.__teamFidelity = { accountId: 42, companyId: 77, accessToken: "test", hasPermission: () => true };
    const host = document.createElement("div"); document.body.append(host); const root = createRoot(host);
    t.after(async () => { await act(async () => root.unmount()); host.remove(); });
    const reply = value => value >= 400
      ? Response.json({ isSuccess: false, code: "TEST" }, { status: value })
      : Response.json({ isSuccess: true, data: { content: [], totalElements: value } });
    t.mock.method(globalThis, "fetch", async input => {
      const { pathname } = new URL(String(input));
      return reply(pathname === "/api/v1/me/membership-change-requests" ? mine : pathname.endsWith("/membership-change-requests") ? company : 2);
    });
    await act(async () => root.render(React.createElement(Tabs, { current: "members" }))); await settle();
    assert.equal(Boolean(host.querySelector('a[href$="/my/team/change-requests"]')), visible);
  });
}
test("team count is not requested without member-list permission", async t => {
  globalThis.__teamFidelity = { accountId: 42, companyId: 77, accessToken: "test", hasPermission: () => false };
  const { calls, host } = await mount(t, "team", React.createElement(Tabs, { current: "positions" }));
  assert.equal(calls.some(call => call.path.endsWith("/members")), false); assert.equal(host.querySelector('a[href="/my/team"]'), null);
  globalThis.__teamFidelity = { ...globalThis.__teamFidelity, hasPermission: () => true };
});

test("시안에서 승인한 신청자의 직급과 역할을 팀원 탭과 목록에 반영한다", async t => {
  const { FigmaTeam } = await vite.ssrLoadModule("/src/features/reference-preview/figma-team.tsx");
  await mount(t, "team", React.createElement(FigmaTeam, { frameId: "4054:77166" }));
  assert.ok(button("팀원 1"));
  await click(button("승인하기"));
  assert.ok(button("팀원 2"));
  const rows = document.querySelectorAll("tbody tr");
  assert.equal(rows.length, 2);
  assert.match(rows[1].textContent, /박상훈상.*sjhty@gmail\.com.*사원.*뷰어/);
  await click(button("팀원 신청"));
  assert.doesNotMatch(document.body.textContent, /검토/);
});

test("팀원 검토창에서 사유를 입력하면 별도 창 없이 한 번만 거절한다", async t => {
  const { calls } = await mount(t);
  await click(button("검토"));
  const reason = document.querySelector("textarea");
  const reject = button("거절하기");
  assert.ok(reason);
  assert.equal(reason.maxLength, 150);
  assert.match(document.body.textContent, /0\/150/);
  assert.equal(reject.disabled, true);
  assert.equal(button("승인하기").disabled, false);
  await input(reason, "  ");
  assert.equal(reject.disabled, true);
  await input(reason, "가".repeat(150));
  assert.equal(reject.disabled, false);
  assert.match(document.body.textContent, /150\/150/);
  await input(reason, " 다른 회사의 신청이에요 ");
  assert.equal(document.querySelectorAll('[role="dialog"]').length, 1);
  assert.equal(calls.some(call => call.init.method === "POST"), false);
  await click(reject);
  const submissions = calls.filter(call => call.init.method === "POST");
  assert.equal(submissions.length, 1);
  assert.match(submissions[0].path, /\/rejection$/);
  assert.deepEqual(JSON.parse(submissions[0].init.body), { expectedVersion: 1, reason: "다른 회사의 신청이에요" });
  assert.equal(document.querySelector('[role="dialog"]'), null);
});

test("시안의 팀원 검토창을 거절로 닫으면 처음의 스크롤 설정으로 복구한다", async t => {
  const { FigmaTeam } = await vite.ssrLoadModule("/src/features/reference-preview/figma-team.tsx");
  document.body.style.overflow = "auto";
  t.after(() => { document.body.style.overflow = ""; });
  await mount(t, "team", React.createElement(FigmaTeam, { frameId: "4054:77166" }));
  assert.equal(document.querySelector("textarea"), null);
  await click(button("대표자"));
  assert.equal(document.body.style.overflow, "hidden");
  await input(document.querySelector("textarea"), "다른 회사의 신청이에요");
  await click(button("거절하기"));
  assert.equal(document.querySelectorAll('[role="dialog"]').length, 0);
  assert.equal(document.body.style.overflow, "auto");
  assert.ok(button("팀원 1"));
});

for (const extra of [false, true]) {
  test(`시안에서 ${extra ? "팀원 초대를 추가한" : "기본"} 뷰어 승인 뒤 상세에 실제 선택한 권한과 개수만 표시한다`, async t => {
    const { FigmaTeam } = await vite.ssrLoadModule("/src/features/reference-preview/figma-team.tsx");
    await mount(t, "team", React.createElement(FigmaTeam, { frameId: "4054:77166" }));
    const group = title => [...document.querySelectorAll("button[aria-expanded]")].find(el => el.textContent.includes(title));
    if (extra) {
      await click(group("팀원 관리 권한"));
      await click(document.querySelector('button[aria-label="팀원 초대"]'));
    }
    await click(button("승인하기"));
    const member = [...document.querySelectorAll("tbody tr")].find(row => row.textContent.includes("박상훈상"));
    await click(member.querySelector("button"));
    assert.equal(button("뷰어").getAttribute("aria-pressed"), "true");
    for (const [title, expected] of [
      ["팀원 관리 권한", extra ? ["팀원 목록 조회", "팀원 초대"] : ["팀원 목록 조회"]],
      ["회사 정보 권한", ["회사 정보 조회"]],
    ]) {
      const toggle = group(title);
      assert.ok(toggle.textContent.includes(`${expected.length}개의 권한`), toggle.textContent);
      await click(toggle);
      const choices = [...document.getElementById(toggle.getAttribute("aria-controls")).querySelectorAll('input[type="checkbox"], [role="checkbox"]')];
      assert.deepEqual(choices.filter(choice => choice.checked || choice.getAttribute("aria-checked") === "true").map(choice => choice.getAttribute("aria-label")), expected);
      assert.ok(choices.every(choice => choice.disabled));
    }
  });
}
