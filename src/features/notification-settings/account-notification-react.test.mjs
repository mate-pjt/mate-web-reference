import assert from "node:assert/strict";
import path from "node:path";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import test, { after, before } from "node:test";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import React, { act } from "react";
import { createServer } from "vite";

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
let createRoot, FigmaNotificationSettings, NotificationEmailApiError;
let vite, dom, cacheDir, NotificationBell, NotificationEmailSettings, NotificationPreferences;
const mocks = {
  "next/image": 'import React from "react"; export default function Image({unoptimized,...props}) {return React.createElement("img",props);}',
  "next/navigation": 'export function useRouter() { return globalThis.accountTest.router; }',
  "next/link": 'import React from "react"; export default function Link({href,children,...props}) {return React.createElement("a",{href,...props},children);}',
  "@/components/ui/figma-image": 'import React from "react"; export default function Image({unoptimized,...props}) {return React.createElement("img",props);}',
  "@/features/auth/session/auth-session-provider": 'export function useAuthSession() {return globalThis.accountTest.auth;}',
  "@/features/notifications/notification-realtime-provider": 'export function useNotificationRealtime() {return globalThis.accountTest.realtime;}',
  "@/components/ui/toast": 'export function showToast(message) {globalThis.accountTest.toasts.push(message);}',
  "@/components/ui/checkbox": 'import React from "react"; export function CheckboxSquare({ariaLabel,checked,disabled,onCheckedChange,role}) {return React.createElement("button",{"aria-label":ariaLabel,"aria-checked":checked,role,disabled,type:"button",onClick:()=>onCheckedChange(!checked)},ariaLabel);}',
  "@/data/notifications/client": 'export function getMyNotifications(...args) {return globalThis.accountTest.list(...args);} export function markMyNotificationRead(...args) {return globalThis.accountTest.read(...args);}',
  "@/data/bid-alerts/client": 'export function getMatchedEmailSetting(...args) {return globalThis.accountTest.getMatched(...args);} export function setMatchedEmailSetting(...args) {return globalThis.accountTest.setMatched(...args);} export function getNotificationSetting(...args) {return globalThis.accountTest.getSetting(...args);} export function setDetailAlertsEnabled(...args) {return globalThis.accountTest.setDetail(...args);} export function setNightAlertsEnabled(...args) {return globalThis.accountTest.setNight(...args);}',
  "@/data/notification-email-settings/client": 'export class NotificationEmailApiError extends Error {} export function getNotificationEmailSetting(...args) {return globalThis.accountTest.getEmails(...args);} export function changeNotificationEmailRecipient(...args) {return globalThis.accountTest.setEmail(...args);} export function startNotificationEmailVerification(...args) {return globalThis.accountTest.startVerification(...args);} export function resendNotificationEmailVerification(...args) {return globalThis.accountTest.resendVerification(...args);} export function confirmNotificationEmailVerification(...args) {return globalThis.accountTest.confirmVerification(...args);}',
};

before(async () => {
  dom = new JSDOM("<!doctype html><body><div id='root'></div></body>", { url: "https://local.mate-bid.com/alarms" });
  Object.defineProperties(globalThis, {
    window: { configurable: true, value: dom.window },
    document: { configurable: true, value: dom.window.document },
    Node: { configurable: true, value: dom.window.Node },
    HTMLElement: { configurable: true, value: dom.window.HTMLElement },
    IS_REACT_ACT_ENVIRONMENT: { configurable: true, value: true, writable: true },
  });
  ({ createRoot } = await import("react-dom/client"));
  cacheDir = await mkdtemp(path.join(tmpdir(), "mate-account-test-"));
  vite = await createServer({
    root: PROJECT_ROOT, cacheDir, appType: "custom", logLevel: "silent", server: { middlewareMode: true },
    resolve: { alias: [...Object.keys(mocks).map(source => ({ find: source, replacement: "virtual:account:" + source })), { find: "@", replacement: path.join(PROJECT_ROOT, "src") }] },
    plugins: [{
      name: "account-contract-tests", enforce: "pre",
      resolveId(source) { return source.startsWith("virtual:account:") ? "\0account:" + source.slice(16) : null; },
      load(id) { return id.startsWith("\0account:") ? mocks[id.slice(9)] : null; },
    }],
  });
  ({ NotificationBell } = await vite.ssrLoadModule("/src/components/alarms/notification-bell.tsx"));
  ({ NotificationEmailSettings } = await vite.ssrLoadModule("/src/features/notification-settings/notification-email-settings.tsx"));
  ({ NotificationEmailApiError } = await vite.ssrLoadModule("@/data/notification-email-settings/client"));
  ({ FigmaNotificationSettings } = await vite.ssrLoadModule("/src/features/reference-preview/figma-notification-settings.tsx"));
  ({ NotificationPreferences } = await vite.ssrLoadModule("/src/features/notification-settings/notification-preferences.tsx"));
});
after(async () => { await vite?.close(); dom?.window.close(); if (cacheDir) await rm(cacheDir, { recursive: true, force: true }); });

function notification(id = 1) { return { notificationId: id, type: "BID_NOTICE_CORRECTED", resourceId: 10, title: "공고 " + id, body: "정정 안내", actionPath: "/bid-notices/10", createdAt: "2026-10-19T00:00:00Z", readAt: null }; }
function settings(account = "A") { return { signupEmail: account + "@example.com", alternateEmail: "alternate-" + account + "@example.com", recipientType: "SIGNUP_EMAIL", recipientEmail: account + "@example.com" }; }
function deferred() { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; }
function setup() {
  document.body.innerHTML = "<div id='root'></div>";
  const state = {
    auth: { status: "authenticated", authentication: { accessToken: "A", account: { id: 1, email: "A@example.com" } } },
    realtime: { resyncRevision: 0, requestResync: () => { state.resyncs++; } },
    resyncs: 0, routes: [], toasts: [],
    router: { push: path => state.routes.push(path) },
    list: async () => ({ content: [notification()] }),
    read: async () => ({ ...notification(), readAt: "2026-10-19T01:00:00Z" }),
    getEmails: async token => settings(token),
    setEmail: async token => ({ ...settings(token), recipientType: "ALTERNATE_EMAIL" }),
    getMatched: async () => ({ enabled: false, changedAt: null }),
    setMatched: async (_token, enabled) => ({ enabled }),
    nightCalls: [],
    getSetting: async () => ({ detailAlertsEnabled: true, nightAlertsEnabled: false, detailAlertsChangedAt: null, nightAlertsChangedAt: null }),
    setNight: async (token, enabled) => { state.nightCalls.push([token, enabled]); return { detailAlertsEnabled: true, nightAlertsEnabled: enabled }; },
    startVerification: async () => ({ verificationId: "id", expiresAt: new Date(Date.now() + 180_000).toISOString(), resendAvailableAt: new Date(Date.now() + 60_000).toISOString() }),
  };
  globalThis.accountTest = state;
  return state;
}
function otherAccount(state) { state.auth = { status: "authenticated", authentication: { accessToken: "B", account: { id: 2, email: "B@example.com" } } }; }
function button(label) {
  const buttons = [...document.querySelectorAll("button")];
  const result = buttons.find(el => el.getAttribute("aria-label") === label)
    ?? buttons.find(el => el.textContent.trim() === label);
  assert.ok(result, label);
  return result;
}
async function click(el) { await act(async () => { el.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true })); }); }
async function flush() { for (let i=0; i<4; i++) await act(async () => new Promise(resolve => setImmediate(resolve))); }
async function render(root, Component, props = {}) { await act(async () => root.render(React.createElement(Component, props))); await flush(); }

test("open bell reloads on realtime revision and exposes read failure before retry navigation", async () => {
  const state = setup(); let lists = 0; let reads = 0;
  state.list = async () => ({ content: [notification(++lists)] });
  state.read = async () => { if (++reads === 1) throw new Error("offline"); return { ...notification(2), readAt: "2026-10-19T01:00:00Z" }; };
  const root = createRoot(document.getElementById("root"));
  try {
    await render(root, NotificationBell, { unreadCount: 1 });
    await click(button("읽지 않은 알림 1개")); await flush();
    assert.match(document.body.textContent, /공고 1/);
    state.realtime = { ...state.realtime, resyncRevision: 1 };
    await render(root, NotificationBell, { unreadCount: 2 });
    assert.match(document.body.textContent, /공고 2/);
    await click(document.querySelector('a[href="/bids/10"]'));
    assert.match(document.body.textContent, /읽음 처리에 실패/);
    assert.deepEqual(state.routes, []);
    assert.ok([...document.querySelectorAll("a")].some(el => el.textContent === "읽음 처리 없이 열기"));
    await click([...document.querySelectorAll('a[href="/bids/10"]')].find(el => el.textContent.includes("공고 2")));
    assert.deepEqual(state.routes, ["/bids/10"]); assert.equal(state.resyncs, 1);
  } finally { await act(async () => root.unmount()); }
});

test("bell ignores an old account's delayed read completion", async () => {
  const state = setup(), pending = deferred(); state.read = () => pending.promise;
  const root = createRoot(document.getElementById("root"));
  try {
    await render(root, NotificationBell, { unreadCount: 1 });
    await click(button("읽지 않은 알림 1개")); await flush();
    await click(document.querySelector('a[href="/bids/10"]'));
    otherAccount(state); await render(root, NotificationBell, { unreadCount: 0 });
    await act(async () => pending.resolve({ ...notification(), readAt: "2026-10-19T01:00:00Z" }));
    assert.deepEqual(state.routes, []); assert.equal(state.resyncs, 0);
    assert.equal(document.querySelector("#notification-popover"), null);
  } finally { await act(async () => root.unmount()); }
});

test("email settings discard the previous account's delayed GET", async () => {
  const state = setup(), pending = deferred(); state.getEmails = token => token === "A" ? pending.promise : Promise.resolve(settings("B"));
  const root = createRoot(document.getElementById("root"));
  try {
    await render(root, NotificationEmailSettings);
    otherAccount(state); await render(root, NotificationEmailSettings);
    await act(async () => pending.resolve(settings("A"))); await flush();
    assert.match(document.body.textContent, /B@example.com/); assert.doesNotMatch(document.body.textContent, /A@example.com/);
  } finally { await act(async () => root.unmount()); }
});

test("email recipient PATCH cannot replace the new account state or show its toast", async () => {
  const state = setup(), pending = deferred(); state.setEmail = () => pending.promise;
  const root = createRoot(document.getElementById("root"));
  try {
    await render(root, NotificationEmailSettings);
    await click(button("다른 이메일로 받기"));
    otherAccount(state); await render(root, NotificationEmailSettings);
    await act(async () => pending.resolve({ ...settings("A"), recipientType: "ALTERNATE_EMAIL" })); await flush();
    assert.equal(button("가입한 이메일로 받기").getAttribute("aria-checked"), "true");
    assert.match(document.body.textContent, /B@example.com/); assert.doesNotMatch(document.body.textContent, /A@example.com/);
    assert.deepEqual(state.toasts, []);
  } finally { await act(async () => root.unmount()); }
});

const codeInput = 'input[aria-label="이메일 인증번호 4자리"]';
async function fill(selector, value) {
  const node = document.querySelector(selector);
  assert.ok(node, selector);
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set.call(node, value);
    node.dispatchEvent(new window.Event("input", { bubbles: true }));
  });
}

for (const screen of ["알림 설정", "미리보기"]) {
  test(`${screen}에서 잘못된 수신 주소는 발송을 막고 수정하거나 지우면 안내를 없앤다`, async () => {
    setup();
    const root = createRoot(document.getElementById("root"));
    const warning = /이메일 주소를 다시 확인해 주세요\./;
    try {
      if (screen === "미리보기") {
        await render(root, FigmaNotificationSettings, { frameId: "3139:52665" });
      } else {
        await render(root, NotificationEmailSettings);
        await click(button("변경"));
      }
      const send = button("인증번호 보내기");
      await fill('input[type="email"]', "   ");
      assert.equal(send.disabled, true);
      assert.doesNotMatch(document.body.textContent, warning);
      for (const value of ["bad", "a@b.c", "name!@example.com", "a@b.123", "a".repeat(250) + "@b.co"]) {
        await fill('input[type="email"]', value);
        assert.equal(send.disabled, true, value);
        assert.match(document.body.textContent, warning, value);
      }
      await click(button("이메일 지우기"));
      assert.equal(send.disabled, true);
      assert.doesNotMatch(document.body.textContent, warning);
      await fill('input[type="email"]', "a@b.c");
      await fill('input[type="email"]', "A+Tag@B.CO");
      assert.equal(send.disabled, false);
      assert.doesNotMatch(document.body.textContent, warning);
    } finally { await act(async () => root.unmount()); }
  });
}

test("수신 이메일 미리보기에서 주소를 입력한 후 잘못된 번호를 수정하거나 재전송할 수 있다", async () => {
  setup();
  const root = createRoot(document.getElementById("root"));
  try {
    await render(root, FigmaNotificationSettings, { frameId: "3139:52665" });
    assert.equal(document.querySelector('input[type="email"]').placeholder, "알림 받을 이메일 주소를 입력해 주세요.");
    assert.equal(button("인증번호 보내기").disabled, true);
    await fill('input[type="email"]', "new@example.com");
    assert.equal(button("인증번호 보내기").disabled, false);
    await click(button("이메일 지우기"));
    assert.equal(button("인증번호 보내기").disabled, true);
    await fill('input[type="email"]', "new@example.com");
    await click(button("인증번호 보내기"));
    assert.equal(document.querySelector('[role="dialog"] h2').textContent, "알림 받을 사장님의\n이메일을 적어주세요!");
    assert.equal(button("인증하기").disabled, true);
    await fill(codeInput, "1111");
    await click(button("인증하기"));
    assert.match(document.body.textContent, /인증번호를 다시 확인해 주세요\./);
    assert.equal(button("인증하기").disabled, true);
    await click(button("재전송"));
    assert.equal(document.querySelector(codeInput).value, "");
    assert.doesNotMatch(document.body.textContent, /다시 확인/);
    assert.match(document.body.textContent, /인증번호 재전송 완료!/);
    await fill(codeInput, "0000");
    await click(button("인증하기"));
    assert.match(document.body.textContent, /인증이 완료되었어요!/);
    assert.match(document.body.textContent, /new@example.com/);
    await click(button("가입한 이메일로 받기"));
    await click(button("변경"));
    await click(button("닫기"));
    assert.equal(button("가입한 이메일로 받기").getAttribute("aria-checked"), "true");
    assert.doesNotMatch(document.body.textContent, /인증이 완료되었어요!/);
  } finally { await act(async () => root.unmount()); }
});

test("미리보기에서 인증번호를 보내면 새 창 안에서 탭으로 이동하고 Esc로 닫을 수 있다", async () => {
  setup();
  const root = createRoot(document.getElementById("root"));
  try {
    await render(root, FigmaNotificationSettings, { frameId: "3139:56482" });
    const send = button("인증번호 보내기");
    send.focus();
    await click(send);
    assert.ok(document.querySelector(codeInput));
    assert.ok(document.activeElement === document.querySelector('[role="dialog"]'), "단계 전환 시 인증 창에 초점을 옮긴다");
    // 화면 배치가 없는 JSDOM에서 첫 버튼을 탭으로 이동할 수 있게 한다.
    const close = button("닫기");
    close.getClientRects = () => [close.getBoundingClientRect()];
    await act(async () => document.activeElement.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Tab", bubbles: true })));
    assert.ok(document.activeElement === close);
    await act(async () => document.activeElement.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    assert.equal(document.querySelector('[role="dialog"]'), null);
  } finally { await act(async () => root.unmount()); }
});

test("수신 이메일 시안별 입력값과 인증 버튼 상태를 표시한다", async () => {
  setup();
  const root = createRoot(document.getElementById("root"));
  try {
    for (const frameId of ["3139:56482", "3139:56715", "3139:56956", "3139:52741", "3139:52894"]) {
      await render(root, FigmaNotificationSettings, { key: frameId, frameId });
      if (frameId === "3139:56482") {
        assert.equal(document.querySelector('input[type="email"]').value, "kig982@naver.com");
        assert.equal(button("인증번호 보내기").disabled, false);
      } else if (frameId === "3139:52894") {
        assert.match(document.body.textContent, /인증이 완료되었어요!/);
        assert.equal(document.querySelector('[role="dialog"]'), null);
      } else {
        assert.equal(document.querySelector(codeInput).value, frameId === "3139:56715" ? "" : "0000");
        assert.equal(button("인증하기").disabled, frameId !== "3139:56956");
        if (frameId === "3139:52741") {
          assert.match(document.body.textContent, /인증번호를 다시 확인해 주세요\./);
          assert.match(document.body.textContent, /인증번호 재전송 완료!/);
        }
      }
    }
  } finally { await act(async () => root.unmount()); }
});

test("수신 이메일 인증 실패 후 재전송은 서버가 준 번호와 재시도 시간을 따른다", async () => {
  const state = setup(), requests = [];
  state.startVerification = async (...args) => {
    requests.push(args);
    return { verificationId: "first", expiresAt: new Date(Date.now() + 180_000).toISOString(), resendAvailableAt: new Date().toISOString() };
  };
  state.confirmVerification = async (...args) => {
    requests.push(args);
    throw Object.assign(new NotificationEmailApiError(), { code: args[1] === "first" ? "NE004" : "NE006" });
  };
  state.resendVerification = async (...args) => {
    requests.push(args);
    return { verificationId: "next", expiresAt: new Date(Date.now() + 180_000).toISOString(), resendAvailableAt: new Date(Date.now() + 60_000).toISOString() };
  };
  const root = createRoot(document.getElementById("root"));
  try {
    await render(root, NotificationEmailSettings);
    await click(button("변경"));
    await fill('input[type="email"]', "new@example.com");
    await click(button("인증번호 보내기"));
    assert.equal(button("재전송").disabled, false);
    await fill(codeInput, "0000");
    await click(button("인증하기"));
    assert.equal(document.querySelector('[role="alert"]').textContent, "인증번호를 다시 확인해 주세요.");
    assert.equal(button("인증하기").disabled, true);
    await fill(codeInput, "1234");
    assert.equal(button("인증하기").disabled, false);
    await click(button("재전송"));
    assert.match(document.body.textContent, /인증번호 재전송 완료!/);
    assert.equal(document.querySelector(codeInput).value, "");
    assert.equal(button("재전송").disabled, true);
    await fill(codeInput, "0000");
    await click(button("인증하기"));
    assert.equal(document.querySelector('input[type="email"]').value, "new@example.com");
    assert.match(document.body.textContent, /입력 횟수를 초과했어요/);
    assert.doesNotMatch(document.body.textContent, /인증번호 재전송 완료!/);
    assert.deepEqual(requests, [["A", "new@example.com"], ["A", "first", "0000"], ["A", "first"], ["A", "next", "0000"]]);
    await click(button("닫기"));
    assert.equal(button("가입한 이메일로 받기").getAttribute("aria-checked"), "true");
  } finally { await act(async () => root.unmount()); }
});

test("재전송 응답 유실 후 이전 요청이 거절되면 주소를 유지한 채 새 인증을 시작한다", async () => {
  const state = setup(), requests = [];
  let starts = 0, resends = 0;
  state.startVerification = async (_token, email) => {
    requests.push(email);
    return { verificationId: ++starts === 1 ? "first" : "new", expiresAt: new Date(Date.now() + 180_000).toISOString(), resendAvailableAt: new Date().toISOString() };
  };
  state.resendVerification = async (_token, id) => {
    requests.push(id);
    if (++resends === 1) throw new Error("응답 유실");
    throw Object.assign(new NotificationEmailApiError(), { code: "NE004" });
  };
  state.confirmVerification = async (_token, id) => {
    requests.push(id);
    return { ...settings(), alternateEmail: "new@example.com", recipientType: "ALTERNATE_EMAIL", recipientEmail: "new@example.com" };
  };
  const root = createRoot(document.getElementById("root"));
  try {
    await render(root, NotificationEmailSettings);
    await click(button("변경"));
    await fill('input[type="email"]', "new@example.com");
    await click(button("인증번호 보내기"));
    await fill(codeInput, "1111");
    await click(button("재전송"));
    assert.match(document.body.textContent, /요청을 처리하지 못했어요/);
    await click(button("재전송"));
    assert.equal(document.querySelector('input[type="email"]')?.value, "new@example.com");
    assert.match(document.body.textContent, /인증 요청이 유효하지 않아요/);
    assert.doesNotMatch(document.body.textContent, /인증번호를 다시 확인해 주세요/);
    await click(button("인증번호 보내기"));
    assert.equal(document.querySelector(codeInput).value, "");
    await fill(codeInput, "1234");
    await click(button("인증하기"));
    assert.match(document.body.textContent, /인증이 완료되었어요!/);
    assert.deepEqual(requests, ["new@example.com", "first", "first", "new@example.com", "new"]);
  } finally { await act(async () => root.unmount()); }
});

test("서버에서 받은 만료 시각이 지나면 입력을 마쳐도 인증할 수 없다", async () => {
  const state = setup();
  const past = new Date(Date.now() - 1000).toISOString();
  state.resendVerification = async () => { throw Object.assign(new NotificationEmailApiError(), { code: "NE005" }); };
  state.startVerification = async () => ({ verificationId: "expired", expiresAt: past, resendAvailableAt: past });
  const root = createRoot(document.getElementById("root"));
  try {
    await render(root, NotificationEmailSettings);
    await click(button("변경"));
    await fill('input[type="email"]', "new@example.com");
    await click(button("인증번호 보내기"));
    await fill(codeInput, "1234");
    assert.match(document.body.textContent, /인증번호가 만료되었습니다\. 재전송해 주세요\./);
    assert.equal(button("인증하기").disabled, true);
    assert.equal(button("재전송").disabled, false);
    await click(button("재전송"));
    assert.equal(document.querySelector('input[type="email"]').value, "new@example.com");
    assert.equal(button("인증번호 보내기").disabled, false);
  } finally { await act(async () => root.unmount()); }
});

test("계정이 바뀌면 이전 이메일 인증 응답으로 팝업을 다시 열지 않는다", async () => {
  const state = setup(), pending = deferred(); state.startVerification = () => pending.promise;
  const root = createRoot(document.getElementById("root"));
  try {
    await render(root, NotificationEmailSettings);
    await click(button("변경"));
    await fill('input[type="email"]', "new@example.com");
    await click(button("인증번호 보내기"));
    otherAccount(state); await render(root, NotificationEmailSettings);
    await act(async () => pending.resolve({ verificationId: "old", expiresAt: new Date(Date.now()+180_000).toISOString(), resendAvailableAt: new Date(Date.now()+60_000).toISOString() })); await flush();
    assert.equal(document.querySelector('[role="dialog"]'), null);
    assert.match(document.body.textContent, /B@example.com/);
  } finally { await act(async () => root.unmount()); }
});

test("서버에서 수신 이메일 인증 성공을 확인한 뒤 창을 닫고 완료를 알린다", async () => {
  const state = setup(), pending = deferred();
  state.confirmVerification = () => pending.promise;
  const root = createRoot(document.getElementById("root"));
  try {
    await render(root, NotificationEmailSettings);
    await click(button("변경"));
    await fill('input[type="email"]', "new@example.com");
    await click(button("인증번호 보내기")); await flush();
    assert.equal(button("재전송").disabled, true);
    await fill(codeInput, "1234");
    await click(button("인증하기"));
    assert.doesNotMatch(document.body.textContent, /인증이 완료되었어요!/);
    await click(button("닫기"));
    assert.ok(document.querySelector('[role="dialog"]'));
    assert.equal(document.querySelector(codeInput).disabled, true);
    await act(async () => pending.resolve({ ...settings(), alternateEmail: "new@example.com", recipientType: "ALTERNATE_EMAIL", recipientEmail: "new@example.com" })); await flush();
    assert.equal(document.querySelector('[role="dialog"]'), null);
    assert.match(document.body.textContent, /인증이 완료되었어요!/);
    assert.match(document.body.textContent, /new@example.com/);
    assert.equal(button("다른 이메일로 받기").getAttribute("aria-checked"), "true");
  } finally { await act(async () => root.unmount()); }
});

test("맞춤 공고 이메일은 계정별로 저장하고 이전 계정 응답을 무시한다", async () => {
  const state = setup(), getPending = deferred(), setPending = deferred();
  state.getMatched = token => token === "A" ? getPending.promise : Promise.resolve({ enabled: false });
  const root = createRoot(document.getElementById("root"));
  try {
    await render(root, NotificationPreferences);
    otherAccount(state); await render(root, NotificationPreferences);
    await act(async () => getPending.resolve({ enabled: true })); await flush();
    assert.equal(button("나에게 맞는 입찰공고 알림").getAttribute("aria-checked"), "false");
    assert.equal(button("입찰공고 상세 알림").disabled, false);
    assert.match(document.body.textContent, /매일 오전 8시 30분.*이메일/);
    assert.doesNotMatch(document.body.textContent, /공고를 찾아 실시간으로|준비 중/);
    state.setMatched = () => setPending.promise;
    await click(button("나에게 맞는 입찰공고 알림"));
    state.auth = { status: "authenticated", authentication: { accessToken: "C", account: { id: 3, email: "C@example.com" } } };
    await render(root, NotificationPreferences);
    await act(async () => setPending.resolve({ enabled: true })); await flush();
    assert.equal(button("나에게 맞는 입찰공고 알림").getAttribute("aria-checked"), "false");
    assert.doesNotMatch(document.body.textContent, /수신 설정을 저장했어요/);
  } finally { await act(async () => root.unmount()); }
});

test("상세 알림은 저장 후 응답의 두 설정을 반영하고, 다시 열어도 서버 값을 보여 준다", async () => {
  const state = setup(), saving = deferred(), calls = [];
  let saved = { detailAlertsEnabled: false, nightAlertsEnabled: false };
  state.getSetting = async () => saved;
  state.setDetail = (token, enabled) => { calls.push([token, enabled]); return saving.promise; };
  const root = createRoot(document.getElementById("root"));
  const detail = () => button("입찰공고 상세 알림");
  const night = () => button("실시간 알림 야간 수신 동의");
  try {
    await render(root, NotificationPreferences);
    assert.equal(detail().getAttribute("aria-checked"), "false");
    assert.match(detail().title, /알림을 켠 공고/);
    assert.equal(detail().getAttribute("aria-description"), detail().title);
    assert.equal(night().hasAttribute("aria-description"), false);
    assert.equal(button("나에게 맞는 입찰공고 알림").hasAttribute("aria-description"), false);
    await click(detail());
    assert.equal(detail().disabled, true);
    assert.equal(night().disabled, true);
    assert.equal(button("나에게 맞는 입찰공고 알림").disabled, false);
    assert.deepEqual(calls, [["A", true]]);
    saved = { detailAlertsEnabled: true, nightAlertsEnabled: true };
    await act(async () => saving.resolve(saved));
    assert.equal(detail().getAttribute("aria-checked"), "true");
    assert.equal(night().getAttribute("aria-checked"), "true");
    assert.match(document.querySelector('[role="status"]').textContent, /상세 알림을 켰어요.*알림을 켠 공고/);
    await act(async () => root.render(null));
    await render(root, NotificationPreferences);
    assert.equal(detail().getAttribute("aria-checked"), "true");
    assert.deepEqual(state.nightCalls, []);
  } finally { await act(async () => root.unmount()); }
});

test("상세 알림 저장 실패 시 서버 설정을 확인하고 이전 선택과 실패 안내를 표시한다", async () => {
  const state = setup();
  state.setDetail = async () => { throw new Error("ALERT_HTTP_500"); };
  const root = createRoot(document.getElementById("root"));
  try {
    await render(root, NotificationPreferences);
    await click(button("입찰공고 상세 알림")); await flush();
    assert.equal(button("입찰공고 상세 알림").getAttribute("aria-checked"), "true");
    assert.match(document.body.textContent, /상세 알림 설정을 저장하지 못했어요/);
    state.getSetting = async () => ({ detailAlertsEnabled: false, nightAlertsEnabled: true });
    await click(button("입찰공고 상세 알림")); await flush();
    assert.equal(button("입찰공고 상세 알림").getAttribute("aria-checked"), "false");
    assert.equal(button("실시간 알림 야간 수신 동의").getAttribute("aria-checked"), "true");
    assert.match(document.body.textContent, /현재 설정을 다시 불러왔어요/);
  } finally { await act(async () => root.unmount()); }
});

for (const [label, save] of [["입찰공고 상세 알림", "setDetail"], ["실시간 알림 야간 수신 동의", "setNight"]]) {
  test(label + " 저장과 재조회가 모두 실패하면 직전 선택을 잠그고 재시도에서 서버 값으로 갱신한다", async () => {
    const state = setup(), retry = deferred();
    const root = createRoot(document.getElementById("root"));
    const detail = () => button("입찰공고 상세 알림");
    const night = () => button("실시간 알림 야간 수신 동의");
    state.getSetting = async () => ({ detailAlertsEnabled: true, nightAlertsEnabled: false, detailAlertsChangedAt: "2026-02-01T01:02:03Z", nightAlertsChangedAt: null });
    let writes = 0;
    state[save] = async () => { writes++; throw new Error("저장 응답 유실"); };
    try {
      await render(root, NotificationPreferences);
      state.getSetting = async () => { throw new Error("재조회 실패"); };
      await click(button(label));
      const alert = document.querySelector('[role="alert"]');
      assert.match(alert.textContent, /저장 결과를 확인하지 못했어요/);
      assert.doesNotMatch(alert.textContent, /설정을 불러오지 못했어요/);
      assert.equal(detail().getAttribute("aria-checked"), "true");
      assert.equal(night().getAttribute("aria-checked"), "false");
      assert.ok(detail().disabled && night().disabled);
      assert.equal(button("나에게 맞는 입찰공고 알림").disabled, false);

      assert.deepEqual(preferenceTimes(), [null, "2026.02.01 10:02:03", null]);
      state.getSetting = () => retry.promise;
      await click(button("알림 설정 다시 시도"));
      assert.ok(detail().disabled && night().disabled);
      await act(async () => retry.resolve({ detailAlertsEnabled: false, nightAlertsEnabled: true, detailAlertsChangedAt: null, nightAlertsChangedAt: "2026-03-02T03:04:05Z" }));
      assert.deepEqual(preferenceTimes(), [null, null, "2026.03.02 12:04:05"]);
      assert.equal(detail().getAttribute("aria-checked"), "false");
      assert.equal(night().getAttribute("aria-checked"), "true");
      assert.equal(detail().disabled, false);
      assert.equal(night().disabled, false);
      assert.equal(document.querySelector('[role="alert"]'), null);
      assert.equal(writes, 1);
    } finally { await act(async () => root.unmount()); }
  });
}

test("상세 알림 저장 중 계정을 바꾸면 이전 계정의 선택과 저장 메시지를 무시한다", async () => {
  const state = setup(), pending = deferred();
  state.setDetail = () => pending.promise;
  const root = createRoot(document.getElementById("root"));
  try {
    await render(root, NotificationPreferences);
    await click(button("입찰공고 상세 알림"));
    otherAccount(state); await render(root, NotificationPreferences);
    await act(async () => pending.resolve({ detailAlertsEnabled: false, nightAlertsEnabled: true }));
    assert.equal(button("입찰공고 상세 알림").getAttribute("aria-checked"), "true");
    assert.equal(button("실시간 알림 야간 수신 동의").getAttribute("aria-checked"), "false");
    assert.doesNotMatch(document.body.textContent, /상세 알림을 껐어요/);
  } finally { await act(async () => root.unmount()); }
});

test("night alert toggle shows the saved value, saves through the API and reports the result", async () => {
  const state = setup();
  state.getSetting = async () => ({ detailAlertsEnabled: true, nightAlertsEnabled: true });
  const root = createRoot(document.getElementById("root"));
  try {
    await render(root, NotificationPreferences);
    const night = () => button("실시간 알림 야간 수신 동의");
    assert.equal(night().disabled, false);
    assert.equal(night().getAttribute("aria-checked"), "true");
    assert.match(document.body.textContent, /오전 9시에 모아서 한 건씩/);
    assert.match(document.body.textContent, /마감 알림은 예정된 시각에/);
    await click(night()); await flush();
    assert.deepEqual(state.nightCalls, [["A", false]]);
    assert.equal(night().getAttribute("aria-checked"), "false");
    assert.match(document.body.textContent, /야간 수신 동의를 해제했어요/);
    await click(night()); await flush();
    assert.deepEqual(state.nightCalls, [["A", false], ["A", true]]);
    assert.equal(night().getAttribute("aria-checked"), "true");
    assert.match(document.body.textContent, /미뤄 둔 알림도 지금 알림 목록/);
  } finally { await act(async () => root.unmount()); }
});

test("night alert save failure keeps the previous value and shows an error", async () => {
  const state = setup();
  state.setNight = async () => { throw new Error("ALERT_HTTP_500"); };
  const root = createRoot(document.getElementById("root"));
  try {
    await render(root, NotificationPreferences);
    const night = () => button("실시간 알림 야간 수신 동의");
    assert.equal(night().getAttribute("aria-checked"), "false");
    await click(night()); await flush();
    assert.equal(night().getAttribute("aria-checked"), "false");
    assert.match(document.body.textContent, /야간 수신 설정을 저장하지 못했어요/);
  } finally { await act(async () => root.unmount()); }
});

test("상세·야간 설정을 불러오지 못하면 두 스위치를 잠그고 재조회한다", async () => {
  const state = setup();
  let fail = true;
  state.getSetting = async () => { if (fail) throw new Error("ALERT_HTTP_500"); return { detailAlertsEnabled: true, nightAlertsEnabled: true }; };
  const root = createRoot(document.getElementById("root"));
  try {
    await render(root, NotificationPreferences);
    const night = () => button("실시간 알림 야간 수신 동의");
    assert.equal(night().disabled, true);
    assert.equal(button("입찰공고 상세 알림").disabled, true);
    assert.match(document.body.textContent, /상세·야간 알림 설정을 불러오지 못했어요/);
    fail = false;
    await click(button("알림 설정 다시 시도")); await flush();
    assert.equal(button("입찰공고 상세 알림").disabled, false);
    assert.equal(night().disabled, false);
    assert.equal(night().getAttribute("aria-checked"), "true");
    assert.doesNotMatch(document.body.textContent, /불러오지 못했어요/);
  } finally { await act(async () => root.unmount()); }
});

test("preview preference copy and interactive switches remain unchanged", async () => {
  setup();
  const root = createRoot(document.getElementById("root"));
  try {
    await render(root, NotificationPreferences, { preview: true });
    assert.equal(button("입찰공고 상세 알림").hasAttribute("aria-description"), false);
    assert.equal(button("입찰공고 상세 알림").hasAttribute("title"), false);
    assert.ok(document.body.textContent.includes("마감 직전 공고부터 바뀐 내용까지,놓치지 않게 실시간으로 알려드릴게요!"));
    assert.match(document.body.textContent, /공고를 찾아 실시간으로/);
    assert.ok(document.body.textContent.includes("야간 수신 미동의시 오후 9시 ~ 오전 9시 사이엔 실시간 알림이 발송되지 않으며, 오전 9시 일괄 알림드릴게요!"));
    assert.equal(document.body.textContent.split("2022.00.00 00:00:00").length - 1, 3);
    assert.equal(button("입찰공고 상세 알림").disabled, false);
    assert.equal(button("실시간 알림 야간 수신 동의").disabled, false);
    assert.equal(button("입찰공고 상세 알림").getAttribute("aria-checked"), "true");
    await click(button("입찰공고 상세 알림"));
    assert.equal(button("입찰공고 상세 알림").getAttribute("aria-checked"), "false");
  } finally { await act(async () => root.unmount()); }
});

const preferenceTimes = () => [...document.querySelectorAll("button[aria-expanded]")].map(row => row.querySelector("time")?.textContent ?? null);

test("세 알림의 변경 시각은 각각 서버 응답을 한국 시각으로 표시하고 다시 열어도 일치한다", async () => {
  const state = setup();
  let matched = { enabled: true, changedAt: null };
  let settings = { detailAlertsEnabled: true, nightAlertsEnabled: false, detailAlertsChangedAt: null, nightAlertsChangedAt: null };
  state.getMatched = async () => matched;
  state.getSetting = async () => settings;
  state.setMatched = async (_, enabled) => matched = { enabled, changedAt: "2026-12-31T15:00:09.083Z" };
  state.setDetail = async (_, enabled) => settings = { ...settings, detailAlertsEnabled: enabled, detailAlertsChangedAt: "2027-01-04T15:07:08+09:00" };
  state.setNight = async (_, enabled) => settings = { ...settings, nightAlertsEnabled: enabled, nightAlertsChangedAt: "2027-01-05T07:03:45-05:00" };
  const root = createRoot(document.getElementById("root"));
  try {
    await render(root, NotificationPreferences);
    assert.deepEqual(preferenceTimes(), [null, null, null]);
    assert.doesNotMatch(document.body.textContent, /2022.00.00|알림 수신 설정/);
    const detail = "마감 직전 공고부터 바뀐 내용까지,놓치지 않게 실시간으로 알려드릴게요!";
    assert.ok(document.body.textContent.includes(detail));
    await click(document.querySelectorAll("button[aria-expanded]")[1]);
    assert.equal(document.body.textContent.includes(detail), false);
    await click(button("나에게 맞는 입찰공고 알림"));
    assert.deepEqual(preferenceTimes(), ["2027.01.01 00:00:09", null, null]);
    await click(button("입찰공고 상세 알림"));
    assert.deepEqual(preferenceTimes(), ["2027.01.01 00:00:09", "2027.01.04 15:07:08", null]);
    assert.equal(document.querySelector('[role="status"]').textContent, "입찰공고 상세 알림을 껐어요.");
    assert.equal(document.body.textContent.includes(detail), false);
    await click(button("실시간 알림 야간 수신 동의"));
    const expected = ["2027.01.01 00:00:09", "2027.01.04 15:07:08", "2027.01.05 21:03:45"];
    assert.deepEqual(preferenceTimes(), expected);
    await act(async () => root.render(null));
    await render(root, NotificationPreferences);
    assert.deepEqual(preferenceTimes(), expected);
    otherAccount(state);
    state.getMatched = async () => ({ enabled: true, changedAt: "unknown" });
    state.getSetting = async () => ({ detailAlertsEnabled: true, nightAlertsEnabled: true, detailAlertsChangedAt: null, nightAlertsChangedAt: null });
    await render(root, NotificationPreferences);
    assert.deepEqual(preferenceTimes(), [null, null, null]);
  } finally { await act(async () => root.unmount()); }
});

test("맞춤 공고 저장 응답 유실과 재조회 실패 때 마지막 시각과 선택을 지키고 재조회하면 함께 갱신한다", async () => {
  const state = setup();
  state.getMatched = async () => ({ enabled: false, changedAt: "2026-03-02T16:41:15Z" });
  state.setMatched = async () => { throw new Error("저장 응답 유실"); };
  const root = createRoot(document.getElementById("root"));
  const matched = () => button("나에게 맞는 입찰공고 알림");
  try {
    await render(root, NotificationPreferences);
    await click(matched());
    assert.equal(preferenceTimes()[0], "2026.03.03 01:41:15");
    assert.equal(matched().getAttribute("aria-checked"), "false");
    assert.match(document.body.textContent, /저장하지 못했어요/);
    state.getMatched = async () => { throw new Error("재조회 실패"); };
    await click(matched());
    assert.equal(matched().disabled, true);
    assert.equal(preferenceTimes()[0], "2026.03.03 01:41:15");
    state.getMatched = async () => ({ enabled: true, changedAt: "2026-03-03T10:06:09Z" });
    await click(button("다시 시도"));
    assert.equal(matched().disabled, false);
    assert.equal(matched().getAttribute("aria-checked"), "true");
    assert.equal(preferenceTimes()[0], "2026.03.03 19:06:09");
    state.getMatched = async () => ({ enabled: false, changedAt: "2026-03-03T10:06:10Z" });
    await click(matched());
    assert.match(document.body.textContent, /현재 설정을 다시 불러왔어요/);
    assert.equal(matched().getAttribute("aria-checked"), "false");
    assert.equal(preferenceTimes()[0], "2026.03.03 19:06:10");
  } finally { await act(async () => root.unmount()); }
});
