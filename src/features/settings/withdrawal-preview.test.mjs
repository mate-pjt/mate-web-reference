import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import React, { act } from "react";
import { createServer } from "vite";

const project = fileURLToPath(new URL("../../../", import.meta.url));
let dom, vite, cacheDir, createRoot, SettingsScreen, AuthSessionProvider, useAuthSession, authenticatedFetch;

before(async () => {
  dom = new JSDOM("<body></body>", { url: "http://localhost/preview/my/settings/account" });
  Object.assign(globalThis, {
    window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true,
  });
  ({ createRoot } = await import("react-dom/client"));
  const stubs = {
    "next/image": "export default function Image() { return null; }",
    "next/navigation": `
      export function usePathname() { return window.location.pathname; }
      export function useRouter() { return { replace: target => window.history.replaceState(null, "", target) }; }
    `,
    "@/components/ui/fixture-link": 'import React from "react"; export default function Link({children, href}) { return React.createElement("a", {href}, children); }',
    "@/components/my-page-shell": "export function MyPageShell({children}) { return children; }",
  };
  cacheDir = await mkdtemp(path.join(tmpdir(), "mate-withdrawal-"));
  vite = await createServer({
    root: project, cacheDir, appType: "custom", logLevel: "silent", server: { middlewareMode: true },
    resolve: { alias: [
      ...Object.keys(stubs).map(find => ({ find, replacement: "virtual:" + find })),
      { find: "@", replacement: path.join(project, "src") },
    ] },
    plugins: [{
      name: "withdrawal-preview", enforce: "pre",
      resolveId(source) { return source.startsWith("virtual:") ? "\0" + source : null; },
      load(id) { return id.startsWith("\0virtual:") ? stubs[id.slice(9)] : null; },
    }],
  });
  ({ AuthSessionProvider, useAuthSession } = await vite.ssrLoadModule("/src/features/auth/session/auth-session-provider.tsx"));
  ({ authenticatedFetch } = await vite.ssrLoadModule("/src/data/auth/authenticated-fetch.ts"));
  ({ SettingsScreen } = await vite.ssrLoadModule("/src/features/settings/settings-screen.tsx"));
});

after(async () => {
  await vite?.close();
  dom?.window.close();
  if (cacheDir) await rm(cacheDir, { recursive: true, force: true });
});

function render(t, props = {}) {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  act(() => root.render(React.createElement(AuthSessionProvider, null,
    React.createElement(SettingsScreen, { page: "account", preview: true, ...props }))));
  t.after(() => { act(() => root.unmount()); host.remove(); });
  return host;
}

function button(scope, text) {
  return [...scope.querySelectorAll("button")].find(node => node.textContent === text || node.getAttribute("aria-label") === text);
}

function click(node) {
  act(() => node.click());
}

function fill(input, value) {
  act(() => {
    Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, "value").set.call(input, value);
    input.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
  });
}

test("탈퇴 미리보기는 동의 후 정확한 확인 문구를 입력해야 완료 안내를 연다", t => {
  const screen = render(t);
  click(button(screen, "탈퇴하기"));
  const dialog = screen.querySelector('[role="dialog"]');
  const confirm = button(dialog, "탈퇴하기");
  const agree = dialog.querySelector('[role="checkbox"]');
  assert.ok(confirm.disabled);
  assert.equal(dialog.querySelector("input"), null);
  click(agree);
  const input = dialog.querySelector("input");
  assert.equal(input.type, "text");
  for (const text of ["확인", "확인했어요 ", "확인했습니다."]) {
    fill(input, text);
    assert.ok(confirm.disabled);
  }
  fill(input, "확인했어요");
  assert.ok(!confirm.disabled);
  click(button(dialog, "입력값 지우기"));
  assert.equal(input.value, "");
  assert.ok(confirm.disabled);
  fill(input, "확인했어요");
  click(agree);
  assert.ok(confirm.disabled);
  click(agree);
  assert.equal(dialog.querySelector("input").value, "");
  fill(dialog.querySelector("input"), "확인했어요");
  click(confirm);
  assert.match(screen.textContent, /회원 탈퇴가 완료되었어요/);
  click(button(screen, "확인"));
  assert.equal(screen.querySelector('[role="dialog"]'), null);
  assert.match(screen.textContent, /abcd@mate\.com/);
});

test("완료 직전 계속 이용하기를 선택하면 감사 문구를 표시하고 다시 열 때 동의를 초기화한다", t => {
  const screen = render(t, { frameId: "3139:53295" });
  const dialog = screen.querySelector('[role="dialog"]');
  assert.equal(dialog.querySelector('[role="checkbox"]').getAttribute("aria-checked"), "true");
  assert.equal(dialog.querySelector("input").value, "확인했어요");
  assert.equal(button(dialog, "탈퇴하기").disabled, false);
  click(button(screen, "계속 이용하기"));
  assert.equal(screen.querySelector('[role="dialog"]'), null);
  assert.equal(screen.querySelector('[role="status"]').textContent, "메이트와 다시 함께해주셔서 감사드려요!");
  click(button(screen, "탈퇴하기"));
  assert.equal(screen.querySelector('[role="status"]'), null);
  assert.equal(screen.querySelector('[role="checkbox"]').getAttribute("aria-checked"), "false");
  assert.equal(screen.querySelector("input"), null);
  click(button(screen, "닫기"));
  assert.equal(screen.querySelector('[role="dialog"]'), null);
  assert.equal(screen.querySelector('[role="status"]'), null);
});

const authentication = (id = 17, accessToken = "sample-" + id) => ({
  accessToken, tokenType: "Bearer", expiresInSeconds: 3600, account: { id, email: id + "@example.invalid" },
});
const success = () => Response.json({ isSuccess: true });
const failure = (status, code) => Response.json({ isSuccess: false, code }, { status });
const storageKey = "mate.company-onboarding.document-session.v2";

async function renderAccount(t, respond = success, refresh = authentication()) {
  dom.reconfigure({ url: "http://localhost/my/settings/account" });
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const calls = [];
  let session;
  function Probe() {
    session = useAuthSession();
    return React.createElement(SettingsScreen, { page: "account", frameId: "3139:56270" });
  }
  t.mock.method(globalThis, "fetch", async (url, init) => {
    const path = new URL(url).pathname;
    if (path === "/api/v1/auth/token/refresh") return Response.json({ isSuccess: true, data: typeof refresh === "function" ? refresh() : await refresh });
    calls.push({ path, method: init.method, headers: new Headers(init.headers), body: init.body, credentials: init.credentials });
    return respond(path);
  });
  t.after(() => {
    act(() => root.unmount());
    host.remove();
    window.sessionStorage.clear();
    dom.reconfigure({ url: "http://localhost/preview/my/settings/account" });
  });
  await act(async () => root.render(React.createElement(AuthSessionProvider, null, React.createElement(Probe))));
  act(() => session.acceptAuthentication(authentication()));
  assert.equal(host.querySelector('[role="dialog"]'), null);
  return { host, calls, get session() { return session; } };
}

function open(host) {
  click(button(host, "탈퇴하기"));
  const dialog = host.querySelector('[role="dialog"]');
  const check = dialog.querySelector('[role="checkbox"]');
  const confirm = button(dialog, "탈퇴하기");
  assert.ok(confirm.disabled);
  click(check);
  const input = dialog.querySelector("input");
  fill(input, "확인했어요");
  assert.ok(!confirm.disabled);
  return { dialog, check, confirm, input };
}

test("로그인 전에는 완료 시안 번호가 전달돼도 탈퇴할 수 없다", t => {
  const screen = render(t, { preview: false, frameId: "3139:56270" });
  const withdraw = button(screen, "탈퇴하기");
  assert.ok(withdraw.disabled);
  click(withdraw);
  assert.match(screen.textContent, /로그인이 필요해요/);
  assert.equal(screen.querySelector('[role="dialog"]'), null);
});

for (const preview of [true, false]) {
  test(`${preview ? "미리보기" : "설정 화면"}에서 로그아웃 확인 문구와 두 동작을 표시하고 취소하거나 닫을 수 있다`, t => {
    const screen = render(t, { page: "main", preview, initialModal: "logout" });
    const dialog = screen.querySelector('[role="dialog"]');
    assert.equal(dialog.querySelector("h2").textContent, "정말 로그아웃할까요?");
    assert.match(dialog.textContent, /안전하게 로그아웃한 뒤, 첫 화면으로 돌아갈게요\./);
    assert.deepEqual([...dialog.querySelectorAll("button:not([aria-label])")].map(node => node.textContent), ["로그아웃하기", "취소"]);
    click(button(dialog, preview ? "닫기" : "취소"));
    assert.equal(screen.querySelector('[role="dialog"]'), null);
  });
}

test("실제 경로에서 확인 문구가 다르거나 동의를 해제하거나 창을 닫거나 계속 이용하면 요청이 없다", async t => {
  const app = await renderAccount(t);
  const { dialog, confirm, input, check } = open(app.host);
  for (const value of ["", "확인했어요 ", " 확인했어요", "확인했어", "확인했어요."]) {
    fill(input, value);
    assert.ok(confirm.disabled);
    click(confirm);
  }
  fill(input, "확인했어요");
  click(check);
  assert.ok(confirm.disabled);
  assert.equal(dialog.querySelector("input"), null);
  click(button(dialog, "닫기"));
  const next = open(app.host);
  click(button(next.dialog, "계속 이용하기"));
  assert.match(app.host.textContent, /다시 함께해주셔서/);
  assert.equal(app.calls.length, 0);
  assert.equal(app.session.authentication.account.id, 17);
});

for (const label of ["확인", "닫기"]) {
  test("본인 탈퇴를 한 번만 요청하고 완료 후 인증을 지우고 공개 첫 화면으로 이동한다. " + label, async t => {
    const pending = Promise.withResolvers();
    const app = await renderAccount(t, () => pending.promise);
    const { dialog, confirm, input, check } = open(app.host);
    const ownerAccountId = label === "확인" ? 17 : 19;
    window.sessionStorage.setItem(storageKey, JSON.stringify({ ownerAccountId }));
    act(() => { confirm.click(); confirm.click(); });
    assert.ok(confirm.disabled && input.disabled && check.disabled);
    assert.ok(button(dialog, "계속 이용하기").disabled);
    click(button(dialog, "닫기"));
    assert.ok(app.host.querySelector('[role="dialog"]'));
    assert.doesNotMatch(app.host.textContent, /탈퇴완료/);
    assert.equal(app.session.status, "authenticated");
    const [call] = app.calls;
    assert.equal(call.path, "/api/v1/me/withdrawal");
    assert.equal(call.method, "POST");
    assert.equal(call.credentials, "include");
    assert.equal(call.headers.get("Content-Type"), "application/json");
    assert.equal(call.headers.get("Authorization"), "Bearer sample-17");
    assert.deepEqual(JSON.parse(call.body), { acknowledged: true, confirmation: "확인했어요" });
    await act(async () => pending.resolve(success()));
    assert.equal(app.session.authentication, null);
    assert.equal(app.session.status, "unauthenticated");
    assert.equal(window.sessionStorage.getItem(storageKey) === null, ownerAccountId === 17);
    assert.match(app.host.textContent, /회원 탈퇴가 완료되었어요/);
    assert.doesNotMatch(app.host.textContent, /17@example/);
    const old = await authenticatedFetch("http://localhost/api/v1/me", { headers: { Authorization: "Bearer sample-17" } });
    assert.equal(old.status, 401);
    assert.equal(app.calls.length, 1);
    click(button(app.host, label));
    assert.equal(window.location.pathname, "/");
  });
}

test("마지막 관리자, 소속 충돌, 회사 통합 검토, 입력 및 권한 오류와 응답 유실은 성공 처리하지 않는다", async t => {
  let response;
  const app = await renderAccount(t, () => response());
  const { confirm } = open(app.host);
  for (const [result, message] of [
    [() => failure(409, "CM006"), /관리자 권한을 넘긴 후/],
    [() => failure(409, "CM002"), /소속 상태/],
    [() => failure(409, "C007"), /로그인.*잠시 후 다시 시도해 주세요/],
    [() => failure(500, "C007"), /결과를 확인하지 못했어요/],
    [() => failure(409, "COMPANY_MERGE_COMPANY_CHANGE_LOCKED"), /통합 검토/],
    [() => failure(400, "C001"), /확인 문구/],
    [() => failure(403, "FORBIDDEN"), /권한/],
    [() => failure(401, "UNAUTHORIZED"), /로그인/],
    [() => failure(200, "UNKNOWN"), /결과를 확인하지 못했어요/],
    [() => new Response(null, { status: 200 }), /결과를 확인하지 못했어요/],
    [() => Response.json({ isSuccess: true }, { status: 202 }), /결과를 확인하지 못했어요/],
    [() => { throw new TypeError("network"); }, /결과를 확인하지 못했어요/],
  ]) {
    response = result;
    await act(async () => confirm.click());
    assert.match(app.host.querySelector('[role="alert"]').textContent, message);
    if (app.calls.length === 1) assert.ok(app.host.querySelector('a[href="/my/team"]'));
    assert.equal(app.session.authentication.account.id, 17);
    assert.doesNotMatch(app.host.textContent, /탈퇴완료/);
  }
});

test("진행 중 계정이 바뀌면 새 계정에서 이전 확인 문구와 늦은 완료를 볼 수 없다", async t => {
  const pending = Promise.withResolvers();
  const app = await renderAccount(t, () => pending.promise);
  const stale = app.session.withdrawAccount;
  click(open(app.host).confirm);
  act(() => app.session.acceptAuthentication(authentication(18)));
  assert.equal(app.host.querySelector('[role="dialog"]'), null);
  await act(async () => pending.resolve(success()));
  assert.match(app.host.textContent, /18@example/);
  assert.doesNotMatch(app.host.textContent, /탈퇴완료/);
  assert.equal(await stale({ acknowledged: true, confirmation: "확인했어요" }), false);
  assert.equal(app.calls.length, 1);
  click(button(app.host, "탈퇴하기"));
  assert.equal(app.host.querySelector('[role="checkbox"]').getAttribute("aria-checked"), "false");
  assert.equal(app.host.querySelector("input"), null);
});

test("같은 계정의 토큰 만료는 한 번 갱신해 확인한 문구 그대로 재전송한다", async t => {
  let first = true;
  const app = await renderAccount(t, () => {
    if (!first) return success();
    first = false;
    return failure(401, "ACCESS_TOKEN_INVALID");
  }, authentication(17, "renewed"));
  const { confirm } = open(app.host);
  await act(async () => confirm.click());
  assert.equal(app.calls.length, 2);
  assert.equal(app.calls[0].body, app.calls[1].body);
  assert.equal(app.calls[1].headers.get("Authorization"), "Bearer renewed");
  assert.match(app.host.textContent, /탈퇴완료/);
});

test("탈퇴 성공보다 알림의 세션 종료 응답이 먼저 오면 즉시 로그아웃하고 뒤늦은 성공과 본인 문서 정리를 반영한다", async t => {
  const pending = Promise.withResolvers();
  const app = await renderAccount(t, path => path.endsWith("withdrawal") ? pending.promise : failure(401, "SESSION_INVALID"));
  window.sessionStorage.setItem(storageKey, JSON.stringify({ ownerAccountId: 17 }));
  click(open(app.host).confirm);
  await act(async () => {
    await authenticatedFetch("http://localhost/api/v1/me/notifications", { headers: { Authorization: "Bearer sample-17" } });
  });
  assert.equal(app.session.authentication, null);
  assert.doesNotMatch(app.host.textContent, /탈퇴완료/);
  await act(async () => pending.resolve(success()));
  assert.match(app.host.textContent, /회원 탈퇴가 완료되었어요/);
  assert.equal(window.sessionStorage.getItem(storageKey), null);
});

for (const code of ["SESSION_INVALID", "SESSION_REPLACED"]) {
  test("탈퇴가 거절되어 확인창이 사라져도 만료 안내를 남긴다. " + code, async t => {
    const app = await renderAccount(t, () => failure(401, code));
    const { confirm } = open(app.host);
    await act(async () => confirm.click());
    assert.equal(app.session.authentication, null);
    assert.equal(app.host.querySelector('[role="dialog"]'), null);
    assert.match(app.host.querySelector('[role="alert"]').textContent, /다시 로그인해 주세요/);
    assert.doesNotMatch(app.host.textContent, /탈퇴완료/);
    act(() => app.session.acceptAuthentication(authentication(18)));
    assert.equal(app.host.querySelector('[role="alert"]'), null);
  });
}

test("토큰 갱신이 계속되면 탈퇴만 제한 시간에 풀며 늦은 갱신도 탈퇴를 다시 보내지 않는다", async t => {
  const pending = Promise.withResolvers();
  const app = await renderAccount(t, () => failure(401, "ACCESS_TOKEN_INVALID"), pending.promise);
  const stop = new AbortController();
  t.mock.method(AbortSignal, "timeout", ms => { assert.equal(ms, 30_000); return stop.signal; });
  const { confirm, dialog } = open(app.host);
  await act(async () => confirm.click());
  assert.ok(confirm.disabled);
  const shared = app.session.refreshAuthentication();
  await act(async () => stop.abort());
  assert.ok(!confirm.disabled);
  assert.match(app.host.querySelector('[role="alert"]').textContent, /결과를 확인하지 못했어요/);
  click(button(dialog, "닫기"));
  await act(async () => {
    pending.resolve(authentication(17, "renewed"));
    assert.equal((await shared).accessToken, "renewed");
  });
  assert.equal(app.calls.length, 1);
  assert.equal(app.session.authentication.accessToken, "renewed");
  assert.doesNotMatch(app.host.textContent, /탈퇴완료/);
});

test("탈퇴 요청의 인증 갱신이 실패해도 로그인이 남아 있으면 나중에 다른 원인으로 종료될 때 탈퇴 오류를 다시 표시하지 않는다", async t => {
  const refresh = () => { throw new TypeError("network"); };
  const app = await renderAccount(t, path => path.endsWith("withdrawal") ? failure(401, "ACCESS_TOKEN_INVALID") : failure(401, "SESSION_INVALID"), refresh);
  const { confirm, dialog } = open(app.host);
  await act(async () => confirm.click());
  assert.equal(app.session.status, "authenticated");
  assert.match(dialog.querySelector('[role="alert"]').textContent, /로그인/);
  click(button(dialog, "닫기"));
  await act(async () => {
    await authenticatedFetch("http://localhost/api/v1/me/notifications", { headers: { Authorization: "Bearer sample-17" } });
  });
  assert.equal(app.session.authentication, null);
  assert.equal(app.host.querySelector('[role="alert"]')?.textContent, undefined);
});

for (const [failureType, finish] of [
  ["시간 초과", pending => pending.reject(new DOMException("지연", "TimeoutError"))],
  ["HTTP 504", pending => pending.resolve(new Response("Gateway Timeout", { status: 504 }))],
]) {
  test("알림에서 세션 만료를 먼저 받고 뒤이어 탈퇴 요청이 실패하면 상위 화면에서 결과 확인을 안내한다. " + failureType, async t => {
    const pending = Promise.withResolvers();
    const app = await renderAccount(t, path => path.endsWith("withdrawal") ? pending.promise : failure(401, "SESSION_INVALID"));
    click(open(app.host).confirm);
    await act(async () => {
      await authenticatedFetch("http://localhost/api/v1/me/notifications", { headers: { Authorization: "Bearer sample-17" } });
    });
    assert.equal(app.session.authentication, null);
    await act(async () => finish(pending));
    assert.match(app.host.querySelector('[role="alert"]').textContent, /탈퇴 결과를 확인하지 못했어요/);
    assert.doesNotMatch(app.host.textContent, /탈퇴완료/);
  });
}
