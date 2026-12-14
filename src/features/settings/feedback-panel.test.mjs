import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import React, { act } from "react";
import { createServer } from "vite";

let dom, vite, cacheDir, createRoot, FeedbackPanel, AuthSessionOverrideProvider;

before(async () => {
  const root = fileURLToPath(new URL("../../../", import.meta.url));
  dom = new JSDOM("<body></body>", { url: "http://localhost/my/settings" });
  Object.assign(globalThis, {
    window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true,
  });
  ({ createRoot } = await import("react-dom/client"));
  const stubs = {
    "next/image": "export default function Image() { return null; }",
    "next/navigation": "export function usePathname() { return '/my/settings'; }",
    "next/link": 'import React from "react"; export default function Link(props) { return React.createElement("a", props); }',
  };
  cacheDir = await mkdtemp(path.join(tmpdir(), "mate-feedback-"));
  vite = await createServer({
    root, cacheDir, appType: "custom", logLevel: "silent", server: { middlewareMode: true },
    resolve: { alias: [
      ...Object.keys(stubs).map(find => ({ find, replacement: "virtual:" + find })),
      { find: "@", replacement: path.join(root, "src") },
    ] },
    plugins: [{
      name: "feedback", enforce: "pre",
      resolveId(source) { return source.startsWith("virtual:") ? "\0" + source : null; },
      load(id) { return id.startsWith("\0virtual:") ? stubs[id.slice(9)] : null; },
    }],
  });
  ({ FeedbackPanel } = await vite.ssrLoadModule("/src/features/settings/feedback-panel.tsx"));
  ({ AuthSessionOverrideProvider } = await vite.ssrLoadModule("/src/features/auth/session/auth-session-provider.tsx"));
});

after(async () => {
  await vite?.close();
  dom?.window.close();
  if (cacheDir) await rm(cacheDir, { recursive: true, force: true });
});

const accepted = () => Response.json({ isSuccess: true }, { status: 201 });

function render(t, respond = accepted, { account = 42, preview = false, returnTo = "/my/settings", status, refreshAuthentication } = {}) {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    const headers = new Headers(init.headers);
    calls.push({
      path: new URL(url).pathname, method: init.method, auth: headers.get("Authorization"),
      contentType: headers.get("Content-Type"), key: headers.get("Idempotency-Key"), body: JSON.parse(init.body),
    });
    return respond();
  });
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  function session(id, accessToken = "sample-" + id) {
    const value = id ? { status: "authenticated", authentication: { accessToken, account: { id } } }
      : { status: status ?? "unauthenticated", authentication: null, refreshAuthentication };
    act(() => root.render(React.createElement(AuthSessionOverrideProvider, { value },
      React.createElement(FeedbackPanel, { preview, returnTo }))));
  }
  session(account);
  t.after(() => { act(() => root.unmount()); host.remove(); });
  const button = label => [...host.querySelectorAll("button")].find(node =>
    node.textContent === label || node.getAttribute("aria-label") === label);
  const fill = value => act(() => {
    const field = host.querySelector("textarea");
    Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype, "value").set.call(field, value);
    field.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
  });
  act(() => button("의견 보내기").click());
  const submit = () => act(async () => (button("의견 작성 완료") ?? button("다시 시도")).click());
  return { host, button, fill, calls, session, submit };
}

test("빈 의견과 2,000자 초과 입력은 전송하지 않고 이모지는 한 글자로 계산한다", async t => {
  const { host, fill, button, calls, submit } = render(t);
  for (const invalid of ["", " \t\n ", "🙂".repeat(2001), "의견\0", "\ud800"]) {
    fill(invalid);
    assert.equal(button("의견 작성 완료").disabled, true);
    await submit();
  }
  assert.equal(calls.length, 0);
  const message = "🙂".repeat(1998) + "\n끝";
  fill(" " + message + "  ");
  await submit();
  assert.equal(calls.length, 1);
  assert.match(calls[0].key, /^[a-f0-9-]{36}$/);
  assert.deepEqual(calls[0], {
    path: "/api/v1/feedback", method: "POST", auth: "Bearer sample-42", contentType: "application/json",
    key: calls[0].key, body: { message },
  });
  assert.match(host.textContent, /의견을 보냈어요/);
  act(() => button("확인").click());
  act(() => button("의견 보내기").click());
  assert.equal(host.querySelector("textarea").value, "");
  fill(message);
  await submit();
  assert.notEqual(calls[0].key, calls[1].key);
});

test("응답 유실 후 같은 의견은 같은 요청 키로 재시도하고 내용이 바뀌면 새 키를 쓴다", async t => {
  const results = [
    () => { throw new TypeError("Failed to fetch"); },
    () => Response.json({ isSuccess: true }, { status: 200 }),
    () => Response.json({ isSuccess: false }, { status: 201 }),
    () => new Response("오류", { status: 503 }),
    accepted,
  ];
  const { host, fill, calls, session, submit, button } = render(t, () => results.shift()());
  fill(" 의견 ");
  for (let index = 0; index < 4; index++) {
    await submit();
    assert.match(host.querySelector('[role="alert"]').textContent, /접수 여부를 확인하지 못했어요/);
    assert.equal(host.querySelector("textarea").value, " 의견 ");
    assert.equal(calls[index].key, calls[0].key);
    act(() => button("닫기").click());
    act(() => button("의견 보내기").click());
    session(42, "renewed");
  }
  assert.equal(calls[1].auth, "Bearer renewed");
  fill("내용을 수정했어요");
  await submit();
  assert.notEqual(calls[3].key, calls[4].key);
  assert.match(host.textContent, /의견을 보냈어요/);
});

test("입력 오류, 인증, 권한, 요청 충돌을 구별하고 작성한 의견을 남긴다", async t => {
  let response;
  const { host, fill, calls, submit } = render(t, () => response);
  fill("작성한 의견");
  for (const [status, code, expected] of [
    [400, "C001", /내용을 확인/], [401, "ACCESS_TOKEN_INVALID", /로그인/],
    [403, "FORBIDDEN", /권한/], [409, "C007", /요청이 겹쳤어요/],
  ]) {
    response = Response.json({ isSuccess: false, code }, { status });
    await submit();
    assert.match(host.querySelector('[role="alert"]').textContent, expected);
    assert.equal(host.querySelector("textarea").value, "작성한 의견");
  }
  response = accepted();
  await submit();
  assert.notEqual(calls[3].key, calls[4].key);
});

test("연속 클릭을 한 번만 접수하고 계정이 바뀌면 초안과 늦게 도착한 결과를 숨긴다", async t => {
  let finish;
  const { host, fill, calls, button, session } = render(t, () => new Promise(resolve => { finish = resolve; }));
  fill("이전 회원의 의견");
  const send = button("의견 작성 완료");
  act(() => { send.click(); send.click(); });
  assert.equal(calls.length, 1);
  assert.ok(send.disabled);
  assert.ok(host.querySelector("textarea").readOnly);
  act(() => button("닫기").click());
  assert.ok(host.querySelector("textarea"));
  session(43);
  assert.equal(host.querySelector("textarea").value, "");
  fill("새 의견");
  await act(async () => finish(accepted()));
  assert.equal(host.querySelector("textarea").value, "새 의견");
  assert.doesNotMatch(host.textContent, /보냈어요/);
});

test("비로그인 FAQ에는 로그인 복귀 경로를 제공하고 서버에 요청하지 않는다", t => {
  const { host, calls } = render(t, accepted, { account: null, returnTo: "/qna" });
  assert.equal(host.querySelector("a").getAttribute("href"), "/auth?returnTo=/qna");
  assert.equal(host.querySelector("a").textContent, "로그인");
  assert.match(host.textContent, /의견을 보내려면 로그인이 필요해요/);
  assert.equal(host.querySelector("textarea"), null);
  assert.equal(calls.length, 0);
});

test("FAQ 로그인 정보 조회가 실패하면 의견 창에서 다시 확인하고 성공하면 작성할 수 있다", async t => {
  const retry = Promise.withResolvers();
  const { host, calls, button, session } = render(t, accepted, {
    account: null, status: "error", returnTo: "/qna",
    refreshAuthentication: async () => { await retry.promise; session(42); },
  });
  assert.match(host.textContent, /로그인 정보를 확인하지 못했어요/);
  assert.equal(host.querySelector("a"), null);
  act(() => button("다시 시도").click());
  assert.match(host.textContent, /로그인 정보를 확인하고 있어요/);
  assert.equal(button("다시 시도"), undefined);
  await act(async () => retry.resolve());
  assert.ok(host.querySelector("textarea"));
  assert.equal(calls.length, 0);
});

test("로그인 재시도 중에도 대화상자 안에서 Tab으로 이동하고 Escape로 닫는다", async t => {
  const retry = Promise.withResolvers();
  const { host, button } = render(t, accepted, {
    account: null, status: "error", returnTo: "/qna", refreshAuthentication: () => retry.promise,
  });
  const dialog = host.querySelector('[role="dialog"]');
  const close = button("닫기");
  t.mock.method(close, "getClientRects", () => [close.getBoundingClientRect()]);
  const press = key => act(() => {
    document.activeElement.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  });
  button("다시 시도").focus();
  act(() => button("다시 시도").click());
  assert.ok(document.activeElement === dialog);
  press("Tab");
  assert.ok(document.activeElement === close);
  press("Escape");
  assert.equal(host.querySelector('[role="dialog"]'), null);
  await act(async () => retry.resolve());
  assert.equal(host.querySelector('[role="dialog"]'), null);
});

test("정적 미리보기는 인증 정보가 있어도 의견을 보내지 않는다", async t => {
  const { host, fill, calls, submit } = render(t, accepted, { preview: true });
  fill("미리보기");
  await submit();
  assert.match(host.textContent, /전송하지 않아요/);
  assert.equal(calls.length, 0);
});

test("인증 갱신까지 15초가 지나면 전송을 풀고 늦게 갱신돼도 같은 키로 직접 재시도할 때만 접수한다", async t => {
  const { setAuthenticatedFetchSession } = await vite.ssrLoadModule("/src/data/auth/authenticated-fetch.ts");
  const renewal = Promise.withResolvers();
  const started = Promise.withResolvers();
  const controller = new AbortController();
  const timeout = t.mock.method(AbortSignal, "timeout", () => controller.signal);
  const account = { id: 42 };
  const refreshed = { account, accessToken: "renewed" };
  setAuthenticatedFetchSession({ account, accessToken: "sample-42" }, () => {
    started.resolve();
    return renewal.promise;
  }, () => {});
  t.after(() => setAuthenticatedFetchSession(null, null, null));

  const { host, fill, submit, calls, button } = render(t, () => calls.length === 1
    ? Response.json({ code: "ACCESS_TOKEN_INVALID" }, { status: 401 }) : accepted());
  fill(" 이어서 보낼 의견 ");
  await submit();
  await started.promise;
  assert.equal(timeout.mock.calls[0].arguments[0], 15_000);
  await act(async () => controller.abort());
  assert.match(host.querySelector('[role="alert"]').textContent, /접수 여부를 확인하지 못했어요/);
  assert.equal(host.querySelector("textarea").readOnly, false);
  act(() => button("닫기").click());
  act(() => button("의견 보내기").click());
  assert.equal(host.querySelector("textarea").value, " 이어서 보낼 의견 ");
  await act(async () => {
    setAuthenticatedFetchSession(refreshed, null, null);
    renewal.resolve(refreshed);
  });
  assert.equal(calls.length, 1);
  timeout.mock.restore();
  await submit();
  assert.equal(calls.length, 2);
  assert.equal(calls[0].key, calls[1].key);
  assert.equal(calls[1].auth, "Bearer renewed");
  assert.match(host.textContent, /의견을 보냈어요/);
});
