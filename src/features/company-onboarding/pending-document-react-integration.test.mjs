import assert from "node:assert/strict";
import path from "node:path";
import test, { after, before } from "node:test";
import { fileURLToPath } from "node:url";

import { JSDOM } from "jsdom";
import React, { act } from "react";
import { createServer } from "vite";

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const DOCUMENT_PATH = "/auth/company/register/document";
const STORAGE_KEY = "mate.company-onboarding.document-session.v2";
const ACCOUNT_ID = 17;
const DIGEST = "a".repeat(64);

let createRoot;
let flushSync;
let connection;
let dom;
let vite;
let Guard;
let BackLink;
let BusinessAccess;
let documentSession;

const virtualModules = {
  "next/navigation": `
    export function useSearchParams() { return new URLSearchParams(window.location.search); }
    export function usePathname() { return globalThis.__MATE_TEST_PATHNAME__; }
    export function useRouter() { return globalThis.__MATE_TEST_ROUTER__; }
  `,
  "next/link": `
    import React from "react";
    export default function Link({ children, href, ...props }) {
      return React.createElement("a", { href, ...props }, children);
    }
  `,
  "@/features/auth/session/auth-session-provider": `
    export function useAuthSession() { return globalThis.__MATE_TEST_AUTH__; }
  `,
  "next/image": `
    import React from "react";
    export default function Image({ src, alt }) { return React.createElement("img", { src, alt }); }
  `,
  "@/components/ui/button": `
    import React from "react";
    export function ButtonLink({ children, href, className }) {
      return React.createElement("a", { href, className }, children);
    }
    export function Button({ children, onClick, disabled, type = "button" }) {
      return React.createElement("button", { onClick, disabled, type }, children);
    }
  `,
};

before(async () => {
  dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", {
    url: "http://localhost/auth/company/register/business-number",
    pretendToBeVisual: true,
  });
  Object.defineProperties(globalThis, {
    window: { configurable: true, value: dom.window },
    requestAnimationFrame: { configurable: true, value: dom.window.requestAnimationFrame },
    document: { configurable: true, value: dom.window.document },
    HTMLElement: { configurable: true, value: dom.window.HTMLElement },
    Event: { configurable: true, value: dom.window.Event },
    IS_REACT_ACT_ENVIRONMENT: { configurable: true, value: true, writable: true },
  });
  // 입력 이벤트를 연결하려면 React DOM보다 브라우저 환경을 먼저 준비해야 한다.
  ({ createRoot } = await import("react-dom/client"));
  ({ flushSync } = await import("react-dom"));
  globalThis.__MATE_TEST_AUTH__ = authenticated(ACCOUNT_ID);
  globalThis.__MATE_TEST_PATHNAME__ = "/auth/company/register/business-number";
  globalThis.__MATE_TEST_REPLACES__ = [];
  globalThis.__MATE_TEST_ROUTER__ = {
    replace(pathname) { globalThis.__MATE_TEST_REPLACES__.push(pathname); },
  };

  vite = await createServer({
    root: PROJECT_ROOT,
    appType: "custom",
    logLevel: "silent",
    resolve: {
      alias: [
        ...Object.keys(virtualModules).map((source) => ({
          find: source,
          replacement: `virtual:mate-test:${source}`,
        })),
        { find: "@", replacement: path.join(PROJECT_ROOT, "src") },
      ],
    },
    server: { middlewareMode: true },
    plugins: [{
      name: "mate-react-integration-mocks",
      enforce: "pre",
      resolveId(source) {
        const prefix = "virtual:mate-test:";
        return source.startsWith(prefix) ? `\0mate-test:${source.slice(prefix.length)}` : null;
      },
      load(id) {
        const prefix = "\0mate-test:";
        return id.startsWith(prefix) ? virtualModules[id.slice(prefix.length)] : null;
      },
    }],
  });

  const { createCompanyFixtureHandler } = await vite.ssrLoadModule("/src/features/reference-preview/live-fixtures/company.ts");
  const fixture = createCompanyFixtureHandler("onboarding-number-result");
  const current = await fixture(new URL("http://localhost/api/v1/account-business-connections/current"), {});
  connection = (await current.json()).data;

  ({ PendingDocumentRouteGuard: Guard } = await vite.ssrLoadModule(
    "/src/features/company-onboarding/pending-document-route-guard-client.tsx",
  ));
  ({ PendingAwareBackLink: BackLink } = await vite.ssrLoadModule(
    "/src/features/company-onboarding/pending-aware-back-link.tsx",
  ));
  ({ BusinessNumberRegistrationAccess: BusinessAccess } = await vite.ssrLoadModule(
    "/src/features/company-onboarding/business-number-registration-client.tsx",
  ));
  documentSession = await vite.ssrLoadModule(
    "/src/data/company-onboarding/document-session.ts",
  );
});

after(async () => {
  await vite?.close();
  dom?.window.close();
});

for (const kind of ["INITIAL", "REPLACEMENT"]) {
  test(`pending ${kind.toLowerCase()} blocks the real business access before fetch and redirects`, async () => {
    resetBrowser();
    const state = pending(kind, ACCOUNT_ID);
    documentSession.saveCompanyDocumentBrowserState(window.sessionStorage, state);
    let fetchCalls = 0;
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () => {
      fetchCalls += 1;
      throw new Error("business API must not run");
    };
    const root = createRoot(document.getElementById("root"));
    try {
      act(() => {
        flushSync(() => root.render(
          React.createElement(Guard, null, React.createElement(BusinessAccess)),
        ));
      });
      assert.equal(fetchCalls, 0);
      await flushEffects();
      assert.equal(fetchCalls, 0);
      assert.deepEqual(globalThis.__MATE_TEST_REPLACES__, [DOCUMENT_PATH]);
      assert.equal(document.querySelector("input"), null);
    } finally {
      await act(async () => root.unmount());
      globalThis.fetch = originalFetch;
    }
  });
}

test("pending event unmounts guarded children and hides back-link; resolved and clear restore both", async () => {
  resetBrowser();
  let childMounts = 0;
  function Child() {
    childMounts += 1;
    return React.createElement("div", { "data-testid": "business-child" }, "business");
  }
  const root = createRoot(document.getElementById("root"));
  const render = () => React.createElement(
    React.Fragment,
    null,
    React.createElement(Guard, null, React.createElement(Child)),
    React.createElement(BackLink, {
      hiddenWhenDocumentPending: true,
      href: "/auth/company/register",
    }),
  );
  try {
    act(() => flushSync(() => root.render(render())));
    await flushEffects();
    assert.ok(document.querySelector("[data-testid='business-child']"));
    assert.ok(document.querySelector("a[href='/auth/company/register']"));
    assert.equal(childMounts, 1);

    await act(async () => {
      documentSession.saveCompanyDocumentBrowserState(
        window.sessionStorage,
        pending("INITIAL", ACCOUNT_ID),
      );
      await tick();
    });
    assert.equal(document.querySelector("[data-testid='business-child']"), null);
    assert.equal(document.querySelector("a[href='/auth/company/register']"), null);
    assert.equal(childMounts, 1);

    await act(async () => {
      documentSession.saveCompanyDocumentBrowserState(
        window.sessionStorage,
        resolved(ACCOUNT_ID),
      );
      await tick();
    });
    assert.ok(document.querySelector("[data-testid='business-child']"));
    assert.ok(document.querySelector("a[href='/auth/company/register']"));
    assert.equal(childMounts, 2);

    await act(async () => {
      documentSession.saveCompanyDocumentBrowserState(
        window.sessionStorage,
        pending("REPLACEMENT", ACCOUNT_ID),
      );
      await tick();
    });
    assert.equal(document.querySelector("[data-testid='business-child']"), null);
    await act(async () => {
      documentSession.clearCompanyDocumentBrowserState(window.sessionStorage);
      await tick();
    });
    assert.ok(document.querySelector("[data-testid='business-child']"));
    assert.ok(document.querySelector("a[href='/auth/company/register']"));
  } finally {
    await act(async () => root.unmount());
  }
});

test("account and path scope changes never expose a stale ALLOW frame", async () => {
  resetBrowser();
  function Child() {
    return React.createElement("div", { "data-testid": "scoped-child" }, "allowed");
  }
  const root = createRoot(document.getElementById("root"));
  const render = () => React.createElement(Guard, null, React.createElement(Child));
  try {
    act(() => flushSync(() => root.render(render())));
    await flushEffects();
    assert.ok(document.querySelector("[data-testid='scoped-child']"));

    const nextAccountId = ACCOUNT_ID + 1;
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(pending("INITIAL", nextAccountId)));
    globalThis.__MATE_TEST_AUTH__ = authenticated(nextAccountId);
    globalThis.__MATE_TEST_PATHNAME__ = DOCUMENT_PATH;
    act(() => flushSync(() => root.render(render())));
    assert.equal(document.querySelector("[data-testid='scoped-child']"), null);
    await flushEffects();
    assert.ok(document.querySelector("[data-testid='scoped-child']"));

    globalThis.__MATE_TEST_PATHNAME__ = "/auth/company/register/business-number";
    act(() => flushSync(() => root.render(render())));
    assert.equal(document.querySelector("[data-testid='scoped-child']"), null);
    await flushEffects();
    assert.equal(document.querySelector("[data-testid='scoped-child']"), null);
    assert.deepEqual(globalThis.__MATE_TEST_REPLACES__, [DOCUMENT_PATH]);
  } finally {
    await act(async () => root.unmount());
  }
});

test("same-path account change blocks real business access and back-link on the first render", async () => {
  resetBrowser();
  const originalFetch = globalThis.fetch;
  let fetchCalls = 0;
  globalThis.fetch = async () => {
    fetchCalls += 1;
    return {
      ok: false,
      status: 404,
      text: async () => JSON.stringify({ isSuccess: false, code: "ACCOUNT_BUSINESS_CONNECTION_NOT_FOUND" }),
    };
  };
  const root = createRoot(document.getElementById("root"));
  const render = () => React.createElement(
    React.Fragment,
    null,
    React.createElement(Guard, null, React.createElement(BusinessAccess)),
    React.createElement(BackLink, {
      hiddenWhenDocumentPending: true,
      href: "/auth/company/register",
    }),
  );
  try {
    act(() => flushSync(() => root.render(render())));
    await flushEffects();
    assert.ok(document.querySelector("input"));
    assert.ok(document.querySelector("a[href='/auth/company/register']"));
    assert.equal(fetchCalls, 1);

    fetchCalls = 0;
    const nextAccountId = ACCOUNT_ID + 1;
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(pending("INITIAL", nextAccountId)));
    globalThis.__MATE_TEST_AUTH__ = authenticated(nextAccountId);
    // pathname은 의도적으로 그대로 둔다. account scope만으로 첫 render가 닫혀야 한다.
    assert.equal(globalThis.__MATE_TEST_PATHNAME__, "/auth/company/register/business-number");
    act(() => flushSync(() => root.render(render())));

    assert.equal(document.querySelector("input"), null);
    assert.equal(document.querySelector("a[href='/auth/company/register']"), null);
    assert.equal(fetchCalls, 0);
    await flushEffects();
    assert.equal(fetchCalls, 0);
    assert.deepEqual(globalThis.__MATE_TEST_REPLACES__, [DOCUMENT_PATH]);
  } finally {
    await act(async () => root.unmount());
    globalThis.fetch = originalFetch;
  }
});

test("actual registration page wrappers include the guard and document back-link policy", async () => {
  const [{ default: RegisterPage }, { default: BusinessPage }, { default: DocumentPage }] =
    await Promise.all([
      vite.ssrLoadModule("/src/app/auth/company/register/page.tsx"),
      vite.ssrLoadModule("/src/app/auth/company/register/business-number/page.tsx"),
      vite.ssrLoadModule("/src/app/auth/company/register/document/page.tsx"),
    ]);

  const registerTree = RegisterPage();
  const businessTree = BusinessPage();
  const documentTree = DocumentPage();
  assert.equal(registerTree.type, Guard);
  assert.equal(businessTree.type, Guard);
  assert.equal(documentTree.props.hideBackWhenDocumentPending, true);
});

function businessButton(label) {
  const element = [...document.querySelectorAll("button")].find((button) =>
    button.textContent.trim() === label || button.getAttribute("aria-label") === label);
  assert.ok(element, label);
  return element;
}

async function click(label) {
  await act(async () => businessButton(label).click());
}

async function enterNumber(value) {
  const input = document.querySelector("input");
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function renderBusiness(t, ...responses) {
  resetBrowser();
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    calls.push({ path: new URL(url).pathname, query: new URL(url).searchParams, method: init.method ?? "GET", headers: new Headers(init.headers), body: init.body });
    const response = await responses.shift();
    if (response instanceof Response) return response;
    if (typeof response === "string") return Response.json({ isSuccess: false, code: response }, { status: 409 });
    if (typeof response === "number") return Response.json({ isSuccess: false }, { status: response });
    return Response.json({ isSuccess: true, data: response });
  });
  const root = createRoot(document.getElementById("root"));
  t.after(async () => { await act(async () => root.unmount()); });
  const render = (access = BusinessAccess, key) => act(async () => root.render(React.createElement(access, { key })));
  await render();
  return { calls, render };
}

test("입력 중에는 조회하지 않고, 잘못된 번호는 서버 연결 없이 수정할 수 있다", async (t) => {
  const { calls } = await renderBusiness(t, 404, 400);
  assert.equal(businessButton("다음").disabled, true);
  await enterNumber("30581");
  assert.equal(document.querySelector("input").value, "305-81");
  assert.match(document.body.textContent, /5\/10/);
  await enterNumber("123-45-67890");
  assert.match(document.body.textContent, /조회되지 않는 번호예요/);
  assert.equal(businessButton("다음").disabled, true);
  await click("입력값 지우기");
  assert.equal(document.querySelector("input").value, "");
  assert.deepEqual(calls.map(({ method }) => method), ["GET"]);
  await enterNumber("3058178663");
  assert.match(document.body.textContent, /회사를 찾을 수 없어요/);
  assert.equal(calls[1].method, "POST");
});

test("11자리 이상 붙여넣은 번호를 임의로 잘라 조회하지 않고 수정한 10자리로 조회한다", async (t) => {
  const { calls } = await renderBusiness(t, 404, connection);
  await enterNumber("305-81-786631");
  const input = document.querySelector("input");
  assert.equal(input.value, "305-81-786631");
  assert.equal(input.readOnly, false);
  assert.equal(input.getAttribute("aria-invalid"), "true");
  assert.match(document.body.textContent, /10자리만 입력/);
  assert.equal(businessButton("다음").disabled, true);
  assert.deepEqual(calls.map(({ method }) => method), ["GET"]);
  await enterNumber("305-81-78663");
  assert.deepEqual(calls.map(({ method }) => method), ["GET", "POST"]);
  assert.equal(businessButton("다음").disabled, false);
});

test("10자리 입력 시 한 번만 조회하고 일부 공개 정보가 없어도 다음을 눌러 회사 확인으로 이동한다", async (t) => {
  const pending = Promise.withResolvers();
  const { calls, render } = await renderBusiness(t, 404, pending.promise);
  await enterNumber("305-81-78663");
  assert.equal(businessButton("다음").disabled, true);
  assert.equal(businessButton("입력값 지우기").disabled, true);
  globalThis.__MATE_TEST_AUTH__.authentication.accessToken = "refreshed";
  await render();
  await act(async () => pending.resolve({
    ...connection, primaryIndustry: null, companyProfile: { ...connection.companyProfile, primaryIndustry: null },
  }));
  assert.deepEqual(calls.map(({ method, path }) => [method, path]), [
    ["GET", "/api/v1/account-business-connections/current"],
    ["POST", "/api/v1/account-business-connections"],
  ]);
  assert.deepEqual(JSON.parse(calls[1].body), { businessNumber: "3058178663" });
  assert.match(document.body.textContent, /파인엠이에스/);
  assert.match(document.body.textContent, /김\*찬/);
  assert.doesNotMatch(document.body.textContent, /김용찬|회사가 맞나요/);
  assert.equal(businessButton("다음").disabled, false);
  await click("다음");
  assert.match(document.body.textContent, /회사가 맞나요/);
  await click("뒤로가기");
  assert.match(document.body.textContent, /모두 입력했어요/);
  assert.equal(calls.length, 2);
});

test("회사명이 없는 연결을 복원하고 지우기에 성공한 뒤에만 다시 입력한다", async (t) => {
  const missing = { ...connection, companyProfile: { ...connection.companyProfile, companyName: null } };
  const { calls } = await renderBusiness(t, missing, 500, null, connection);
  assert.equal(document.querySelector("input").value, "305-81-78663");
  assert.match(document.body.textContent, /회사를 찾을 수 없어요/);
  assert.equal(businessButton("다음").disabled, true);
  await click("입력값 지우기");
  assert.match(document.body.textContent, /정리하지 못했어요/);
  assert.equal(document.querySelector("input").value, "305-81-78663");
  await click("입력값 지우기");
  assert.equal(document.querySelector("input").value, "");
  await enterNumber("3058178663");
  assert.equal(businessButton("다음").disabled, false);
  assert.deepEqual(calls.map(({ method }) => method), ["GET", "DELETE", "DELETE", "POST"]);
});

test("연결 생성 실패 후 같은 키로 재시도하고 다른 회사 응답은 표시하지 않는다", async (t) => {
  const mismatch = { ...connection, companyProfile: { ...connection.companyProfile, businessNumber: "1234567891" } };
  const { calls } = await renderBusiness(t, 404, 500, mismatch, null);
  await enterNumber("3058178663");
  await click("다시 시도");
  assert.ok(calls[1].headers.get("Idempotency-Key"));
  assert.equal(calls[1].headers.get("Idempotency-Key"), calls[2].headers.get("Idempotency-Key"));
  assert.match(document.body.textContent, /일치하지 않아요/);
  assert.doesNotMatch(document.body.textContent, /파인엠이에스/);
  assert.equal(businessButton("다음").disabled, true);
  await click("입력값 지우기");
  assert.equal(document.querySelector("input").value, "");
});

test("나라장터 조회 자체가 실패하면 미등록으로 단정하지 않고 명시적으로 지운다", async (t) => {
  const step = { ...connection.enrichmentRun.steps[0], type: "NARA_REGISTERED_INDUSTRIES", status: "PERMANENT_FAILURE" };
  const failed = {
    ...connection,
    companyProfile: { ...connection.companyProfile, companyName: null },
    enrichmentRun: { ...connection.enrichmentRun, steps: [step] },
  };
  const { calls } = await renderBusiness(t, failed, null);
  assert.match(document.body.textContent, /나라장터에서 회사 정보를 불러오지 못했어요/);
  assert.doesNotMatch(document.body.textContent, /조회되지 않는 번호/);
  await click("조회 지우고 다시 입력");
  assert.equal(document.querySelector("input").value, "");
  assert.deepEqual(calls.map(({ method }) => method), ["GET", "DELETE"]);
});

function connectionWithStatus(status) {
  return { ...connection, enrichmentRun: { ...connection.enrichmentRun, status } };
}

for (const [code, message] of [
  ["ACCOUNT_ALREADY_HAS_COMPANY", /이미 회사에 소속/],
  ["ACCOUNT_BUSINESS_CONNECTION_IDEMPOTENCY_CONFLICT", /번호를 다시 입력/],
]) {
  test(`${code} 응답은 연결을 다시 조회하지 않고 안내한 뒤 입력만 지운다`, async (t) => {
    const { calls } = await renderBusiness(t, 404, code);
    await enterNumber("3058178663");
    assert.match(document.body.textContent, message);
    assert.doesNotMatch(document.body.textContent, /다시 시도/);
    await click("조회 지우고 다시 입력");
    assert.equal(document.querySelector("input").value, "");
    assert.deepEqual(calls.map(({ method }) => method), ["GET", "POST"]);
  });
}

test("삭제 경로가 없는 서버의 404 응답은 현재 연결을 확인하고 삭제 실패를 표시한다", async (t) => {
  const { calls } = await renderBusiness(t, connection, new Response(null, { status: 404 }), connection);
  await click("입력값 지우기");
  assert.equal(document.querySelector("input").value, "305-81-78663");
  assert.match(document.body.textContent, /정리하지 못했어요/);
  assert.deepEqual(calls.map(({ method, path }) => [method, path]), [
    ["GET", "/api/v1/account-business-connections/current"],
    ["DELETE", `/api/v1/account-business-connections/${connection.connectionId}`],
    ["GET", "/api/v1/account-business-connections/current"],
  ]);
});

test("삭제 경로가 없어도 현재 연결이 없다고 확인한 경우 입력을 초기화한다", async (t) => {
  const absent = Response.json({ isSuccess: false, code: "ACCOUNT_BUSINESS_CONNECTION_NOT_FOUND" }, { status: 404 });
  const { calls } = await renderBusiness(t, connection, 404, absent);
  await click("입력값 지우기");
  assert.equal(document.querySelector("input").value, "");
  assert.deepEqual(calls.map(({ method }) => method), ["GET", "DELETE", "GET"]);
});

test("다른 탭에서 연결이 바뀌면 삭제 충돌 후 새 번호를 보여 주고 직접 지울 때까지 기다린다", async (t) => {
  const other = {
    ...connection, connectionId: "other", businessNumber: "1234567891",
    companyProfile: { ...connection.companyProfile, businessNumber: "1234567891" },
  };
  const { calls } = await renderBusiness(t, 404, "ACCOUNT_BUSINESS_CONNECTION_CONFLICT", other, "ACCOUNT_BUSINESS_CONNECTION_CONFLICT", connection, null);
  await enterNumber("3058178663");
  await click("다시 시도");
  assert.equal(document.querySelector("input").value, "123-45-67891");
  assert.match(document.body.textContent, /현재 연결된 번호/);
  assert.doesNotMatch(document.body.textContent, /파인엠이에스/);
  assert.equal(businessButton("다음").disabled, true);
  await click("입력값 지우기");
  assert.deepEqual(calls.map(({ method }) => method), ["GET", "POST", "GET", "DELETE", "GET"]);
  assert.equal(calls[3].path, "/api/v1/account-business-connections/other");
  assert.equal(document.querySelector("input").value, "305-81-78663");
  await click("조회 지우고 다시 입력");
  assert.deepEqual(calls.map(({ method }) => method), ["GET", "POST", "GET", "DELETE", "GET", "DELETE"]);
  assert.equal(calls[5].path, `/api/v1/account-business-connections/${connection.connectionId}`);
  assert.equal(document.querySelector("input").value, "");
});

test("연결 충돌 후 현재 상태를 복원하고, 취소된 조회는 직접 지워서 다시 입력한다", async (t) => {
  const cancelled = connectionWithStatus("CANCELLED");
  const { calls } = await renderBusiness(t, 404, "ACCOUNT_BUSINESS_CONNECTION_CONFLICT", cancelled, null);
  await enterNumber("3058178663");
  await click("다시 시도");
  assert.match(document.body.textContent, /조회가 취소됐어요/);
  assert.equal(businessButton("다음").disabled, true);
  await click("조회 지우고 다시 입력");
  assert.deepEqual(calls.map(({ method }) => method), ["GET", "POST", "GET", "DELETE"]);
  assert.equal(document.querySelector("input").value, "");
});

test("상태를 읽지 못하면 새 연결을 만들지 않고 재시도해서 결과를 보여 준다", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { calls } = await renderBusiness(t, 404, connectionWithStatus("RUNNING"), 500, connection);
  await enterNumber("3058178663");
  await act(async () => t.mock.timers.tick(1_000));
  assert.match(document.body.textContent, /진행 상태를 불러오지 못했어요/);
  await click("다시 시도");
  await act(async () => t.mock.timers.tick(1_000));
  assert.match(document.body.textContent, /파인엠이에스/);
  assert.deepEqual(calls.map(({ method }) => method), ["GET", "POST", "GET", "GET"]);
});

test("진행 중 연결을 복원하고 지운 뒤 늦게 온 조회 결과를 무시한다", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const late = Promise.withResolvers();
  const running = connectionWithStatus("RUNNING");
  const { calls } = await renderBusiness(t, running, late.promise, null);
  assert.equal(businessButton("다음").disabled, true);
  await act(async () => t.mock.timers.tick(1_000));
  await click("입력값 지우기");
  await act(async () => late.resolve(connection));
  assert.deepEqual(calls.map(({ method }) => method), ["GET", "GET", "DELETE"]);
  assert.equal(document.querySelector("input").value, "");
  assert.doesNotMatch(document.body.textContent, /파인엠이에스/);
});

function authenticated(accountId) {
  return {
    status: "authenticated",
    authentication: { accessToken: "mate-token", account: { id: accountId, email: "a@mate.test" } },
  };
}

function pending(kind, ownerAccountId) {
  return kind === "INITIAL"
    ? {
        state: "PENDING",
        kind,
        ownerAccountId,
        idempotencyKey: "committed-key",
        metadataDigest: DIGEST,
      }
    : {
        state: "PENDING",
        kind,
        ownerAccountId,
        documentId: "document-1",
        replacesVersionId: "version-1",
        idempotencyKey: "committed-key",
        metadataDigest: DIGEST,
      };
}

function resolved(ownerAccountId) {
  return {
    state: "RESOLVED",
    ownerAccountId,
    documentId: "document-1",
    versionId: "version-1",
    versionNumber: 1,
    idempotencyKey: "committed-key",
    replacesVersionId: null,
    metadataDigest: DIGEST,
  };
}

function resetBrowser() {
  window.sessionStorage.clear();
  document.getElementById("root").replaceChildren();
  globalThis.__MATE_TEST_AUTH__ = authenticated(ACCOUNT_ID);
  globalThis.__MATE_TEST_PATHNAME__ = "/auth/company/register/business-number";
  globalThis.__MATE_TEST_REPLACES__ = [];
}

async function flushEffects() {
  await act(tick);
}

function tick() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

const existingCompany = {
  companyId: 77, companyName: "인증 회사", businessNumber: "3058178663",
  maskedRepresentativeName: "김*찬", baseAddress: "대전광역시 대덕구", verificationStatus: "VERIFIED",
};
const available = {
  company: { ...existingCompany, primaryIndustryName: "지붕판금·건축물조립" },
  availability: "AVAILABLE", positions: [], accountName: "신청자", googleVerifiedEmail: "applicant@example.invalid",
};

test("번호가 일치하는 인증 회사만 마스킹한 정보로 확인하고 기존 소속 신청 절차를 진행한다", async (t) => {
  const request = {
    company: existingCompany, requestId: 7, version: 1, status: "PENDING",
    requestedRepresentative: true, message: null, createdAt: "2026-10-01T00:00:00Z",
  };
  const { calls } = await renderBusiness(t, 404, "COMPANY_ALREADY_VERIFIED", {
    content: [{ ...existingCompany, companyId: 6, businessNumber: "1234567891" }, existingCompany],
  }, available, request);
  await enterNumber("305-81-78663");
  assert.equal(calls[2].path, "/api/v1/companies/search");
  assert.equal(calls[2].query.get("query"), "3058178663");
  assert.equal(calls[3].path, "/api/v1/companies/77/membership-application-context");
  assert.match(document.body.textContent, /이미 등록된 회사예요/);
  assert.match(document.body.textContent, /김\*찬/);
  assert.match(document.body.textContent, /지붕판금·건축물조립/);
  assert.match(document.body.textContent, /전화번호-개업일-/);
  assert.equal(document.querySelector('a[href="/qna"]').textContent, "메이트 문의하기");
  await click("뒤로가기");
  assert.equal(document.querySelector("input").value, "305-81-78663");
  await click("다음");
  await click("소속 신청하기");
  assert.match(document.body.textContent, /이 회사에 소속을/);
  await click("뒤로가기");
  assert.match(document.body.textContent, /이미 등록된 회사예요/);
  await click("소속 신청하기");
  await click("다음");
  await click("대표자예요");
  await click("다음");
  assert.equal(calls.length, 4);
  await click("다음");
  assert.equal(calls[4].path, "/api/v1/company-membership-requests");
  assert.deepEqual(JSON.parse(calls[4].body), { companyId: 77, representative: true });
  assert.match(document.body.textContent, /소속 신청을 보냈어요/);
});

for (const [scenario, company, context, message] of [
  ["인증 전", { ...existingCompany, verificationStatus: "UNVERIFIED" }, null, /인증 회사를 찾지 못했어요/],
  ["이전 등록", { ...existingCompany, verificationStatus: "LEGACY" }, null, /인증 회사를 찾지 못했어요/],
  ["번호 불일치", { ...existingCompany, businessNumber: "1234567891" }, null, /인증 회사를 찾지 못했어요/],
  ["조회 오류", null, null, /정보를 확인하지 못했어요/],
  ["신청 대상 변경", existingCompany, { ...available, company: { ...existingCompany, companyId: 91 } }, /인증 회사를 찾지 못했어요/],
  ["신청 대기 중", existingCompany, { ...available, availability: "PENDING_REQUEST_EXISTS" }, /이미 승인 대기 중/],
]) {
  test("기등록 회사가 " + scenario + " 상태일 때는 소속 신청을 열지 않는다", async (t) => {
    const { calls } = await renderBusiness(t, 404, "COMPANY_ALREADY_VERIFIED", company ? { content: [company] } : 500, context);
    await enterNumber("3058178663");
    assert.doesNotMatch(document.body.textContent, /이미 등록된 회사예요|소속 신청하기|김\*찬/);
    assert.match(document.body.textContent, message);
    await click("조회 지우고 다시 입력");
    assert.equal(document.querySelector("input").value, "");
    assert.deepEqual(calls.map(call => call.method), context ? ["GET", "POST", "GET", "GET"] : ["GET", "POST", "GET"]);
  });
}

test("폐업한 번호는 등록을 막고 새 번호 입력을 선택하면 해당 연결을 지운 뒤 다른 키로 조회한다", async (t) => {
  const closed = { ...connection, businessStatus: "CLOSED" };
  const next = { ...connection, businessNumber: "1234567891", companyProfile: { ...connection.companyProfile, businessNumber: "1234567891" } };
  const { calls } = await renderBusiness(t, 404, closed, null, next);
  await enterNumber("3058178663");
  assert.match(document.body.textContent, /폐업한 사업자로 조회돼요/);
  assert.match(document.body.textContent, /개업일-/);
  assert.equal(document.querySelector('a[href="/qna"]').textContent, "메이트 문의하기");
  await click("뒤로가기");
  assert.equal(calls.length, 2);
  await click("다음");
  assert.match(document.body.textContent, /폐업한 사업자로 조회돼요/);
  await click("다른 사업자번호로 찾기");
  assert.equal(document.querySelector("input").value, "");
  await enterNumber("1234567891");
  assert.equal(calls[2].path, "/api/v1/account-business-connections/" + closed.connectionId);
  assert.deepEqual(calls.map(call => call.method), ["GET", "POST", "DELETE", "POST"]);
  assert.notEqual(calls[1].headers.get("Idempotency-Key"), calls[3].headers.get("Idempotency-Key"));
  assert.deepEqual(JSON.parse(calls[3].body), { businessNumber: "1234567891" });
  await click("다음");
  assert.match(document.body.textContent, /회사가 맞나요/);
});

test("조회 중에는 등록을 막고 완료된 회사 정보와 폐업 결과를 함께 표시한다", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { calls } = await renderBusiness(t, 404, {
    ...connectionWithStatus("RUNNING"), businessStatus: "CLOSED",
    companyProfile: { ...connection.companyProfile, companyName: null },
  }, { ...connection, businessStatus: "CLOSED" });
  await enterNumber("3058178663");
  assert.equal(businessButton("다음").disabled, true);
  await act(async () => t.mock.timers.tick(1_000));
  assert.match(document.body.textContent, /폐업한 사업자로 조회돼요/);
  assert.match(document.body.textContent, /파인엠이에스/);
  assert.deepEqual(calls.map(call => call.method), ["GET", "POST", "GET"]);
});

test("폐업 연결을 복원할 때 회사명이 없어도 폐업과 개업 연월을 표시하며 삭제 실패 시 번호를 유지한다", async (t) => {
  const { calls } = await renderBusiness(t, {
    ...connection, businessStatus: "CLOSED",
    companyProfile: { ...connection.companyProfile, companyName: null, openingDate: "2009-02-03" },
  }, 500);
  assert.match(document.body.textContent, /폐업한 사업자로 조회돼요/);
  assert.match(document.body.textContent, /개업일2009\.02/);
  await click("다른 사업자번호로 찾기");
  assert.match(document.body.textContent, /정리하지 못했어요/);
  assert.equal(document.querySelector("input").value, "305-81-78663");
  assert.deepEqual(calls.map(call => call.method), ["GET", "DELETE"]);
});

for (const businessStatus of ["SUSPENDED", null]) {
  test("폐업이 확인되지 않은 연결 " + businessStatus + "은 기존 등록 화면으로 이동한다", async (t) => {
    await renderBusiness(t, { ...connection, businessStatus });
    await click("다음");
    assert.match(document.body.textContent, /회사가 맞나요/);
    assert.doesNotMatch(document.body.textContent, /폐업한 사업자/);
  });
}

async function submitRegistration() {
  await click("다음");
  await click("다음");
  await click("다음");
  await click("네, 대표자예요");
  await click("상관없어요!");
  const submit = [...document.querySelectorAll("button")].find(button => button.textContent.includes("메이트 시작하기"));
  await act(async () => submit.click());
}

test("등록 시점에 폐업이 확인되면 완료 화면 없이 폐업 안내로 이동한다", async (t) => {
  const { calls } = await renderBusiness(t, connection, "COMPANY_REGISTRATION_BUSINESS_CLOSED");
  await submitRegistration();
  assert.equal(calls[1].path, "/api/v1/unverified-company-registrations");
  assert.match(document.body.textContent, /폐업한 사업자로 조회돼요/);
  assert.doesNotMatch(document.body.textContent, /등록이 완료/);
});

test("조회 이후 같은 번호의 다른 인증 회사가 등록되면 회사 확인을 거쳐 소속 신청으로 이동한다", async (t) => {
  const { calls } = await renderBusiness(t, connection, "COMPANY_ALREADY_EXISTS", { content: [existingCompany] }, available);
  await submitRegistration();
  assert.match(document.body.textContent, /이미 등록된 회사예요/);
  assert.equal(calls[2].query.get("query"), connection.businessNumber);
  await click("소속 신청하기");
  assert.match(document.body.textContent, /이 회사에 소속을/);
  assert.deepEqual(calls.map(call => call.method), ["GET", "POST", "GET", "GET"]);
});

for (const [status, label] of [["REJECTED", "거절"], ["APPROVED", "승인"]]) {
  for (const entry of ["", "?entry=my"]) {
    test(`번호로 신청했다가 ${label}되면 다른 회사 찾기 한 번으로 빈 검색을 연다 (${entry || "가입"})`, async t => {
      const before = window.location.href;
      dom.reconfigure({ url: before + entry });
      t.after(() => dom.reconfigure({ url: before }));
      const pending = {
        company: existingCompany, requestId: 7, version: 1, status: "PENDING",
        requestedRepresentative: true, createdAt: "2026-10-01T00:00:00Z",
      };
      const result = { ...pending, status, rejectionReason: status === "REJECTED" ? "회사를 확인해 주세요." : null };
      const { calls, render } = await renderBusiness(t, 404, "COMPANY_ALREADY_VERIFIED",
        { content: [existingCompany] }, available, pending, result, available, result, { ...pending, requestId: 8 }, available);
      await enterNumber(existingCompany.businessNumber);
      await click("소속 신청하기");
      await click("다음");
      await click("대표자예요");
      await click("다음");
      await click("다음");
      assert.match(document.body.textContent, /소속 신청을 보냈어요/);
      globalThis.__MATE_TEST_AUTH__.authentication.accessToken = "refreshed";
      await render();
      assert.match(document.body.textContent, status === "REJECTED" ? /회사를 확인해 주세요/ : /소속 신청이 승인됐어요/);
      await click("다른 회사 찾기");
      const target = new URL(globalThis.__MATE_TEST_REPLACES__.at(-1), before);
      assert.equal(target.pathname, "/auth/company/find");
      assert.equal(target.searchParams.get("entry"), entry ? "my" : null);
      dom.reconfigure({ url: target.href });
      const { CompanyMembershipApplicationAccess } = await vite.ssrLoadModule(
        "/src/features/company-onboarding/company-membership-application-client.tsx",
      );
      await render(CompanyMembershipApplicationAccess);
      assert.equal(document.querySelector('input[aria-label="회사명 또는 사업자등록번호"]')?.value, "");
      assert.ok(businessButton("다음").disabled);
      assert.doesNotMatch(document.body.textContent, /거절|승인됐어요/);
      await render(CompanyMembershipApplicationAccess, "reload");
      assert.match(document.body.textContent, /소속 신청을 보냈어요/);
      assert.equal(calls.filter(call => call.path === "/api/v1/company-membership-requests").length, 1);
    });
  }
}

test("번호 조회 결과와 신청서를 오가도 직급과 메시지를 유지하고 다른 회사로 옮기지 않는다", async t => {
  const other = { ...existingCompany, companyId: 91, companyName: "다른 회사", businessNumber: "1234567891" };
  const positions = [{ positionId: 41, name: "대리" }];
  await renderBusiness(t, 404,
    "COMPANY_ALREADY_VERIFIED", { content: [existingCompany] }, { ...available, positions },
    "COMPANY_ALREADY_VERIFIED", { content: [other] }, { ...available, company: other, positions });
  await enterNumber(existingCompany.businessNumber);
  await click("소속 신청하기");
  await click("다음");
  await click("팀원이에요");
  await click("대리");
  await click("다음");
  await click("승인부탁드립니다.");
  for (let i = 0; i < 3; i++) await click("뒤로가기");
  assert.match(document.body.textContent, /이미 등록된 회사예요/);
  await click("소속 신청하기");
  await click("다음");
  assert.equal(businessButton("팀원이에요").getAttribute("aria-pressed"), "true");
  assert.equal(businessButton("대리").getAttribute("aria-pressed"), "true");
  await click("다음");
  assert.equal(document.querySelector("textarea").value, "승인부탁드립니다.");
  for (let i = 0; i < 4; i++) await click("뒤로가기");
  await click("입력값 지우기");
  await enterNumber(other.businessNumber);
  await click("소속 신청하기");
  assert.match(document.body.textContent, /다른 회사/);
  await click("다음");
  assert.equal(businessButton("팀원이에요").getAttribute("aria-pressed"), "false");
  await click("팀원이에요");
  assert.equal(businessButton("대리").getAttribute("aria-pressed"), "false");
  await click("대리");
  await click("다음");
  assert.equal(document.querySelector("textarea").value, "");
});

const roofTrade = { industryId: 2, code: "4991", name: "금속창호·지붕·건축물조립공사업" };
const finishTrade = { industryId: 7, code: "0037", name: "실내건축공사업" };
const concreteTrade = { industryId: 8, code: "9011", name: "철근콘크리트공사업" };
const paintingTrade = { industryId: 9, code: "4992", name: "도장공사업" };

async function renderCurrentVerification(t, options, ...responses) {
  const { CompanyDocumentRegistrationAccess } = await vite.ssrLoadModule("/src/features/company-onboarding/company-document-registration-client.tsx");
  const { documentId, versionId } = resolved(ACCOUNT_ID);
  const primaryIndustry = options.required ? null : { code: roofTrade.code, name: roofTrade.name };
  const proposal = {
    ...connection.companyProfile, proposalId: "proposal", revision: 1, documentId, versionId,
    primaryIndustry, primaryIndustrySelectionRequired: options.required ?? false,
    companyProfile: {
      ...connection.companyProfile, primaryIndustry, registeredIndustries: options.registeredIndustries ?? [finishTrade, roofTrade, concreteTrade],
      capability: { ...connection.companyProfile.capability, amountKrw: options.amountKrw ?? null, ...options.capability },
    },
    conflict: options.newCompany ? null : {
      existingCompanyId: 77, existingCompanyName: "기존 회사", decisionRequired: true,
      reuseMode: options.mode ?? "VERIFY_CURRENT_COMPANY", allowedChoices: ["REUSE_EXISTING"],
      currentCompanyIndustrySelectionAllowed: options.allowed,
    },
    businessNumberCorrection: options.correction ? {
      decisionRequired: true, currentCompanyName: "현재 회사", currentBusinessNumber: "1111111111",
      certificateBusinessNumber: connection.businessNumber, allowedChoices: ["CORRECT_CURRENT_UNVERIFIED"],
    } : null,
  };
  const processing = { documentId, versionId, status: "COMPANY_CONFIRMATION_REQUIRED", proposalId: proposal.proposalId };
  const refreshed = options.reopenReadOnly ? [processing, {
    ...proposal, revision: 2, conflict: { ...proposal.conflict, currentCompanyIndustrySelectionAllowed: false },
  }] : [];
  const { calls, render } = await renderBusiness(t, 404, processing, proposal, ...refreshed, ...responses);
  window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(resolved(ACCOUNT_ID)));
  await render(CompanyDocumentRegistrationAccess);
  if (options.correction) await confirmCurrentChoice();
  await click("다음");
  return { calls, reopen: () => render(CompanyDocumentRegistrationAccess, "reopen") };
}

async function confirmCurrentChoice() {
  await act(async () => document.querySelector('button[aria-pressed="false"]').click());
  await click("다음");
}

async function submitCurrentVerification() {
  await click("네, 대표자예요");
  await click("상관없어요!");
  const submit = [...document.querySelectorAll("button")].find(button => button.textContent.includes("메이트 시작하기"));
  await act(async () => submit.click());
}

test("현재 회사 인증을 다시 열어 편집 권한이 없어지면 이전 주력 선택을 전송하지 않는다", async t => {
  const { calls, reopen } = await renderCurrentVerification(t, { allowed: true, reopenReadOnly: true }, 503);
  await click("실내건축공사업 주력 업종으로 지정");
  await reopen();
  await click("다음");
  assert.equal(document.querySelector("[data-registration-industries]"), null);
  await click("다음");
  await confirmCurrentChoice();
  await submitCurrentVerification();
  assert.equal(calls.at(-1).path, "/api/v1/company-registrations");
  const request = JSON.parse(calls.at(-1).body);
  assert.equal(request.revision, 2);
  assert.equal(request.primaryIndustryCode, "4991");
  assert.equal(request.industryCodes, undefined);
});

test("현재 회사 인증의 업종 검색은 보유 업종을 선택 순서대로 먼저 보여 주고 중복 추가를 막는다", async t => {
  await renderCurrentVerification(t, { allowed: true }, { items: [paintingTrade, concreteTrade, finishTrade, roofTrade] });
  await click("업종 추가하기");
  const rows = document.querySelectorAll('[role="dialog"] button[aria-label$="추가됨"], [role="dialog"] button[aria-label$="추가"]');
  assert.deepEqual(Array.from(rows, row => [row.textContent, row.disabled]), [
    [roofTrade.name, true], [finishTrade.name, true], [concreteTrade.name, true], [paintingTrade.name, false],
  ]);
});

test("현재 회사 인증에서 가운데점 표기가 다른 업종도 검색할 수 있다", async t => {
  const paving = { industryId: 12, code: "4989", name: "지반조성ㆍ포장공사업" };
  await renderCurrentVerification(t, { allowed: true }, { items: [paving, finishTrade] });
  await click("업종 추가하기");
  await enterNumber("지반조성·포장");
  assert.equal(businessButton("지반조성ㆍ포장공사업 추가").disabled, false);
  assert.doesNotMatch(document.querySelector('[role="dialog"]').textContent, /실내건축/);
});

test("현재 회사 인증에서 업종 검색 결과가 없을 때만 새 탭으로 문의하기를 안내한다", async t => {
  await renderCurrentVerification(t, { allowed: true }, { items: [paintingTrade] });
  await click("업종 추가하기");
  await enterNumber("text");
  const dialog = document.querySelector('[role="dialog"]');
  assert.match(dialog.textContent, /찾는 업종이 없나요[?]다른 이름으로 찾아 보세요[.]계속 없다면 고객센터가 도와 드릴게요!/);
  const help = dialog.querySelector('a[href="/qna"]');
  assert.equal(help.textContent, "문의하기");
  assert.equal(help.target, "_blank");
  assert.equal(help.rel, "noopener noreferrer");
  await enterNumber("4992");
  assert.equal(dialog.querySelector("a"), null);
  assert.equal(businessButton("도장공사업 추가").disabled, false);
});

test("현재 회사 인증에서 업종을 제외해도 회사 자료 삭제 요청을 보내지 않고 선택을 되돌릴 수 있다", async t => {
  const { calls } = await renderCurrentVerification(t, { allowed: true }, 503);
  const exclude = "철근콘크리트공사업 이번 인증에서 제외";
  await click(exclude);
  assert.match(document.body.textContent, /이번 인증에서 제외했어요!/);
  assert.doesNotMatch(document.body.textContent, /철근콘크리트공사업/);
  await click("되돌리기");
  assert.match(document.body.textContent, /철근콘크리트공사업/);
  await click(exclude);
  await click("다음");
  await click("다음");
  await confirmCurrentChoice();
  await submitCurrentVerification();
  const writes = calls.filter(call => call.method !== "GET");
  assert.deepEqual(writes.map(call => call.path), ["/api/v1/company-registrations"]);
  assert.deepEqual(JSON.parse(writes[0].body).industryCodes, ["4991", "0037"]);
});

test("현재 회사 인증에서 주력만 선택할 때 합계 초과 후 보유 업종으로 바꾸면 이전 안내가 사라진다", async t => {
  const rejected = Response.json({ isSuccess: false, code: "COMPANY_REGISTRATION_INDUSTRY_LIMIT_EXCEEDED" }, { status: 400 });
  const { calls } = await renderCurrentVerification(t, { allowed: false, required: true },
    { items: [paintingTrade] }, rejected, { items: [roofTrade] }, 503);
  async function selectPrimary(trade) {
    await enterNumber(trade.code);
    await click("검색");
    await act(async () => document.querySelector("button strong").closest("button").click());
    await click("다음");
    await confirmCurrentChoice();
  }
  await click("다음");
  await selectPrimary(paintingTrade);
  await submitCurrentVerification();
  assert.match(document.body.textContent, /보유한 업종 중에서 주력 업종을 선택/);
  await click("뒤로가기");
  await click("이전");
  await selectPrimary(roofTrade);
  assert.doesNotMatch(document.body.textContent, /100개까지/);
  await submitCurrentVerification();
  const writes = calls.filter(call => call.method === "POST").map(call => JSON.parse(call.body));
  assert.deepEqual(writes.map(r => [r.primaryIndustryCode, r.industryCodes]), [["4992", undefined], ["4991", undefined]]);
});

test("현재 회사 인증에서 주력을 자동으로 불러온 경우 수정할 수 없는 업종 선택으로 유도하지 않는다", async t => {
  const rejected = Response.json({ isSuccess: false, code: "COMPANY_REGISTRATION_INDUSTRY_LIMIT_EXCEEDED" }, { status: 400 });
  await renderCurrentVerification(t, { allowed: false }, rejected);
  await click("다음");
  await confirmCurrentChoice();
  await submitCurrentVerification();
  assert.match(document.body.textContent, /100개까지.*회사 관리자/);
  assert.doesNotMatch(document.body.textContent, /새로 추가한 업종을 줄여/);
});

test("현재 회사 인증에서 업종 수 제한에 걸리면 추가한 업종을 빼고 다시 제출할 수 있다", async t => {
  const rejected = Response.json({ isSuccess: false, code: "COMPANY_REGISTRATION_INDUSTRY_LIMIT_EXCEEDED" }, { status: 400 });
  const { calls } = await renderCurrentVerification(t, { allowed: true }, { items: [paintingTrade] }, rejected, 503);
  await click("업종 추가하기");
  await click("도장공사업 추가");
  await click("다음");
  await click("다음");
  await confirmCurrentChoice();
  await submitCurrentVerification();
  assert.match(document.body.textContent, /기존 업종을 포함해 100개까지/);
  await click("뒤로가기");
  await click("이전");
  await click("뒤로가기");
  await click("도장공사업 이번 인증에서 제외");
  await click("다음");
  await click("다음");
  await confirmCurrentChoice();
  assert.doesNotMatch(document.body.textContent, /기존 업종을 포함해 100개까지/);
  await submitCurrentVerification();
  const writes = calls.filter(call => call.method !== "GET");
  assert.deepEqual(writes.map(call => JSON.parse(call.body).industryCodes), [
    ["4991", "0037", "9011", "4992"],
    ["4991", "0037", "9011"],
  ]);
});

test("현재 회사 인증은 업종 세 개를 보여 주고 추가와 주력 변경을 뒤로가기 후에도 한 번만 등록한다", async t => {
  const { calls } = await renderCurrentVerification(t, { allowed: true }, { items: [paintingTrade] }, 503);
  const items = document.querySelectorAll('ul[aria-label="보유 업종"] li');
  assert.equal(items.length, 3);
  assert.match(items[0].textContent, /금속창호.*나라장터에서 불러왔어요.*주력 업종/);
  await click("업종 추가하기");
  await click("도장공사업 추가");
  await click("도장공사업 주력 업종으로 지정");
  await click("뒤로가기");
  await click("다음");
  assert.equal(businessButton("도장공사업 주력 업종으로 지정").getAttribute("aria-pressed"), "true");
  await click("다음");
  await click("뒤로가기");
  assert.equal(businessButton("도장공사업 주력 업종으로 지정").getAttribute("aria-pressed"), "true");
  await click("다음");
  await click("다음");
  await confirmCurrentChoice();
  await submitCurrentVerification();
  assert.equal(calls.filter(call => call.path.includes("/company-registration-proposals/")).length, 1);
  const writes = calls.filter(call => call.method !== "GET");
  assert.deepEqual(writes.map(call => call.path), ["/api/v1/company-registrations"]);
  const posted = JSON.parse(writes[0].body);
  assert.equal(posted.primaryIndustryCode, "4992");
  assert.deepEqual(posted.industryCodes, ["4991", "0037", "9011", "4992"]);
  assert.equal(posted.conflictChoice, "REUSE_EXISTING");
});

for (const [scenario, options] of [
  ["편집 불가", { allowed: false }],
  ["이전 응답", {}],
  ["신규 회사", { newCompany: true }],
  ["통합 제안", { mode: "PROPOSE_MERGE", allowed: true }],
  ["번호 정정", { correction: true, allowed: true }],
]) {
  test("현재 회사 인증의 별도 업종 편집을 열지 않는 경우 " + scenario, async t => {
    const { calls } = await renderCurrentVerification(t, options, 503);
    assert.equal(document.querySelector("[data-registration-industries]"), null);
    await click("다음");
    if (!options.newCompany && !options.correction) await confirmCurrentChoice();
    await submitCurrentVerification();
    assert.equal(calls.at(-1).path, "/api/v1/company-registrations");
    const posted = JSON.parse(calls.at(-1).body);
    assert.equal(posted.primaryIndustryCode, "4991");
    assert.equal(posted.industryCodes, undefined);
  });
}

for (const [scenario, amountKrw, missingId] of [
  ["처음 입력", null, false],
  ["조회액 수정", "3470000000", false],
  ["원래 업종 식별자 누락 후 주력 변경", "3470000000", true],
]) {
  test("현재 회사 인증에서 주력을 바꿔도 수기로 입력한 실적은 원래 업종에 저장한다 " + scenario, async t => {
    const registration = Promise.withResolvers();
    const registeredIndustries = missingId ? [finishTrade] : [finishTrade, roofTrade];
    const { calls } = await renderCurrentVerification(t, { allowed: true, amountKrw, registeredIndustries },
      ...(missingId ? [{ items: [finishTrade, roofTrade] }] : []), registration.promise, { industries: [] }, {}, { items: [] });
    if (missingId) await click("실내건축공사업 주력 업종으로 지정");
    await click("다음");
    await click("직접 수정하기");
    await enterNumber("185000000");
    await click("다음");
    if (!missingId) {
      await click("이전");
      await click("뒤로가기");
      await click("실내건축공사업 주력 업종으로 지정");
      await click("다음");
      await click("다음");
    }
    await confirmCurrentChoice();
    await submitCurrentVerification();
    const request = JSON.parse(calls.at(-1).body);
    assert.equal(request.primaryIndustryCode, "0037");
    assert.equal(request.manualProfile, undefined);
    globalThis.__MATE_TEST_AUTH__.authentication.companyContext = { companyId: 77 };
    await act(async () => registration.resolve({ companyId: 77, registrationMode: "CONVERTED" }));
    await flushEffects();
    const writes = calls.filter(call => call.path.endsWith("/construction-capability-assessments") && call.method === "POST");
    assert.equal(writes.length, 1);
    const lookups = calls.filter(call => call.path === "/api/v1/industries");
    assert.deepEqual(lookups.map(call => call.query.get("keyword")), missingId ? [""] : []);
    const assessment = JSON.parse(writes[0].body);
    assert.equal(assessment.industryId, 2);
    assert.equal(assessment.amountKrw, "185000000");
  });
}

test("현재 회사 인증에서 주력이 미정이면 업종을 직접 지정해야 진행할 수 있다", async t => {
  const { calls } = await renderCurrentVerification(t, { allowed: true, required: true }, { items: [paintingTrade] }, 503);
  assert.equal(document.querySelectorAll('ul[aria-label="보유 업종"] li').length, 3);
  assert.equal(businessButton("다음").disabled, true);
  assert.equal(document.querySelector('ul[aria-label="보유 업종"] [aria-pressed="true"]'), null);
  await click("업종 추가하기");
  await click("도장공사업 추가");
  assert.equal(businessButton("다음").disabled, true);
  await click("도장공사업 주력 업종으로 지정");
  assert.equal(businessButton("다음").disabled, false);
  await click("도장공사업 이번 인증에서 제외");
  assert.equal(businessButton("다음").disabled, true);
  await click("철근콘크리트공사업 주력 업종으로 지정");
  await click("다음");
  await click("다음");
  await confirmCurrentChoice();
  await submitCurrentVerification();
  assert.equal(JSON.parse(calls.at(-1).body).primaryIndustryCode, "9011");
});

test("현재 회사 인증에서 실적의 업종 식별자가 없으면 코드 불일치와 조회 실패 뒤에 다시 확인한다", async t => {
  const { calls } = await renderCurrentVerification(t,
    { allowed: true, amountKrw: "3470000000", registeredIndustries: [finishTrade] },
    { items: [{ ...finishTrade, code: "49910" }] }, 503, { items: [finishTrade, roofTrade] });
  await click("실내건축공사업 주력 업종으로 지정");
  await click("다음");
  assert.match(document.body.textContent, /실적 업종의 식별정보를 확인하지 못했어요/);
  await click("다음");
  assert.match(document.body.textContent, /업종을 확인하지 못했어요/);
  await click("다음");
  await click("뒤로가기");
  await click("다음");
  assert.ok(businessButton("직접 수정하기"));
  assert.deepEqual(calls.filter(call => call.path === "/api/v1/industries").map(call => call.query.get("keyword")), ["", "", ""]);
  assert.equal(calls.some(call => call.method !== "GET"), false);
});

for (const exclude of [false, true]) {
  test("현재 회사 인증에서 기존 업종을 다시 조회하지 않는다 " + (exclude ? "이번 인증에서 제외" : "실적 없음"), async t => {
    const { calls } = await renderCurrentVerification(t,
      { allowed: true, amountKrw: exclude ? "3470000000" : null, registeredIndustries: [finishTrade] });
    await click("실내건축공사업 주력 업종으로 지정");
    if (exclude) await click("금속창호·지붕·건축물조립공사업 이번 인증에서 제외");
    await click("다음");
    assert.ok(businessButton("직접 수정하기"));
    assert.equal(calls.some(call => call.path === "/api/v1/industries"), false);
  });
}

async function saveCurrentPerformance(registration) {
  await confirmCurrentChoice();
  await submitCurrentVerification();
  globalThis.__MATE_TEST_AUTH__.authentication.companyContext = { companyId: 77 };
  await act(async () => registration.resolve({ companyId: 77, registrationMode: "CONVERTED" }));
  await flushEffects();
}

function companyChoice(legend) {
  const field = [...document.querySelectorAll("legend")].find(el => el.textContent.includes(legend));
  return field.parentElement.querySelector("button");
}

test("현재 회사 인증에서 금액 없는 조회 업종의 연도와 대표면허는 새 주력의 첫 실적으로 옮기지 않는다", async t => {
  const registration = Promise.withResolvers();
  const { calls } = await renderCurrentVerification(t, {
    allowed: true, capability: { assessmentYear: 2025, representativeLicenseStatus: "NO" },
  }, registration.promise, { industries: [] }, {}, { items: [] });
  await click("실내건축공사업 주력 업종으로 지정");
  await click("다음");
  await click("직접 수정하기");
  await enterNumber("185000000");
  await click("다음");
  await saveCurrentPerformance(registration);
  const write = calls.find(c => c.method === "POST" && c.path.endsWith("/construction-capability-assessments"));
  assert.deepEqual(JSON.parse(write.body), {
    industryId: 7, assessmentSubjectName: finishTrade.name, amountKrw: "185000000", assessmentYear: null, representativeLicense: null,
  });
});

test("현재 회사 인증에서 수기 실적 업종을 제외하면 회사 인증만 유지하며 실적을 전송하지 않는다", async t => {
  const registration = Promise.withResolvers();
  const { calls } = await renderCurrentVerification(t, { allowed: true }, registration.promise,
    { items: [{ type: "WOMEN_OWNED", status: "NO", version: 2 }] }, {});
  await click("다음");
  await click("직접 수정하기");
  await enterNumber("185000000");
  await act(async () => companyChoice("대표하는 면허").click());
  await act(async () => companyChoice("여성기업").click());
  await click("다음");
  await click("이전");
  await click("뒤로가기");
  await click(roofTrade.name + " 이번 인증에서 제외");
  await click("다음");
  assert.doesNotMatch(document.body.textContent, /1\.85억 원/);
  await click("직접 수정하기");
  assert.equal(document.querySelector("input").value, "");
  assert.equal(companyChoice("대표하는 면허").getAttribute("aria-pressed"), "false");
  assert.equal(companyChoice("여성기업").getAttribute("aria-pressed"), "true");
  await click("다음");
  await saveCurrentPerformance(registration);
  const writes = calls.filter(c => c.method !== "GET");
  assert.deepEqual(writes.map(c => c.path), ["/api/v1/company-registrations", "/api/v1/companies/77/public-certifications/WOMEN_OWNED"]);
  assert.deepEqual(JSON.parse(writes[1].body), { value: true, expectedVersion: 2 });
});

for (const editAfterRemoval of [false, true]) {
  test("현재 회사 인증에서 조회 업종을 제외한 뒤 다시 추가하면 조회 실적과 회사 인증을 함께 복원한다 " +
    (editAfterRemoval ? "제외 뒤 회사 인증만 수정" : "제외 전 실적과 회사 인증 수정"), async t => {
    const registration = Promise.withResolvers();
    const { calls } = await renderCurrentVerification(t, {
      allowed: true, amountKrw: "3470000000", capability: { assessmentYear: 2025, representativeLicenseStatus: "YES" },
    }, { items: [roofTrade] }, registration.promise, {
      industries: [{ industryCode: "4991", assessments: [{ assessmentId: "original", amountKrw: "3470000000", version: 3 }] }],
    }, {}, { items: [] });
    await click("다음");
    if (!editAfterRemoval) {
      await click("직접 수정하기");
      await enterNumber("185000000");
      await act(async () => companyChoice("여성기업").click());
      await click("다음");
      await click("이전");
    }
    await click("뒤로가기");
    await click(roofTrade.name + " 이번 인증에서 제외");
    await click("다음");
    assert.doesNotMatch(document.body.textContent, /34\.7억 원|1\.85억 원|25년 시공능력평가액/);
    if (editAfterRemoval) {
      await click("직접 수정하기");
      assert.equal(document.querySelector("input").value, "");
      await act(async () => companyChoice("여성기업").click());
      await click("다음");
      await click("이전");
    }
    await click("뒤로가기");
    await click("업종 추가하기");
    await click(roofTrade.name + " 추가");
    await click("다음");
    assert.match(document.body.textContent, /25년 시공능력평가액34\.7억 원/);
    await click("직접 수정하기");
    assert.equal(document.querySelector("input").value.replaceAll(",", ""), "3470000000");
    assert.equal(companyChoice("대표하는 면허").getAttribute("aria-pressed"), "true");
    assert.equal(companyChoice("여성기업").getAttribute("aria-pressed"), "true");
    await enterNumber("235000000");
    await click("다음");
    await saveCurrentPerformance(registration);
    const write = calls.find(c => c.method === "PATCH" && c.path.endsWith("/construction-capability-assessments/original"));
    assert.deepEqual(JSON.parse(write.body), {
      amountKrw: "235000000", assessmentYear: 2025, representativeLicense: true, expectedVersion: 3,
    });
  });
}

test("현재 회사 인증에서 주력 미정일 때 입력한 실적은 직접 선택한 업종에만 저장한다", async t => {
  const registration = Promise.withResolvers();
  const { calls } = await renderCurrentVerification(t, {
    allowed: true, required: true, amountKrw: "3470000000", capability: { assessmentYear: 2025, representativeLicenseStatus: "YES" },
  }, registration.promise, {
    industries: [{ industryCode: "4991", assessments: [{ assessmentId: "other", amountKrw: "470000000", version: 4 }] }],
  }, {}, { items: [] });
  await click("실내건축공사업 주력 업종으로 지정");
  await click("다음");
  assert.match(document.body.textContent, /34\.7억 원/);
  await click("직접 수정하기");
  assert.equal(document.querySelector("input").value, "");
  assert.equal(companyChoice("대표하는 면허").getAttribute("aria-pressed"), "false");
  await enterNumber("185000000");
  await click("다음");
  await click("이전");
  assert.match(document.body.textContent, /1\.85억 원/);
  await click("다음");
  await saveCurrentPerformance(registration);
  const writes = calls.filter(c => c.method !== "GET" && c.path.includes("construction-capability-assessments"));
  assert.deepEqual(writes.map(c => [c.method, c.path]), [["POST", "/api/v1/companies/77/construction-capability-assessments"]]);
  assert.deepEqual(JSON.parse(writes[0].body), {
    industryId: 7, assessmentSubjectName: finishTrade.name, amountKrw: "185000000", assessmentYear: null, representativeLicense: null,
  });
});
