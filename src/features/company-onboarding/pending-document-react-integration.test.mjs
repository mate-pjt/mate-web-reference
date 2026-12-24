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

async function renderDocumentPreview(t, frameId) {
  resetBrowser();
  const { FigmaOnboarding } = await vite.ssrLoadModule("/src/features/reference-preview/figma-onboarding.tsx");
  const { PreviewProvider } = await vite.ssrLoadModule("/src/features/reference-preview/preview-provider.tsx");
  t.mock.method(window, "scrollTo", () => {});
  Object.defineProperty(HTMLElement.prototype, "scrollTo", { configurable: true, value() {} });
  t.after(() => { delete HTMLElement.prototype.scrollTo; });
  const root = createRoot(document.getElementById("root"));
  t.after(async () => act(async () => root.unmount()));
  await act(async () => root.render(React.createElement(PreviewProvider, { initialProfile: {}, initialAlerts: [] },
    React.createElement(FigmaOnboarding, { frameId }))));
}

for (const [entry, frameId] of [["마이페이지", "3162:51414"], ["가입", "3140:122773"]]) {
  test(`${entry} 미리보기는 스캔, 회사 확인, 확인 화면을 차례로 보여 준다`, async (t) => {
    await renderDocumentPreview(t, frameId);
    if (entry === "가입") {
      const header = document.querySelector("header");
      assert.match(header.textContent, /메이트/);
      assert.equal(header.querySelector('a[aria-label="가입 닫기"]').getAttribute("href"), "/preview/home");
      assert.ok(document.querySelector('button[aria-label="서류 첨부 닫기"]'));
    }
    t.mock.timers.enable({ apis: ["setTimeout"] });
    await click("정보 불러오기");
    assert.match(document.body.textContent, /사업자등록증명서 텍스트 스캔 중/);
    await act(async () => t.mock.timers.tick(1_200));
    assert.match(document.body.textContent, /파인엠이에스 회사 정보 확인 중/);
    await act(async () => t.mock.timers.tick(1_200));
    assert.match(document.body.textContent, /회사가 맞나요/);
  });
}

for (const [frameId, title] of [
  ["3162:51531", "사업자등록증명서 텍스트 스캔 중..."],
  ["3162:51537", "파인엠이에스 회사 정보 확인 중..."],
  ["3140:123030", "사업자등록증명서 텍스트 스캔 중..."],
  ["3140:123075", "파인엠이에스 회사 정보 확인 중..."],
]) {
  test(`시안 ${frameId}의 대기 화면을 직접 열면 해당 단계에서 머문다`, async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    await renderDocumentPreview(t, frameId);
    await act(async () => t.mock.timers.tick(5_000));
    assert.equal(document.querySelector('[role="status"]')?.textContent, title);
  });
}

async function selectPreviewFile(file) {
  const input = document.querySelector('input[type="file"]');
  Object.defineProperty(input, "files", { configurable: true, value: [file] });
  await act(async () => input.dispatchEvent(new window.Event("change", { bubbles: true })));
}

for (const [size, bytes, accepted] of [
  ["0바이트", 0, false],
  ["정확히 10MB", 10 * 1024 * 1024, true],
  ["10MB보다 1바이트 큰", 10 * 1024 * 1024 + 1, false],
]) {
  test(`마이페이지 미리보기에서 ${size} PDF를 ${accepted ? "허용한다" : "크기 오류로 거절한다"}`, async (t) => {
    await renderDocumentPreview(t, "3162:51362");
    await selectPreviewFile(new window.File([new Uint8Array(bytes)], "증명서.pdf", { type: "application/pdf" }));
    const dialog = document.querySelector('[role="dialog"]');
    if (accepted) {
      assert.equal(dialog, null);
      assert.match(document.body.textContent, /증명서\.pdf10\.0MB/);
    } else {
      assert.match(dialog?.textContent, /파일 크기를 확인해주세요!/);
      assert.match(dialog.textContent, /내용이 있는 10MB 이하 파일을/);
      await click("확인");
    }
    assert.equal(businessButton("정보 불러오기").disabled, !accepted);
  });
}

test("마이페이지 미리보기에서 잘못된 첨부를 교체하면 새 파일의 이름과 크기가 표시된다", async (t) => {
  await renderDocumentPreview(t, "3162:51362");
  assert.equal(businessButton("정보 불러오기").disabled, true);
  await selectPreviewFile(new window.File(["문서"], "서류.txt", { type: "text/plain" }));
  assert.match(document.querySelector('[role="dialog"]').textContent, /변환해서 다시 올려주세요\./);
  await click("확인");
  const file = new window.File([new Uint8Array(1024 * 1024)], "오늘.pdf", { type: "application/pdf" });
  await selectPreviewFile(file);
  assert.match(document.body.textContent, /오늘.pdf1.0MB/);
  await click("첨부 파일 삭제");
  assert.equal(businessButton("정보 불러오기").disabled, true);
  await selectPreviewFile(file);
  assert.equal(businessButton("정보 불러오기").disabled, false);
});

test("마이페이지 서류 선택은 오류를 닫고 같은 파일을 삭제한 뒤 다시 첨부할 수 있다", async (t) => {
  resetBrowser();
  const { CompanyDocumentRegistrationClient } = await vite.ssrLoadModule(
    "/src/features/company-onboarding/company-document-registration-client.tsx",
  );
  t.mock.method(globalThis, "fetch", async () => inProgressResponse());
  const root = createRoot(document.getElementById("root"));
  const url = window.location.href;
  t.after(async () => {
    await act(async () => root.unmount());
    window.history.replaceState({}, "", url);
  });
  window.history.replaceState({}, "", DOCUMENT_PATH + "?entry=my");
  await act(async () => root.render(React.createElement(CompanyDocumentRegistrationClient, {
    accessToken: "test", accountId: ACCOUNT_ID, refreshAuthentication: async () => {},
  })));
  const attach = async (file) => {
    const input = document.querySelector('input[type="file"]');
    Object.defineProperty(input, "files", { configurable: true, value: { item: () => file } });
    await act(async () => input.dispatchEvent(new window.Event("change", { bubbles: true })));
  };
  assert.match(document.body.textContent, /사업자등록증명서를 올려주세요\./);
  assert.equal(businessButton("정보 불러오기").disabled, true);
  await attach(new window.File(["문서"], "서류.txt", { type: "text/plain" }));
  assert.match(document.querySelector('[role="dialog"]').textContent, /변환해서 다시 올려주세요\./);
  await click("확인");
  const file = new window.File(["증명"], "서류.pdf", { type: "application/pdf" });
  await attach(file);
  assert.match(document.body.textContent, /사업자등록증명서를 올려 주세요\./);
  assert.equal(businessButton("정보 불러오기").disabled, false);
  await click("첨부 파일 삭제");
  assert.equal(businessButton("정보 불러오기").disabled, true);
  await attach(file);
  assert.match(document.body.textContent, /서류.pdf/);
  assert.equal(businessButton("정보 불러오기").disabled, false);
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

for (const entry of ["signup", "my"]) {
  test(`회사 등록 방법은 ${entry} 진입 경로에 맞는 설명과 두 등록 링크를 표시한다`, async (t) => {
    resetBrowser();
    const { default: RegisterPage } = await vite.ssrLoadModule("/src/app/auth/company/register/page.tsx");
    const root = createRoot(document.getElementById("root"));
    const previous = window.location.href;
    t.after(async () => {
      await act(async () => root.unmount());
      window.history.replaceState(null, "", previous);
    });
    window.history.replaceState(null, "", "/auth/company/register" + (entry === "my" ? "?entry=my" : ""));
    await act(async () => root.render(React.createElement(RegisterPage)));
    await flushEffects();
    const upload = document.querySelector(`a[href="${DOCUMENT_PATH}"]`);
    const number = document.querySelector('a[href="/auth/company/register/business-number"]');
    assert.ok(upload && number);
    const grid = document.querySelector("[data-registration-methods]");
    assert.ok(grid.classList.contains(entry === "my" ? "gap-4" : "gap-[10px]"));
    const checkHighlight = (current) => {
      for (const card of [upload, number]) {
        assert.equal(card.classList.contains("bg-[#343a40]"), current === card);
        assert.equal(card.classList.contains("text-white"), current === card);
        assert.equal(card.classList.contains("bg-grayscale-50"), current !== card);
      }
    };
    checkHighlight(null);
    assert.match(upload.textContent, /사업자등록증명서로 등록하기사업자등록증명서를 확인하고\n인증 회사로 등록해요\./);
    assert.match(number.textContent, /사업자등록번호로 조회하기회사 정보를 먼저 확인한 뒤,\n미인증 회사로 등록해요\./);

    await act(async () => { upload.dispatchEvent(new window.MouseEvent("mouseover", { bubbles: true })); });
    checkHighlight(upload);
    await act(async () => { upload.dispatchEvent(new window.MouseEvent("mouseout", { bubbles: true, relatedTarget: number })); });
    checkHighlight(number);
    await act(async () => upload.focus());
    checkHighlight(upload);
    assert.ok(upload.textContent.endsWith(entry === "my" ? "사업자등록증명서를 확인하고\n인증 회사로 등록해요." : "사업자등록증명을 확인하고\n인증 회사로 등록해요!"));
    assert.ok(number.textContent.endsWith(entry === "my" ? "미인증 회사로 등록해요." : "미인증 회사로 등록해요!"));
    await act(async () => number.focus());
    checkHighlight(number);
    assert.ok(number.textContent.endsWith(entry === "my" ? "회사 정보를 먼저 확인한 뒤,\n미인증 회사로 등록해요." : "회사정보를 먼저 확인한 뒤,\n미인증 회사로 등록해요."));
    await act(async () => number.blur());
    checkHighlight(null);
    assert.ok(number.textContent.endsWith("회사 정보를 먼저 확인한 뒤,\n미인증 회사로 등록해요."));
  });
}

test("가입 시안은 정해진 카드에서 시작하고 포인터와 키보드로 선택을 바꿀 수 있다", async (t) => {
  resetBrowser();
  const { CompanyRegistrationMethods } = await vite.ssrLoadModule("/src/features/company-onboarding/company-option-card.tsx");
  const { onboardingState } = await vite.ssrLoadModule("/src/data/reference-preview/figma-onboarding.ts");
  const root = createRoot(document.getElementById("root"));
  t.after(async () => { await act(async () => root.unmount()); });
  const chosen = [];
  const show = async (id) => {
    const { signup, selectedChoice } = onboardingState(id);
    const preview = { signup, selected: selectedChoice, onChoose: index => chosen.push(index) };
    await act(async () => root.render(React.createElement(CompanyRegistrationMethods, { key: id, preview })));
    return document.querySelectorAll("button");
  };
  const [upload, number] = await show("3140:122589");
  assert.ok(upload.textContent.endsWith("인증 회사로 등록해요!"));
  await act(async () => { number.dispatchEvent(new window.MouseEvent("mouseover", { bubbles: true })); });
  assert.match(number.textContent, /회사정보를 먼저 확인한 뒤,/);
  await act(async () => upload.focus());
  assert.ok(upload.textContent.endsWith("인증 회사로 등록해요!"));
  await act(async () => upload.click());

  const [, selectedNumber] = await show("3140:123776");
  assert.match(selectedNumber.textContent, /회사정보를 먼저 확인한 뒤,/);
  await act(async () => selectedNumber.click());
  assert.deepEqual(chosen, [0, 1]);
});

function businessButton(label) {
  const element = [...document.querySelectorAll("button")].find((button) =>
    button.textContent.trim() === label || button.getAttribute("aria-label") === label);
  assert.ok(element, label);
  return element;
}

async function click(...labels) {
  for (const label of labels) await act(async () => businessButton(label).click());
}

async function enterNumber(value) {
  const input = document.querySelector("input");
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

function renderBusiness(t, ...responses) {
  resetBrowser();
  return renderOnboarding(t, BusinessAccess, ...responses);
}

const IN_PROGRESS_PATH = "/api/v1/company-documents/in-progress";

/** 등록 화면에 들어올 때마다 부르는 조회다. 값을 넣지 않은 테스트에서는 서버처럼 본문 없는 204로 답한다. */
let inProgressResponses = [];

async function inProgressResponse() {
  const response = await inProgressResponses.shift();
  if (response === undefined) return new Response(null, { status: 204 });
  if (typeof response === "number") return Response.json({ isSuccess: false }, { status: response });
  return Response.json({ isSuccess: true, data: response });
}

async function renderOnboarding(t, initialAccess, ...responses) {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    if (new URL(url).pathname === IN_PROGRESS_PATH) return inProgressResponse();
    calls.push({ path: new URL(url).pathname, query: new URL(url).searchParams, method: init.method ?? "GET", headers: new Headers(init.headers), body: init.body });
    const response = await responses.shift();
    if (response instanceof Response) return response;
    if (typeof response === "string") return Response.json({ isSuccess: false, code: response }, { status: 409 });
    if (typeof response === "number") return Response.json({ isSuccess: false }, { status: response });
    return Response.json({ isSuccess: true, data: response });
  });
  const root = createRoot(document.getElementById("root"));
  t.after(async () => { await act(async () => root.unmount()); });
  const render = (access = initialAccess, key) => act(async () => root.render(React.createElement(access, { key })));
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

async function mountOnboardingPreview(t) {
  resetBrowser();
  const { PreviewProvider } = await vite.ssrLoadModule("/src/features/reference-preview/preview-provider.tsx");
  const { FigmaOnboarding } = await vite.ssrLoadModule("/src/features/reference-preview/figma-onboarding.tsx");
  const root = createRoot(document.getElementById("root"));
  t.after(async () => { await act(async () => root.unmount()); });
  t.mock.method(window, "scrollTo", () => {});
  window.HTMLElement.prototype.scrollTo = () => {};
  t.after(() => { delete window.HTMLElement.prototype.scrollTo; });
  return frameId => act(async () => root.render(React.createElement(
    PreviewProvider, { key: frameId }, React.createElement(FigmaOnboarding, { frameId }),
  )));
}

for (const [empty, partial, found, missing] of [
  ["3162:52075", "4051:84756", "4051:84886", "4051:85064"],
  ["3141:52692", "3141:52750", "3991:66463", "3141:52809"],
]) {
  const numberInput = () => {
    const input = document.querySelector('input[aria-label="사업자등록번호"]');
    assert.ok(input, "사업자등록번호 입력란");
    return input;
  };

  test("번호 조회 미리보기는 빈 번호에 입력 방법을 안내하고 다음을 막는다. " + empty, async t => {
    const render = await mountOnboardingPreview(t);
    await render(empty);
    assert.equal(numberInput().value, "");
    assert.match(document.body.textContent, /숫자 10자리를 입력하면 바로 찾아 드려요/);
    assert.equal(businessButton("다음").disabled, true);
  });

  test("번호 조회 미리보기는 직접 입력한 번호를 조회 결과와 회사 확인 화면에 그대로 표시한다. " + empty, async t => {
    const render = await mountOnboardingPreview(t);
    await render(empty);
    await enterNumber("1234567890");
    assert.match(document.body.textContent, /123-45-67890/);
    assert.doesNotMatch(document.body.textContent, /305-81-78663/);
    await click("다음");
    assert.match(document.body.textContent, /회사가 맞나요/);
    assert.match(document.body.textContent, /123-45-67890/);
    assert.doesNotMatch(document.body.textContent, /305-81-78663/);
  });

  test("번호 조회 미리보기는 다섯 자리에서 열 자리로 채우면 바로 결과를 보여준다. " + partial, async t => {
    const render = await mountOnboardingPreview(t);
    await render(partial);
    assert.equal(numberInput().value, "305-81");
    assert.match(document.body.textContent, /5\/10/);
    assert.equal(businessButton("다음").disabled, true);
    await enterNumber("3058178663");
    assert.match(document.body.textContent, /대표 김\*찬/);
    assert.equal(businessButton("다음").disabled, false);
    await click("다음");
    assert.match(document.body.textContent, /회사가 맞나요/);
    await click("뒤로가기");
    assert.equal(numberInput().value, "305-81-78663");
    assert.match(document.body.textContent, /대표 김\*찬/);
  });

  test("번호 조회 미리보기는 대표자 이름을 가리고 번호를 지우면 결과도 지운다. " + found, async t => {
    const render = await mountOnboardingPreview(t);
    await render(found);
    assert.equal(numberInput().value, "305-81-78663");
    assert.match(document.body.textContent, /대표 김\*찬/);
    assert.doesNotMatch(document.body.textContent, /김용찬/);
    assert.equal(businessButton("다음").disabled, false);
    await click("입력값 지우기");
    assert.equal(numberInput().value, "");
    assert.doesNotMatch(document.body.textContent, /대표 김\*찬/);
    assert.equal(businessButton("다음").disabled, true);
  });

  test("번호 조회 미리보기는 조회 실패 시 번호를 고칠 수 있고 다음을 막는다. " + missing, async t => {
    const render = await mountOnboardingPreview(t);
    await render(missing);
    assert.match(numberInput().value, /^\d{3}-\d{2}-\d{5}$/);
    assert.match(document.body.textContent, /조회되지 않는 번호예요/);
    assert.match(document.body.textContent, /회사를 찾을 수 없어요/);
    assert.equal(businessButton("다음").disabled, true);
    await enterNumber("30581");
    assert.equal(numberInput().value, "305-81");
    assert.doesNotMatch(document.body.textContent, /회사를 찾을 수 없어요/);
  });
}

test("번호 가입 업종 시안은 빈 목록에서 다음을 막고 추가를 되돌리거나 실적 확인 후 선택한 업종으로 돌아온다", async t => {
  const render = await mountOnboardingPreview(t);
  await render("3141:52919");
  assert.match(document.body.textContent, /어떤 업종으로 입찰에 참여하시나요/);
  assert.equal(businessButton("다음").disabled, true);
  await click("업종을 직접 추가해 주세요.");
  const add = document.querySelector('[role="dialog"] button[aria-label$=" 추가"]');
  assert.ok(add, "추가할 업종");
  const industry = add.textContent;
  await click(industry + " 추가", "되돌리기");
  assert.equal(businessButton("다음").disabled, true);
  await click("업종을 직접 추가해 주세요.", industry + " 추가");
  assert.equal(businessButton("다음").disabled, false);
  await click("다음");
  assert.match(document.body.textContent, /실적이 맞나요/);
  await click("뒤로가기");
  assert.equal(businessButton(industry + " 주력 업종으로 지정").getAttribute("aria-pressed"), "true");
  await click("뒤로가기");
  assert.match(document.body.textContent, /회사가 맞나요/);
  await click("다음");
  assert.equal(businessButton(industry + " 주력 업종으로 지정").getAttribute("aria-pressed"), "true");
  await click("뒤로가기", "뒤로가기");
  assert.equal(document.querySelector('input[aria-label="사업자등록번호"]').value, "305-81-78663");
  assert.equal(document.querySelector('input[type="file"]'), null);
});

test("번호 가입 업종 시안은 조회 업종이 없으면 평가액과 대표면허를 비우고 원래 업종을 추가하면 조회값을 표시한다", async t => {
  const render = await mountOnboardingPreview(t);
  await render("3141:52919");
  await click("업종을 직접 추가해 주세요.", "실내건축공사업 추가", "다음");
  assert.match(document.body.textContent, /실적이 맞나요/);
  assert.match(document.body.textContent, /시공능력평가액-/);
  assert.match(document.body.textContent, /대표면허-/);
  assert.doesNotMatch(document.body.textContent, /25년 시공능력평가액|다시 올리기/);
  await click("직접 입력하기");
  assert.equal(document.querySelector('input[aria-label="시공능력평가액"]').value, "");
  await click("뒤로가기", "뒤로가기", "업종 추가하기", "지붕판금·건축물조립 추가", "다음");
  assert.match(document.body.textContent, /25년 시공능력평가액34\.7억 원/);
  assert.match(document.body.textContent, /대표면허미보유/);
});

test("번호 가입 업종 시안은 다시 들어오면 수기 실적을 유지하고 입력한 업종을 지우면 회사 인증만 유지한다", async t => {
  const render = await mountOnboardingPreview(t);
  await render("3141:52919");
  await click("업종을 직접 추가해 주세요.", "실내건축공사업 추가", "다음", "직접 입력하기");
  await enterNumber("185000000");
  await finishManualPerformance({ license: true, women: true });
  await click("뒤로가기", "뒤로가기", "다음");
  assert.match(document.body.textContent, /1\.85억 원/);
  assert.match(document.body.textContent, /대표면허보유/);
  await click("뒤로가기", "실내건축공사업 삭제", "업종을 직접 추가해 주세요.", "철근콘크리트공사업 추가", "다음");
  assert.match(document.body.textContent, /시공능력평가액-/);
  assert.match(document.body.textContent, /대표면허-/);
  await click("직접 입력하기");
  assert.equal(document.querySelector('input[aria-label="시공능력평가액"]').value, "");
  await click("잘 모르겠어요!", "다음");
  assert.equal(businessButton("네, 있어요").getAttribute("aria-pressed"), "false");
  await click("아니요, 없어요", "다음");
  assert.equal(businessButton("여성기업").getAttribute("aria-pressed"), "true");
});

for (const frameId of ["3141:54519", "3141:54963", "3141:55492", "3141:55594", "3141:55269"]) {
  test("번호 조회 시안에서 회사 정보를 거쳐 번호 입력으로 돌아간다. " + frameId, async t => {
    const render = await mountOnboardingPreview(t);
    await render(frameId);
    await click("뒤로가기", "뒤로가기", "뒤로가기");
    assert.ok(document.querySelector('input[aria-label="사업자등록번호"]'));
    assert.equal(document.querySelector('input[type="file"]'), null);
  });
}

test("조회 불가 시안에서 다시 조회하고 뒤로가면 입력했던 사업자등록번호를 유지한다", async t => {
  const render = await mountOnboardingPreview(t);
  await render("3141:53001");
  const input = () => document.querySelector('input[aria-label="사업자등록번호"]');
  const previous = input().value;
  assert.equal(previous.replace(/\D/g, "").length, 10);
  await click("조회하기");
  assert.match(document.body.textContent, /회사가 맞나요/);
  await click("뒤로가기");
  assert.equal(input()?.value, previous);
  assert.equal(document.querySelector('input[type="file"]'), null);
});

test("실적 미리보기에서 다시 올리기는 등록한 경로로 돌아가고 번호 등록의 수기 요약을 표시한다", async t => {
  const render = await mountOnboardingPreview(t);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const choose = async label => {
    await click(label === "사업자등록번호로 조회하기" ? "서류 첨부 닫기" : "뒤로가기");
    const button = [...document.querySelectorAll("button")].find(item => item.textContent.includes(label));
    assert.ok(button, label);
    await act(async () => button.click());
  };
  const retryDocument = async () => {
    await choose("사업자등록증명서로 등록하기");
    const input = document.querySelector('input[type="file"]');
    Object.defineProperty(input, "files", { value: [new window.File(["서류"], "등록증.pdf", { type: "application/pdf" })] });
    await act(async () => input.dispatchEvent(new Event("change", { bubbles: true })));
    await click("정보 불러오기");
    await act(async () => t.mock.timers.tick(1200));
    await act(async () => t.mock.timers.tick(1200));
    await click("다음", "다시 올리기");
    assert.ok(document.querySelector('input[type="file"]'));
  };
  await render("4051:75331");
  assert.match(document.body.textContent, /다시 올리거나 직접 입력해 주세요!/);
  await click("다시 올리기");
  assert.ok(document.querySelector('input[aria-label="사업자등록번호"]'));
  await retryDocument();
  await render("3141:54055");
  await click("다시 올리기");
  assert.ok(document.querySelector('input[type="file"]'));
  await choose("사업자등록번호로 조회하기");
  await enterNumber("3058178663");
  await click("다음", "다음", "다시 올리기");
  assert.ok(document.querySelector('input[aria-label="사업자등록번호"]'));
  await retryDocument();
  await render("4051:75412");
  assert.deepEqual([...document.querySelectorAll("dl > dd:first-of-type")].map(e => e.textContent),
    ["34.7억 원", "보유", "해당 없음", "해당 없음", "해당 없음"]);
});

function performanceConnection(type, status) {
  const step = { ...connection.enrichmentRun.steps[0], type, status };
  return {
    ...connection,
    companyProfile: { ...connection.companyProfile, capability: { ...connection.companyProfile.capability, amountKrw: null } },
    enrichmentRun: { ...connection.enrichmentRun, steps: [step] },
  };
}

for (const type of ["G2B_CAPABILITY_REPORT", "PUBLIC_PROCUREMENT_CONSTRUCTION_PERFORMANCE"]) {
  test(type + " 조회 실패일 때 같은 사업자번호로 재조회하고 새 결과를 보여 준다", async t => {
    const { calls } = await renderBusiness(t, performanceConnection(type, "PERMANENT_FAILURE"), null, connection);
    await click("다음", "다음", "다음");
    assert.match(document.body.textContent, /실적 정보를 불러오지 못했어요/);
    assert.match(document.body.textContent, /다시 올리거나 직접 입력해 주세요!/);
    await click("다시 올리기");
    assert.deepEqual(calls.map(call => call.method), ["GET", "DELETE", "POST"]);
    assert.equal(JSON.parse(calls[2].body).businessNumber, connection.businessNumber);
    await click("다음", "다음", "다음");
    assert.match(document.body.textContent, /34.7억 원/);
  });
}

for (const [failed, action] of [[true, "다시 올리기"], [true, "직접 입력하기"], [false, "직접 입력하기"], [false, "다음"], [undefined, "다음"]]) {
  test(`서류 가입에서 실적 조회 실패 표시가 ${failed ?? "누락"}일 때 ‘${action}’ 버튼으로 진행한다`, async t => {
    resetBrowser();
    const { CompanyDocumentRegistrationClient } = await vite.ssrLoadModule("/src/features/company-onboarding/company-document-registration-client.tsx");
    const state = resolved(ACCOUNT_ID);
    documentSession.saveCompanyDocumentBrowserState(window.sessionStorage, state);
    const { companyProfile } = performanceConnection("G2B_CAPABILITY_REPORT", failed ? "PERMANENT_FAILURE" : "NO_DATA");
    const proposal = {
      ...companyProfile, companyProfile, proposalId: "proposal-1", revision: 1, performanceLookupFailed: failed,
      documentId: state.documentId, versionId: state.versionId, primaryIndustrySelectionRequired: false,
    };
    const responses = {
      [`/api/v1/company-documents/${state.documentId}`]: { status: "COMPANY_CONFIRMATION_REQUIRED", proposalId: proposal.proposalId },
      [`/api/v1/company-registration-proposals/${proposal.proposalId}`]: proposal,
    };
    t.mock.method(globalThis, "fetch", async url => {
      const data = responses[new URL(url).pathname];
      assert.ok(data);
      return Response.json({ isSuccess: true, data });
    });
    const root = createRoot(document.getElementById("root"));
    t.after(async () => { await act(async () => root.unmount()); });
    await act(async () => root.render(React.createElement(CompanyDocumentRegistrationClient, {
      accountId: ACCOUNT_ID, accessToken: "test", refreshAuthentication: async () => {},
    })));
    await click("다음", "다음");
    assert.equal(document.body.textContent.includes("실적 정보를 불러오지 못했어요"), failed === true);
    await click(action);
    if (action === "다시 올리기") {
      assert.ok(document.querySelector('input[type="file"]'));
      return;
    }
    if (action === "직접 입력하기") {
      await click("잘 모르겠어요!", "다음", "아니요, 없어요", "다음", "여성기업");
      const lookupFailed = step => document.querySelector(`[data-registration-performance="${step}"]`).dataset.performanceLookupFailed;
      assert.equal(lookupFailed("certifications"), String(failed));
      await act(async () => document.querySelector('button[type="submit"]').click());
      assert.equal(lookupFailed("summary"), String(failed));
      assert.doesNotMatch(document.body.textContent, /다시 올리기/);
      await click("다음");
    }
    assert.match(document.body.textContent, /대표자예요/);
  });
}

test("실적 조회는 성공했지만 자료가 없으면 재조회 없이 다음으로 이동한다", async t => {
  const { calls } = await renderBusiness(t, performanceConnection("G2B_CAPABILITY_REPORT", "NO_DATA"));
  await click("다음", "다음", "다음");
  assert.doesNotMatch(document.body.textContent, /실적 정보를 불러오지 못했어요/);
  await click("다음");
  assert.match(document.body.textContent, /대표자예요/);
  assert.equal(calls.length, 1);
});

test("서버 앞단이 읽을 수 없는 400을 보내면 없는 회사로 단정하지 않고 같은 조회를 다시 시도할 수 있다", async (t) => {
  const { calls } = await renderBusiness(t, 404, new Response("<html>400</html>", { status: 400 }), connection);
  await enterNumber("3058178663");
  assert.doesNotMatch(document.body.textContent, /회사를 찾을 수 없어요/);
  await click("다시 시도");
  assert.equal(calls[1].headers.get("Idempotency-Key"), calls[2].headers.get("Idempotency-Key"));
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

const verifiedCertificate = {
  proposedTelephoneNumber: "042-000-0000",
  documentId: "document-1", versionId: "version-1", versionNumber: 1, current: true,
  documentType: "BUSINESS_REGISTRATION_CERTIFICATE", status: "COMPANY_CONFIRMATION_REQUIRED",
  proposalId: "proposal-1", updatedAt: "2026-10-01T00:00:00Z", failureCode: null, canRetry: false, retryExpiresAt: null,
  extractedFields: {
    businessNumber: "3058178663", companyName: "인증 회사", representativeName: "김용찬",
    openingDate: "2009-02-01", businessAddress: "대전광역시 대덕구",
  },
};

async function renderCertificate(t, entry, ...responses) {
  resetBrowser();
  const previous = window.location.href;
  window.history.replaceState(null, "", DOCUMENT_PATH + (entry === "마이페이지" ? "?entry=my" : ""));
  t.after(() => window.history.replaceState(null, "", previous));
  globalThis.__MATE_TEST_PATHNAME__ = DOCUMENT_PATH;
  documentSession.saveCompanyDocumentBrowserState(window.sessionStorage, resolved(ACCOUNT_ID));
  const { CompanyDocumentRegistrationAccess } = await vite.ssrLoadModule(
    "/src/features/company-onboarding/company-document-registration-client.tsx",
  );
  return renderOnboarding(t, CompanyDocumentRegistrationAccess, ...responses);
}

function renderVerifiedCertificate(t, entry, processing, ...responses) {
  return renderCertificate(t, entry, processing, "COMPANY_ALREADY_VERIFIED", ...responses);
}

async function selectCertificateFile() {
  const input = document.querySelector('input[type="file"]');
  const file = new File(["%PDF-1.4"], "다른서류.pdf", { type: "application/pdf" });
  Object.defineProperty(input, "files", { value: { item: () => file } });
  await act(async () => input.dispatchEvent(new Event("change", { bubbles: true })));
  return file;
}

async function submitFile(t, calls) {
  const file = await selectCertificateFile();
  const start = calls.length;
  await act(async () => {
    businessButton("정보 불러오기").click();
    await t.waitFor(() => assert.ok(calls.length > start));
  });
  const request = calls[start];
  assert.equal(request.method, "POST");
  assert.equal(JSON.parse(request.body).originalFilename, file.name);
  return request;
}

async function assertReplacement(t, calls, versionId) {
  const request = await submitFile(t, calls);
  assert.equal(request.path, "/api/v1/company-documents/document-1/versions");
  assert.equal(JSON.parse(request.body).replacesVersionId, versionId);
  const key = request.headers.get("Idempotency-Key");
  assert.ok(key && key !== "committed-key");
  // 503은 요청 결과를 알 수 없으므로 같은 판본과 요청 번호로 복구해야 한다.
  const intent = JSON.parse(window.sessionStorage.getItem(STORAGE_KEY));
  assert.equal(intent.kind, "REPLACEMENT");
  assert.equal(intent.replacesVersionId, versionId);
  assert.equal(intent.idempotencyKey, key);
}

const changedCertificate = { ...verifiedCertificate, versionId: "version-2", versionNumber: 2 };

async function confirmLatestCertificate(t, calls) {
  assert.equal(calls.at(-1).method, "GET");
  assert.equal(calls.at(-1).path, "/api/v1/company-documents/document-1");
  assert.equal(document.querySelector('input[type="file"]'), null);
  assert.match(document.body.textContent, /인증 회사/);
  assert.match(document.body.textContent, /305[-]?81[-]?78663/);
  assert.match(document.body.textContent, /2번째/);
  assert.doesNotMatch(document.body.textContent, /김용찬|소속 신청하기/);
  const count = calls.length;
  await click("이 서류 교체하기");
  assert.equal(calls.length, count);
  await assertReplacement(t, calls, "version-2");
}

for (const [entry, message] of [
  ["마이페이지", "서류 검증이 완료된 회사로 소속 신청이 필요해요."],
  ["가입", "서류 검증이 끝난 회사예요. 소속을 신청해 주세요."],
]) {
  test(entry + " 서류에서 이미 인증한 회사를 확인하면 번호 재입력 없이 소속 신청을 연다", async (t) => {
    const { calls } = await renderVerifiedCertificate(t, entry, verifiedCertificate, {
      content: [{ ...existingCompany, companyId: 6, businessNumber: "1234567891" }, existingCompany],
    }, available, 503);
    assert.match(document.body.textContent, /이미 등록된 회사예요!소속 신청을 해볼까요\?/);
    assert.equal(document.querySelector('[role="status"]').textContent, message);
    assert.match(document.body.textContent, /김\*찬/);
    assert.doesNotMatch(document.body.textContent, /김용찬/);
    assert.match(document.body.textContent, /305-81-78663/);
    assert.match(document.body.textContent, /전화번호042-000-0000개업일2009\.02/);
    assert.equal(document.querySelector('a[href="/qna"]').textContent, "메이트 문의하기");
    assert.equal(calls.find(call => call.path === "/api/v1/companies/search")?.query.get("query"), "3058178663");
    assert.ok(calls.some(call => call.path === "/api/v1/companies/77/membership-application-context"));
    await click("소속 신청하기");
    assert.match(document.body.textContent, /이 회사에 소속을/);
    await click("뒤로가기");
    assert.match(document.body.textContent, /이미 등록된 회사예요!/);
    await click("뒤로가기");
    assert.ok(document.querySelector('input[type="file"]'));
    assert.ok(calls.every(call => call.method === "GET"));
    await assertReplacement(t, calls, "version-1");
  });
}

for (const [entry, path] of [
  ["마이페이지", "/auth/company/find?entry=my"],
  ["가입", "/auth/company/find"],
]) {
  test(entry + " 서류로 소속을 신청하면 새로고침해도 대기 상태와 취소 버튼을 복원한다", async (t) => {
    const pending = {
      company: existingCompany, requestId: 7, version: 1, status: "PENDING",
      requestedRepresentative: true, createdAt: "2026-10-01T00:00:00Z",
    };
    const { calls, render } = await renderVerifiedCertificate(t, entry, verifiedCertificate,
      { content: [existingCompany] }, available, pending, pending, available);
    await click("소속 신청하기");
    await click("다음");
    await click("대표자예요");
    await click("다음");
    assert.deepEqual(globalThis.__MATE_TEST_REPLACES__, []);
    await click("다음");
    assert.match(document.body.textContent, /소속 신청을 보냈어요/);
    assert.deepEqual(globalThis.__MATE_TEST_REPLACES__, [path]);
    window.history.replaceState(null, "", path);
    globalThis.__MATE_TEST_PATHNAME__ = window.location.pathname;
    const { CompanyMembershipApplicationAccess } = await vite.ssrLoadModule(
      "/src/features/company-onboarding/company-membership-application-client.tsx",
    );
    await render(CompanyMembershipApplicationAccess, "새로고침");
    assert.match(document.body.textContent, /소속 신청을 보냈어요/);
    assert.equal(businessButton("소속 신청 취소하기").disabled, false);
    assert.equal(calls.filter(call => call.path === "/api/v1/company-membership-requests/me").length, 1);
    assert.equal(calls.filter(call => call.method === "POST").length, 1);
  });
}

test("서류에서 소속 신청 전송이 실패하면 신청서를 유지한다", async t => {
  await renderVerifiedCertificate(t, "가입", verifiedCertificate, { content: [existingCompany] }, available, 503);
  await click("소속 신청하기");
  await click("다음");
  await click("대표자예요");
  await click("다음");
  await click("다음");
  assert.deepEqual(globalThis.__MATE_TEST_REPLACES__, []);
  assert.ok(document.querySelector("textarea"));
  assert.equal(businessButton("다음").disabled, false);
});

for (const [reason, fields] of [
  ["이미 교체됨", { current: false }],
  ["문서가 다름", { documentId: "document-2" }],
  ["판본이 다름", { versionId: "version-2" }],
  ["판독한 정보 없음", { extractedFields: null }],
]) {
  test("현재 서류를 특정하지 못하면 회사를 자동으로 검색하지 않는다 · " + reason, async (t) => {
    const { calls } = await renderVerifiedCertificate(t, "가입", { ...verifiedCertificate, ...fields }, changedCertificate, 503);
    assert.ok(document.querySelector('a[href="/auth/company/find"]'));
    assert.ok(calls.every(call => !call.path.includes("/companies/")));
    assert.doesNotMatch(document.body.textContent, /김용찬|305-81-78663|042-000-0000|소속 신청하기/);
    await click("파일 다시 선택");
    await confirmLatestCertificate(t, calls);
  });
}

test("서류 교체가 판본 충돌로 거절되면 복구 잠금을 풀고 현재 판본을 다시 확인한다", async t => {
  const { calls } = await renderVerifiedCertificate(t, "마이페이지", verifiedCertificate,
    { content: [existingCompany] }, available, "COMPANY_DOCUMENT_VERSION_CONFLICT", changedCertificate, 503);
  await click("뒤로가기");
  const request = await submitFile(t, calls);
  assert.equal(request.path, "/api/v1/company-documents/document-1/versions");
  assert.equal(JSON.parse(request.body).replacesVersionId, "version-1");
  assert.equal(window.sessionStorage.getItem(STORAGE_KEY), null);
  assert.doesNotMatch(document.body.textContent, /같은 요청 다시 확인/);
  assert.equal(calls.filter(call => call.method === "POST").length, 1);
  await confirmLatestCertificate(t, calls);
});

test("같은 계정의 로그인 갱신은 소속 신청서의 메시지를 유지한다", async t => {
  const { calls, render } = await renderVerifiedCertificate(t, "가입", verifiedCertificate,
    { content: [existingCompany] }, available, changedCertificate);
  await click("소속 신청하기");
  await click("다음");
  await click("대표자예요");
  await click("다음");
  await click("승인부탁드립니다.");
  const count = calls.length;
  globalThis.__MATE_TEST_AUTH__.authentication.accessToken = "refreshed";
  await render();
  assert.equal(document.querySelector("textarea")?.value, "승인부탁드립니다.");
  assert.equal(calls.length, count);
});

test("같은 계정의 로그인 갱신은 교체에 동의하고 선택한 파일을 유지한다", async t => {
  const { calls, render } = await renderVerifiedCertificate(t, "마이페이지", changedCertificate,
    verifiedCertificate, changedCertificate);
  await click("파일 다시 선택");
  await click("이 서류 교체하기");
  const file = await selectCertificateFile();
  const count = calls.length;
  globalThis.__MATE_TEST_AUTH__.authentication.accessToken = "refreshed";
  await render();
  assert.equal(document.querySelector('input[type="file"]')?.files.item(0), file);
  assert.equal(businessButton("정보 불러오기").disabled, false);
  assert.equal(calls.length, count);
});

for (const phase of ["인증 결과", "교체 충돌", "교체 동의 후"]) {
  test(phase + " 새로고침은 서류를 다시 확인하고 동의한 판본만 교체한다", async t => {
    const conflict = phase !== "인증 결과";
    const { calls, render } = await renderVerifiedCertificate(t, "마이페이지", verifiedCertificate,
      { content: [existingCompany] }, available, ...(conflict ? ["COMPANY_DOCUMENT_VERSION_CONFLICT", verifiedCertificate] : []),
      changedCertificate, 503);
    if (conflict) {
      await click("뒤로가기");
      await submitFile(t, calls);
      assert.match(document.body.textContent, /1번째/);
      if (phase === "교체 동의 후") await click("이 서류 교체하기");
    }
    const count = calls.length;
    await render(undefined, "새로고침");
    assert.equal(calls.length, count + 1);
    assert.equal(window.sessionStorage.getItem(STORAGE_KEY), null);
    await confirmLatestCertificate(t, calls);
    const afterFailure = calls.length;
    await render(undefined, "응답 유실 직후");
    assert.equal(calls.length, afterFailure);
    assert.match(document.body.textContent, /이전 문서 생성 요청/);
  });
}

test("현재 서류 재확인은 다른 계정과 미리보기에서 실행하지 않는다", async t => {
  const { calls, render } = await renderVerifiedCertificate(t, "가입", verifiedCertificate,
    { content: [existingCompany] }, available, changedCertificate, 503);
  const count = calls.length;
  globalThis.__MATE_TEST_AUTH__ = authenticated(ACCOUNT_ID + 1);
  await render(undefined, "다른 회원");
  assert.equal(calls.length, count);
  globalThis.__MATE_TEST_AUTH__ = authenticated(ACCOUNT_ID);
  window.history.replaceState(null, "", "/preview/live?state=review");
  await render(undefined, "미리보기");
  assert.equal(calls.length, count);
  window.history.replaceState(null, "", DOCUMENT_PATH);
  await render(undefined, "본인");
  await confirmLatestCertificate(t, calls);
});

test("재확인할 서류가 사라지면 이전 문서 번호를 지운다", async t => {
  const { calls, render } = await renderVerifiedCertificate(t, "가입", verifiedCertificate,
    { content: [existingCompany] }, available, 404);
  const count = calls.length;
  await render(undefined, "첫 재확인");
  assert.equal(calls.length, count + 1);
  await render(undefined, "다음 접속");
  assert.equal(calls.length, count + 1);
  assert.ok(document.querySelector('input[type="file"]'));
});

test("현재 서류를 다시 볼 때 다른 문서, 교체 후보나 조회 오류로는 파일을 올리지 않는다", async t => {
  const { calls } = await renderVerifiedCertificate(t, "가입", changedCertificate,
    { ...changedCertificate, documentId: "document-2" }, { ...changedCertificate, current: false }, 503, changedCertificate, 503);
  await click("파일 다시 선택");
  for (let i = 0; i < 3; i++) {
    assert.doesNotMatch(document.body.textContent, /이 서류 교체하기|김용찬|3058178663/);
    assert.equal(document.querySelector('input[type="file"]'), null);
    assert.ok(calls.every(call => call.method === "GET"));
    await click("상태 다시 확인");
  }
  await confirmLatestCertificate(t, calls);
});

const failedReplacement = { ...changedCertificate, status: "REUPLOAD_REQUIRED", extractedFields: null, proposalId: null };

for (const status of ["REUPLOAD_REQUIRED", "OCR_FAILED", "VERIFICATION_REJECTED", "VERIFICATION_FAILED"]) {
  test("판본 충돌 뒤 현재 서류를 다시 확인하고 실패한 판본만 교체한다 · " + status, async t => {
    const failed = { ...failedReplacement, status };
    const { calls, render } = await renderVerifiedCertificate(t, "가입", verifiedCertificate,
      { content: [existingCompany] }, available, "COMPANY_DOCUMENT_VERSION_CONFLICT", failed, failed, 503);
    await click("뒤로가기");
    await submitFile(t, calls);
    assert.match(document.body.textContent, /2번째 서류/);
    assert.doesNotMatch(document.body.textContent, /305-81-78663|김용찬|상태 다시 확인/);
    await click("이 서류 교체하기");
    await render(undefined, "새로고침");
    assert.match(document.body.textContent, /2번째 서류/);
    assert.equal(document.querySelector('input[type="file"]'), null);
    assert.equal(calls.filter(call => call.method === "POST").length, 1);
    await click("이 서류 교체하기");
    await assertReplacement(t, calls, "version-2");
  });
}

for (const [failureCode, shown, hidden] of [
  ["BUSINESS_NOT_ACTIVE", /휴업하거나 폐업한 사업자예요.*국세청에 휴업 또는 폐업으로 등록되어 있어요/s, /일치하지 않아요|문서에서 정보를 확인하지 못했어요/],
  ["NTS_AUTHENTICITY_MISMATCH", /국세청 등록정보와 일치하지 않아요/, /휴업|폐업/],
]) {
  test("국세청 확인에서 거절된 서류는 실제 이유를 안내한다 · " + failureCode, async t => {
    const failed = { ...failedReplacement, status: "VERIFICATION_REJECTED", failureCode };
    const { calls } = await renderVerifiedCertificate(t, "가입", verifiedCertificate,
      { content: [existingCompany] }, available, "COMPANY_DOCUMENT_VERSION_CONFLICT", failed);
    await click("뒤로가기");
    await submitFile(t, calls);
    assert.match(document.body.textContent, shown);
    assert.doesNotMatch(document.body.textContent, hidden);
    assert.ok(businessButton("이 서류 교체하기"));
  });
}

for (const [status, endpoint] of [["OCR_FAILED", "ocr-attempts"], ["VERIFICATION_FAILED", "verification-attempts"]]) {
  test("재확인한 서류가 같은 파일 재시도를 허용하면 현재 판본으로 다시 확인한다 · " + status, async t => {
    const retryable = { ...failedReplacement, status, canRetry: true };
    const { calls, render } = await renderVerifiedCertificate(t, "마이페이지", verifiedCertificate,
      { content: [existingCompany] }, available, retryable, { status: "ACCEPTED" }, changedCertificate, 503);
    await render(undefined, "새로고침");
    assert.match(document.body.textContent, /2번째 서류/);
    assert.doesNotMatch(document.body.textContent, /이 서류 교체하기|재업로드/);
    await click("같은 파일로 다시 확인");
    assert.deepEqual(calls.filter(call => call.method === "POST").map(call => call.path),
      ["/api/v1/company-documents/document-1/versions/version-2/" + endpoint]);
    await confirmLatestCertificate(t, calls);
  });
}

test("재확인한 서류의 재시도 중 또 교체되면 최신 판본을 안내하고 자동 전송하지 않는다", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { calls, render } = await renderVerifiedCertificate(t, "마이페이지", verifiedCertificate,
    { content: [existingCompany] }, available, { ...failedReplacement, status: "OCR_FAILED", canRetry: true },
    { status: "OCR_PENDING" }, { ...failedReplacement, status: "OCR_PROCESSING" },
    { ...failedReplacement, versionId: "version-3", versionNumber: 3 });
  await render(undefined, "새로고침");
  await click("같은 파일로 다시 확인");
  await act(async () => t.mock.timers.tick(1_000));
  assert.match(document.body.textContent, /3번째 서류/);
  assert.ok(businessButton("이 서류 교체하기"));
  const count = calls.length;
  await act(async () => t.mock.timers.tick(1_000));
  assert.equal(calls.length, count);
  assert.equal(calls.filter(call => call.method === "POST").length, 1);
});

test("재확인한 실패 서류가 다른 문서이거나 현재 판본이 아니면 교체나 재시도를 열지 않는다", async t => {
  const { calls, render } = await renderVerifiedCertificate(t, "가입", verifiedCertificate,
    { content: [existingCompany] }, available, { ...failedReplacement, current: false },
    { ...failedReplacement, documentId: "document-2", canRetry: true });
  await render(undefined, "새로고침");
  await click("상태 다시 확인");
  assert.doesNotMatch(document.body.textContent, /같은 파일로 다시 확인|이 서류 교체하기|재업로드/);
  assert.ok(calls.every(call => call.method === "GET"));
});

/** 새 서류 첨부 화면을 열고 파일을 고르는 함수와 함께 돌려준다. */
async function renderUpload(t, documentBox, saved, ...responses) {
  resetBrowser();
  if (saved) documentSession.saveCompanyDocumentBrowserState(window.sessionStorage, saved);
  const previous = window.location.href;
  window.history.replaceState(null, "", DOCUMENT_PATH);
  t.after(() => window.history.replaceState(null, "", previous));
  const { CompanyDocumentRegistrationClient } = await vite.ssrLoadModule(
    "/src/features/company-onboarding/company-document-registration-client.tsx",
  );
  const login = { accessToken: "test" };
  const { calls, render } = await renderOnboarding(t, () => React.createElement(CompanyDocumentRegistrationClient, {
    ...login, accountId: ACCOUNT_ID, refreshAuthentication: async () => {}, ...(documentBox ? { onCloseDocumentBox() {} } : {}),
  }), ...responses);
  await flushEffects();
  const upload = async (name, type, label = documentBox ? "업로드하기" : saved ? "같은 요청 다시 확인" : "정보 불러오기") => {
    const file = new File(["첨부"], name, { type });
    const input = document.querySelector('input[type="file"]');
    Object.defineProperty(input, "files", { configurable: true, value: Object.assign([file], { item: () => file }) });
    await act(async () => input.dispatchEvent(new Event("change", { bubbles: true })));
    const count = calls.length;
    await act(async () => {
      // 복구 화면에는 같은 이름의 파일 선택 버튼이 먼저 나온다. 보내는 버튼은 마지막이다.
      [...document.querySelectorAll("button")].filter(({ textContent }) => textContent === label).at(-1).click();
      await t.waitFor(() => assert.ok(calls.length > count));
    });
    await flushEffects();
    return calls[count];
  };
  return { calls, login, render, upload };
}

for (const documentBox of [false, true]) {
  for (const [status, message] of [[415, "올릴 수 없는 파일 형식이에요!"], [413, "파일 크기를 확인해주세요!"]]) {
    test(`${documentBox ? "서류함" : "가입"}에서 서버가 ${status}로 거절하면 같은 파일을 요구하지 않고 다른 파일을 바로 올릴 수 있다`, async t => {
      const { upload } = await renderUpload(t, documentBox, null, status, 503);
      const first = await upload("첫서류.pdf", "application/pdf");
      assert.equal(window.sessionStorage.getItem(STORAGE_KEY), null);
      assert.ok(document.querySelector('[role="dialog"]').textContent.includes(message));
      assert.doesNotMatch(document.body.textContent, /같은 (요청|파일)/);
      await click(documentBox ? "다시 업로드하기" : "확인");
      const second = await upload("올바른서류.pdf", "application/pdf");
      assert.equal(second.path, "/api/v1/company-documents");
      assert.equal(JSON.parse(second.body).originalFilename, "올바른서류.pdf");
      assert.notEqual(second.headers.get("Idempotency-Key"), first.headers.get("Idempotency-Key"));
    });
  }
}

test("형식 외의 이유로 거절되면 다시 올리거나 사업자번호로 등록할 수 있고 잠금이 남지 않는다", async t => {
  const { upload } = await renderUpload(t, false, null, 400);
  await upload("서류.pdf", "application/pdf");
  assert.match(document.body.textContent, /서류를 접수하지 못했어요/);
  assert.ok(businessButton("재업로드"));
  assert.ok(document.querySelector('a[href="/auth/company/register/business-number"]'));
  // 사업자번호 등록 화면은 이 값이 대기 상태일 때 서류 화면으로 돌려보낸다.
  assert.equal(window.sessionStorage.getItem(STORAGE_KEY), null);
});

test("JFIF 사진은 서버가 받는 jpg 이름으로 보낸다", async t => {
  const { upload } = await renderUpload(t, false, null, 503);
  const request = await upload("사업자등록증명.jfif", "image/jpeg");
  assert.equal(JSON.parse(request.body).originalFilename, "사업자등록증명.jpg");
  assert.equal(JSON.parse(request.body).contentType, "image/jpeg");
});

const interruptedUpload = {
  ...verifiedCertificate, status: "UPLOAD_READY", extractedFields: null, proposalId: null, proposedTelephoneNumber: null,
};

/** 창을 닫거나 기기를 바꿔 이 탭에는 기록이 없고 서버에만 진행 중 서류가 있는 상태로 연다. */
async function renderResumed(t, documentBox, inProgress, ...responses) {
  inProgressResponses = inProgress;
  t.after(() => { inProgressResponses = []; });
  return renderUpload(t, documentBox, null, ...responses);
}

for (const documentBox of [false, true]) {
  test(`${documentBox ? "서류함" : "가입"}에서 올리다 끊긴 서류가 서버에 남아 있으면 새로 등록하지 않고 그 서류를 바꿔 올린다`, async t => {
    const { calls, upload } = await renderResumed(t, documentBox, [interruptedUpload], 503);
    assert.match(document.body.textContent, /이전에 올리던 서류가 끝나지 않았어요/);
    const request = await upload("새서류.pdf", "application/pdf");
    assert.equal(request.path, "/api/v1/company-documents/document-1/versions");
    assert.equal(JSON.parse(request.body).replacesVersionId, "version-1");
    assert.equal(calls.length, 1);
  });
}

const interruptedReplacement = { ...interruptedUpload, versionId: "version-2", versionNumber: 2, current: false };
const replacementVersions = [{ versionId: "version-2", current: false }, { versionId: "version-1", current: true }];

test("교체하다 끊긴 서류는 교체 전 판본을 찾아 바꿔 올린다", async t => {
  const { calls, upload } = await renderResumed(t, false, [interruptedReplacement], replacementVersions, 503);
  assert.equal(calls[0].path, "/api/v1/company-documents/document-1/versions");
  const request = await upload("새서류.pdf", "application/pdf");
  assert.equal(request.method, "POST");
  assert.equal(JSON.parse(request.body).replacesVersionId, "version-1");
});

test("교체하던 판본의 업로드 기한이 남아 거절되면 기다리라고 알리고 같은 파일을 요구하지 않는다", async t => {
  const { calls, upload } = await renderResumed(t, false, [interruptedReplacement], replacementVersions,
    "COMPANY_DOCUMENT_VERSION_CONFLICT", interruptedReplacement, replacementVersions, interruptedReplacement, 503);
  await upload("새서류.pdf", "application/pdf");
  assert.match(document.body.textContent, /30분/);
  assert.doesNotMatch(document.body.textContent, /같은 요청 다시 확인/);
  await click("상태 다시 확인");
  await flushEffects();
  const request = await upload("새서류.pdf", "application/pdf");
  assert.equal(request.path, "/api/v1/company-documents/document-1/versions");
  assert.equal(JSON.parse(request.body).replacesVersionId, "version-1");
  assert.equal(calls.filter(call => call.method === "POST").length, 2);
});

test("교체 응답을 잃은 뒤 같은 요청이 거절돼도 기다렸다가 새 파일로 바꿀 수 있다", async t => {
  const { upload } = await renderResumed(t, false, [interruptedReplacement], replacementVersions,
    503, "COMPANY_DOCUMENT_VERSION_CONFLICT", interruptedReplacement, replacementVersions, interruptedReplacement, 503);
  await upload("새서류.pdf", "application/pdf");
  await click("같은 요청 다시 확인");
  await upload("새서류.pdf", "application/pdf", "같은 요청 다시 확인");
  assert.match(document.body.textContent, /30분/);
  await click("상태 다시 확인");
  await flushEffects();
  const request = await upload("다른서류.pdf", "application/pdf");
  assert.equal(request.method, "POST");
  assert.equal(JSON.parse(request.body).replacesVersionId, "version-1");
});

test("이어 하던 서류가 다른 곳에서 바뀌어 거절되면 기다리라고 하지 않고 현재 서류를 확인하게 한다", async t => {
  const { upload } = await renderResumed(t, false, [{ ...interruptedReplacement, status: "REUPLOAD_REQUIRED" }], replacementVersions,
    "COMPANY_DOCUMENT_VERSION_CONFLICT", { ...verifiedCertificate, versionId: "version-3", versionNumber: 3 }, 503);
  await click("재업로드");
  await upload("새서류.pdf", "application/pdf");
  assert.doesNotMatch(document.body.textContent, /30분/);
  assert.match(document.body.textContent, /3번째 서류/);
  await click("이 서류 교체하기");
  const request = await upload("새서류.pdf", "application/pdf");
  assert.equal(JSON.parse(request.body).replacesVersionId, "version-3");
});

test("이어 하던 서류를 다른 기기에서 새로 교체했으면 같은 파일을 요구하지 않고 바뀐 판본을 기준으로 올린다", async t => {
  const { render, upload } = await renderResumed(t, false, [interruptedUpload],
    { ...interruptedReplacement, versionId: "version-3", versionNumber: 3 },
    [{ versionId: "version-3", current: false }, { versionId: "version-2", current: true }], 503);
  await render(undefined, "새로고침");
  await flushEffects();
  assert.doesNotMatch(document.body.textContent, /같은 파일/);
  const request = await upload("새서류.pdf", "application/pdf");
  assert.equal(JSON.parse(request.body).replacesVersionId, "version-2");
});

test("회사 확인 정보를 불러오는 동안에는 새 파일을 올릴 수 없다", async t => {
  let answer;
  await renderResumed(t, false, [verifiedCertificate], new Promise(resolve => { answer = resolve; }), { content: [existingCompany] }, available);
  assert.equal(document.querySelectorAll('input[type="file"]').length, 0);
  await act(async () => { answer("COMPANY_ALREADY_VERIFIED"); await tick(); });
  assert.match(document.body.textContent, /소속 신청하기/);
});

test("닫은 창의 늦은 조회 결과가 다시 연 창의 요청 기록을 지우지 않는다", async t => {
  let answer;
  const { render, upload } = await renderResumed(t, false, [new Promise(resolve => { answer = resolve; })], 503);
  await render(undefined, "다시 열기");
  await flushEffects();
  await upload("새서류.pdf", "application/pdf");
  const saved = window.sessionStorage.getItem(STORAGE_KEY);
  assert.equal(JSON.parse(saved).state, "PENDING");
  await act(async () => { answer(interruptedUpload); await tick(); });
  assert.equal(window.sessionStorage.getItem(STORAGE_KEY), saved);
});

test("닫은 창에 늦게 온 회사 확인 결과가 다시 연 창의 요청 기록을 지우지 않는다", async t => {
  let answer;
  const { render, upload } = await renderResumed(t, false, [verifiedCertificate], new Promise(resolve => { answer = resolve; }),
    { ...interruptedUpload, versionId: "version-1" }, 503);
  await render(undefined, "다시 열기");
  await flushEffects();
  await upload("새서류.pdf", "application/pdf");
  const saved = window.sessionStorage.getItem(STORAGE_KEY);
  assert.equal(JSON.parse(saved).state, "PENDING");
  await act(async () => { answer("COMPANY_ALREADY_VERIFIED"); await tick(); });
  assert.equal(window.sessionStorage.getItem(STORAGE_KEY), saved);
});

test("로그인이 갱신돼 다시 조회한 뒤에는 이전 조회의 늦은 결과가 새 요청 기록을 지우지 않는다", async t => {
  let answer;
  const changed = { ...interruptedReplacement, versionId: "version-3", versionNumber: 3 };
  const versions = [{ versionId: "version-3", current: false }, { versionId: "version-2", current: true }];
  const { login, render, upload } = await renderResumed(t, false, [interruptedUpload],
    changed, new Promise(resolve => { answer = resolve; }), changed, versions, 503);
  await render(undefined, "새로고침");
  await flushEffects();
  login.accessToken = "renewed";
  await render(undefined, "새로고침");
  await flushEffects();
  await upload("새서류.pdf", "application/pdf");
  const saved = window.sessionStorage.getItem(STORAGE_KEY);
  assert.equal(JSON.parse(saved).state, "PENDING");
  await act(async () => { answer(versions); await tick(); });
  assert.equal(window.sessionStorage.getItem(STORAGE_KEY), saved);
});

test("상태 확인이 1초보다 늦어 조회가 겹쳐도 늦은 결과가 고른 파일을 지우지 않는다", async t => {
  let answer;
  const { calls, upload } = await renderResumed(t, false, [interruptedReplacement], replacementVersions,
    "COMPANY_DOCUMENT_VERSION_CONFLICT", interruptedReplacement, replacementVersions,
    new Promise(resolve => { answer = resolve; }), interruptedReplacement);
  await upload("새서류.pdf", "application/pdf");
  const count = calls.length;
  await click("상태 다시 확인");
  await t.waitFor(async () => { await flushEffects(); assert.equal(calls.length, count + 2); }, { timeout: 3000 });
  await flushEffects();
  await selectCertificateFile();
  assert.match(document.body.textContent, /다른서류.pdf/);
  await act(async () => { answer(interruptedReplacement); await tick(); });
  assert.match(document.body.textContent, /다른서류.pdf/);
});

test("진행 중 서류를 찾는 동안 로그인이 갱신되면 다시 찾아 이어 간다", async t => {
  let answer;
  const { login, render } = await renderResumed(t, false, [new Promise(resolve => { answer = resolve; }), interruptedUpload]);
  login.accessToken = "renewed";
  await render();
  await flushEffects();
  assert.match(document.body.textContent, /이전에 올리던 서류가 끝나지 않았어요/);
  await act(async () => { answer(verifiedCertificate); await tick(); });
  assert.match(document.body.textContent, /이전에 올리던 서류가 끝나지 않았어요/);
});

test("회사 확인만 남기고 끊긴 서류는 파일을 다시 올리지 않고 회사 확인으로 이어진다", async t => {
  const { calls } = await renderResumed(t, false, [verifiedCertificate], "COMPANY_ALREADY_VERIFIED", { content: [existingCompany] }, available);
  assert.equal(calls[0].path, "/api/v1/company-registration-proposals/proposal-1");
  assert.ok(calls.every(call => call.method === "GET"));
  assert.match(document.body.textContent, /소속 신청하기/);
});

test("이어 갈 회사 확인 정보를 읽지 못하면 새로 올리게 하지 않고 다시 확인하게 한다", async t => {
  const { calls } = await renderResumed(t, false, [verifiedCertificate],
    503, verifiedCertificate, "COMPANY_ALREADY_VERIFIED", { content: [existingCompany] }, available);
  assert.equal(document.querySelector('input[type="file"]'), null);
  await click("상태 다시 확인");
  await flushEffects();
  assert.match(document.body.textContent, /소속 신청하기/);
  assert.ok(calls.every(call => call.method === "GET"));
});

test("판독에 실패하고 끊긴 서류는 실패를 알리고 그 서류를 바꿔 올린다", async t => {
  const { upload } = await renderResumed(t, false, [{ ...interruptedUpload, status: "REUPLOAD_REQUIRED" }], 503);
  assert.match(document.body.textContent, /문서에서 정보를 확인하지 못했어요/);
  await click("재업로드");
  const request = await upload("새서류.pdf", "application/pdf");
  assert.equal(request.path, "/api/v1/company-documents/document-1/versions");
});

test("새 등록이 진행 중 서류 때문에 거절되면 그 서류를 찾아 이어 가고 같은 요청을 되풀이하지 않는다", async t => {
  // 들어올 때 조회가 실패했거나, 그사이 다른 기기에서 등록을 시작한 경우다.
  const { upload } = await renderResumed(t, false, [503, interruptedUpload], "COMPANY_DOCUMENT_VERSION_CONFLICT", 503);
  assert.equal((await upload("서류.pdf", "application/pdf")).path, "/api/v1/company-documents");
  assert.doesNotMatch(document.body.textContent, /같은 요청 다시 확인/);
  assert.match(document.body.textContent, /이전에 올리던 서류가 끝나지 않았어요/);
  const request = await upload("서류.pdf", "application/pdf");
  assert.equal(request.path, "/api/v1/company-documents/document-1/versions");
});

test("거절된 채 갇혀 있던 등록 요청도 같은 파일을 다시 고르면 진행 중 서류로 이어진다", async t => {
  inProgressResponses = [interruptedUpload];
  t.after(() => { inProgressResponses = []; });
  const { upload } = await renderUpload(t, false, await pendingFor("INITIAL", "서류.pdf", "application/pdf"), "COMPANY_DOCUMENT_VERSION_CONFLICT", 503);
  await upload("서류.pdf", "application/pdf");
  assert.match(document.body.textContent, /이전에 올리던 서류가 끝나지 않았어요/);
  const request = await upload("다른서류.pdf", "application/pdf", "정보 불러오기");
  assert.equal(request.path, "/api/v1/company-documents/document-1/versions");
});

test("등록이 거절됐는데 진행 중 서류가 없으면 잠금을 풀고 다시 올리게 한다", async t => {
  const { upload } = await renderResumed(t, false, [], "COMPANY_DOCUMENT_VERSION_CONFLICT");
  await upload("서류.pdf", "application/pdf");
  assert.match(document.body.textContent, /서류를 접수하지 못했어요/);
  assert.equal(window.sessionStorage.getItem(STORAGE_KEY), null);
});

test("진행 중 서류를 찾는 동안 파일을 고르면 고른 파일을 지우지 않는다", async t => {
  let answer;
  const { calls } = await renderResumed(t, false, [new Promise(resolve => { answer = resolve; })], 503);
  await selectCertificateFile();
  await act(async () => { answer(interruptedUpload); await tick(); });
  assert.match(document.body.textContent, /다른서류.pdf/);
  assert.equal(businessButton("정보 불러오기").disabled, false);
  assert.equal(calls.length, 0);
});

/** 브라우저에 남은 요청과 같은 파일로 인정되도록 실제 파일의 비교값을 넣는다. */
async function pendingFor(kind, name, type) {
  const bytes = new TextEncoder().encode("첨부");
  const sha256 = Buffer.from(await crypto.subtle.digest("SHA-256", bytes)).toString("hex");
  return { ...pending(kind, ACCOUNT_ID), metadataDigest: await documentSession.digestCompanyDocumentMetadata({
    documentType: "BUSINESS_REGISTRATION", originalFilename: name, contentType: type, sizeBytes: bytes.length, sha256,
  }) };
}

test("이전 화면에서 거절돼 갇힌 JFIF도 같은 파일을 다시 고르면 받는 이름으로 이어서 보낸다", async t => {
  const { upload } = await renderUpload(t, false, await pendingFor("INITIAL", "사업자등록증명.jfif", "image/jpeg"), 503);
  const request = await upload("사업자등록증명.jfif", "image/jpeg");
  assert.equal(request.headers.get("Idempotency-Key"), "committed-key");
  assert.equal(JSON.parse(request.body).originalFilename, "사업자등록증명.jpg");
});

for (const documentBox of [false, true]) {
  for (const [status, reason, next] of [
    [415, "올릴 수 없는 파일 형식이에요!", documentBox ? "다시 업로드하기" : "확인"],
    [413, "파일 크기를 확인해주세요!", documentBox ? "다시 업로드하기" : "확인"],
    [400, "서류를 접수하지 못했어요", documentBox ? "다시 업로드하기" : "재업로드"],
  ]) test(`${documentBox ? "서류함" : "가입"}에서 결과를 모르던 교체 요청이 ${status}로 거절되면 이유를 먼저 알리고 현재 서류를 확인해 교체한다`, async t => {
    const { calls, upload } = await renderUpload(t, documentBox, await pendingFor("REPLACEMENT", "교체.pdf", "application/pdf"),
      status, { ...changedCertificate, status: "OCR_PROCESSING", extractedFields: null }, changedCertificate, 503);
    await upload("교체.pdf", "application/pdf");
    assert.equal(window.sessionStorage.getItem(STORAGE_KEY), null);
    assert.ok(document.body.textContent.includes(reason), document.body.textContent);
    assert.doesNotMatch(document.body.textContent, /같은 (요청|파일)/);
    assert.equal(calls.length, 1);
    // 현재 서류가 판독 중이면 끝날 때까지 기다렸다가, 확인한 판본만 새 파일로 바꾼다.
    await click(next);
    await t.waitFor(async () => { await flushEffects(); assert.match(document.body.textContent, /2번째 서류입니다/); }, { timeout: 3000 });
    await click("이 서류 교체하기");
    const request = await upload("새서류.pdf", "application/pdf", documentBox ? undefined : "정보 불러오기");
    assert.equal(request.path, "/api/v1/company-documents/document-1/versions");
    assert.equal(JSON.parse(request.body).replacesVersionId, "version-2");
  });
}

test("서류함에서 이전 서류의 재시도 기한이 지났어도 새 파일이 거절된 이유를 먼저 알린다", async t => {
  const expired = { ...failedReplacement, versionId: "version-1", status: "OCR_FAILED", canRetry: true, retryExpiresAt: "2026-01-01T00:00:00Z" };
  const { upload } = await renderUpload(t, true, resolved(ACCOUNT_ID), expired, 503, 400, expired);
  assert.match(document.body.textContent, /재시도 기한이 지났어요/);
  await click("다시 업로드하기");
  await upload("교체.pdf", "application/pdf");
  await click("같은 요청 다시 확인");
  await upload("교체.pdf", "application/pdf");
  assert.match(document.body.textContent, /서류를 접수하지 못했어요/);
  assert.doesNotMatch(document.body.textContent, /재시도 기한이 지났어요/);
});

test("휴업·폐업으로 거절된 뒤 다시 올리다 실패하면 이전 거절 이유를 제목에 남기지 않는다", async t => {
  const { calls } = await renderCertificate(t, "가입",
    { ...failedReplacement, status: "VERIFICATION_REJECTED", failureCode: "BUSINESS_NOT_ACTIVE" }, 503);
  assert.match(document.body.textContent, /휴업하거나 폐업한 사업자예요/);
  await click("재업로드");
  await submitFile(t, calls);
  await click("같은 요청 다시 확인");
  // 중단된 요청과 다른 파일을 고르면 복구 단계 없이 오류 화면으로 바로 돌아온다.
  const input = document.querySelector('input[type="file"]');
  const other = new File(["%PDF-1.7 다른 내용"], "또다른서류.pdf", { type: "application/pdf" });
  Object.defineProperty(input, "files", { configurable: true, value: { item: () => other } });
  await act(async () => input.dispatchEvent(new Event("change", { bubbles: true })));
  await act(async () => [...document.querySelectorAll("button")]
    .filter(button => button.textContent === "같은 요청 다시 확인").at(-1).click());
  await t.waitFor(async () => {
    await flushEffects();
    assert.match(document.body.textContent, /같은 파일을 올려 주세요/);
  });
  assert.doesNotMatch(document.body.textContent, /휴업|폐업/);
});

for (const [failureCode, title, hidden] of [
  ["BUSINESS_NOT_ACTIVE", "휴업하거나 폐업한 사업자예요", /일치하지 않아요/],
  ["NTS_AUTHENTICITY_MISMATCH", "등록정보를 확인해 주세요", /휴업|폐업/],
]) {
  test("서류함에서 처음 등록할 때도 거절된 실제 이유를 안내한다 · " + failureCode, async t => {
    resetBrowser();
    documentSession.saveCompanyDocumentBrowserState(window.sessionStorage, resolved(ACCOUNT_ID));
    const { CompanyDocumentRegistrationClient } = await vite.ssrLoadModule(
      "/src/features/company-onboarding/company-document-registration-client.tsx",
    );
    await renderOnboarding(t, () => React.createElement(CompanyDocumentRegistrationClient, {
      accessToken: "test", accountId: ACCOUNT_ID, refreshAuthentication: async () => {}, onCloseDocumentBox() {},
    }), { ...failedReplacement, status: "VERIFICATION_REJECTED", failureCode });
    await flushEffects();
    const dialog = document.querySelector('[role="dialog"]');
    assert.equal(dialog.querySelector("h2").textContent, title);
    assert.doesNotMatch(dialog.textContent, hidden);
  });
}

test("판독 실패 후 재업로드는 기존 문서의 확인한 판본만 교체한다", async t => {
  const { calls } = await renderCertificate(t, "가입", { ...verifiedCertificate, status: "OCR_FAILED", proposalId: null }, 503);
  await click("재업로드");
  const request = await submitFile(t, calls);
  assert.equal(request.path, "/api/v1/company-documents/document-1/versions");
  assert.equal(JSON.parse(request.body).replacesVersionId, "version-1");
});

async function submitCertificateWithConflict(t, entry, fields, ...responses) {
  const proposal = {
    ...verifiedCertificate.extractedFields, proposalId: "proposal-1", documentId: "document-1", versionId: "version-1",
    revision: 1, baseAddress: existingCompany.baseAddress, detailAddress: null, telephoneNumber: "042-111-2222",
    primaryIndustry: connection.primaryIndustry, primaryIndustrySelectionRequired: false, publicInformationComparison: null,
    companyProfile: connection.companyProfile, conflict: null, businessNumberCorrection: null, ...fields,
  };
  const { calls } = await renderCertificate(t, entry, verifiedCertificate, proposal, "COMPANY_ALREADY_VERIFIED", ...responses);
  await submitConfirmedRegistration();
  assert.deepEqual(calls.slice(0, 3).map(call => [call.method, call.path]), [
    ["GET", "/api/v1/company-documents/document-1"],
    ["GET", "/api/v1/company-registration-proposals/proposal-1"],
    ["POST", "/api/v1/company-registrations"],
  ]);
  return calls;
}

test("최종 등록 중 회사가 인증되면 제안 전화번호를 우선 표시하고 소속 신청을 연다", async t => {
  const calls = await submitCertificateWithConflict(t, "마이페이지", {}, { content: [existingCompany] }, available);
  assert.match(document.body.textContent, /전화번호042-111-2222개업일2009\.02/);
  assert.equal(calls.find(call => call.path === "/api/v1/companies/search")?.query.get("query"), "3058178663");
  await click("소속 신청하기");
  assert.match(document.body.textContent, /이 회사에 소속을/);
  assert.equal(calls.filter(call => call.method === "POST").length, 1);
});

for (const [reason, fields] of [
  ["문서", { documentId: "document-2" }],
  ["판본", { versionId: "version-2" }],
  ["사업자번호", { businessNumber: "1234567891" }],
]) {
  test("최종 등록 중 인증된 회사의 제안과 서류가 다르면 자동 검색 없이 현재 서류를 확인하고 교체한다 · " + reason, async t => {
    const calls = await submitCertificateWithConflict(t, "가입", fields, changedCertificate, 503);
    assert.equal(calls.length, 3);
    assert.doesNotMatch(document.body.textContent, /042-111-2222|소속 신청하기/);
    await click("파일 다시 선택");
    await confirmLatestCertificate(t, calls);
  });
}

for (const [reason, context, message] of [
  ["번호가 달라짐", { ...available, company: { ...existingCompany, businessNumber: "1234567891" } }, /회사 찾기/],
  ["이미 신청함", { ...available, availability: "PENDING_REQUEST_EXISTS" }, /이미 승인 대기 중/],
]) {
  test("서류 판독 후 신청할 수 없는 경우 신청서를 열지 않는다 · " + reason, async (t) => {
    const { calls } = await renderVerifiedCertificate(t, "가입", verifiedCertificate, { content: [existingCompany] }, context);
    assert.match(document.body.textContent, message);
    assert.doesNotMatch(document.body.textContent, /김용찬|소속 신청하기/);
    await click("파일 다시 선택");
    assert.ok(document.querySelector('input[type="file"]'));
    assert.ok(calls.every(call => call.method === "GET"));
  });
}

test("서류 판독 후 신청 정보 조회에 실패하면 파일을 다시 올리지 않고 재시도한다", async (t) => {
  const { calls } = await renderVerifiedCertificate(t, "가입", { ...verifiedCertificate, proposedTelephoneNumber: null },
    { content: [existingCompany] }, 503, { content: [existingCompany] },
    { ...available, company: { ...existingCompany, maskedRepresentativeName: null } });
  assert.match(document.body.textContent, /회사 정보를 확인하지 못했어요/);
  await click("다시 시도");
  assert.match(document.body.textContent, /김\*찬/);
  assert.doesNotMatch(document.body.textContent, /김용찬/);
  assert.match(document.body.textContent, /전화번호-개업일2009\.02/);
  assert.equal(calls.filter(call => call.path.endsWith("/membership-application-context")).length, 2);
  assert.ok(calls.every(call => call.method === "GET"));
});

test("이전 서류의 늦은 조회 응답은 새 신청 대상을 덮어쓰지 않는다", async (t) => {
  const pending = Promise.withResolvers();
  const { render } = await renderVerifiedCertificate(t, "가입", verifiedCertificate,
    { content: [existingCompany] }, pending.promise,
    verifiedCertificate, "COMPANY_ALREADY_VERIFIED", { content: [existingCompany] }, available);
  assert.match(document.body.textContent, /회사 정보 확인 중/);
  documentSession.saveCompanyDocumentBrowserState(window.sessionStorage, resolved(ACCOUNT_ID));
  await render(undefined, "새 서류");
  assert.match(document.body.textContent, /소속 신청하기/);
  await act(async () => pending.resolve({ ...available, availability: "PENDING_REQUEST_EXISTS" }));
  assert.match(document.body.textContent, /소속 신청하기/);
  assert.doesNotMatch(document.body.textContent, /이미 승인 대기 중/);
});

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
  assert.deepEqual(globalThis.__MATE_TEST_REPLACES__, []);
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

const metal = { industryId: 10, code: "0111", name: "금속창호공사업" };
const interior = { industryId: 11, code: "0123", name: "실내건축공사업" };

test("업종 검색은 이미 추가한 업종을 맨 위에 모으고 가운데점이 다른 업종명도 찾아낸다", async t => {
  const coating = { industryId: 12, code: "0124", name: "도장ㆍ습식공사업" };
  await renderBusiness(t, {
    ...connection, primaryIndustry: metal,
    companyProfile: { ...connection.companyProfile, primaryIndustry: metal, registeredIndustries: [metal, interior] },
  }, { items: [coating, metal, interior] });
  await click("다음");
  await click("다음");
  await click("업종 직접 추가");
  const rows = document.querySelectorAll('[role="dialog"] button[aria-label$="추가됨"], [role="dialog"] button[aria-label$="추가"]');
  assert.deepEqual(Array.from(rows, row => [row.textContent, row.disabled]), [
    [metal.name, true], [interior.name, true], [coating.name, false],
  ]);
  await enterNumber("도장·습식");
  assert.equal(businessButton("도장ㆍ습식공사업 추가").disabled, false);
  assert.doesNotMatch(document.querySelector('[role="dialog"]').textContent, /실내건축/);
});

test("신규 등록은 빈 목록에서 다음을 막고 검색 취소·중복 방지·주력 변경·삭제 취소를 거쳐 한 번만 전송한다", async t => {
  const { calls } = await renderBusiness(t, {
    ...connection, primaryIndustry: null,
    companyProfile: { ...connection.companyProfile, primaryIndustry: null, registeredIndustries: [] },
  }, 503, { items: [metal, interior, { ...interior, code: "   ", name: "코드 없음" }] }, "COMPANY_REGISTRATION_BUSINESS_CLOSED");
  await click("다음");
  await click("다음");
  assert.equal(businessButton("다음").disabled, true);
  await click("업종을 직접 추가해 주세요.");
  await click("업종을 불러오지 못했어요. 다시 시도하기");
  assert.equal(businessButton("코드 없음 추가").disabled, true);
  await click("닫기");
  assert.equal(businessButton("다음").disabled, true);
  await click("업종을 직접 추가해 주세요.");
  await enterNumber("없는 업종");
  const dialog = document.querySelector('[role="dialog"]');
  assert.match(dialog.textContent, /찾는 업종이 없나요[?]/);
  assert.match(dialog.textContent, /다른 이름으로 찾아 보세요[.]계속 없다면 고객센터가 도와 드릴게요!/);
  const help = dialog.querySelector('a[href="/qna"]');
  assert.equal(help.textContent, "문의하기");
  assert.equal(help.target, "_blank");
  assert.equal(help.rel, "noopener noreferrer");
  await enterNumber("금속 창호");
  assert.equal(dialog.querySelector("a"), null);
  assert.doesNotMatch(dialog.textContent, /실내건축/);
  await click("금속창호공사업 추가");
  await click("되돌리기");
  assert.equal(businessButton("다음").disabled, true);
  await click("업종을 직접 추가해 주세요.");
  await click("금속창호공사업 추가");
  await click("업종 직접 추가");
  assert.equal(businessButton("금속창호공사업 추가됨").disabled, true);
  await click("실내건축공사업 추가");
  await click("실내건축공사업 주력 업종으로 지정");
  await click("되돌리기");
  assert.equal(businessButton("금속창호공사업 주력 업종으로 지정").getAttribute("aria-pressed"), "true");
  await click("실내건축공사업 주력 업종으로 지정");
  await click("실내건축공사업 삭제");
  assert.equal(businessButton("금속창호공사업 주력 업종으로 지정").getAttribute("aria-pressed"), "true");
  await click("되돌리기");
  await click("뒤로가기");
  await click("다음");
  assert.equal(businessButton("실내건축공사업 주력 업종으로 지정").getAttribute("aria-pressed"), "true");
  await click("다음");
  await click("다음");
  await finishRegistration();
  const posts = calls.filter(call => call.method === "POST");
  assert.equal(posts.length, 1);
  assert.equal(posts[0].path, "/api/v1/unverified-company-registrations");
  assert.deepEqual(JSON.parse(posts[0].body), {
    connectionId: connection.connectionId, primaryIndustryCode: "0123", industryCodes: ["0111", "0123"],
    representative: true, preferredBidNoticeAmountRange: "ANY",
  });
});

test("나라장터와 기존 주력에 같은 코드가 있어도 한 번만 표시하고 전부 삭제할 수 있다", async t => {
  await renderBusiness(t, {
    ...connection, primaryIndustry: interior,
    companyProfile: { ...connection.companyProfile, primaryIndustry: interior, registeredIndustries: [metal, interior] },
  });
  await click("다음");
  await click("다음");
  assert.equal(document.querySelectorAll('ul[aria-label="보유 업종"] li').length, 2);
  assert.equal(businessButton("실내건축공사업 주력 업종으로 지정").getAttribute("aria-pressed"), "true");
  await click("실내건축공사업 삭제");
  await click("금속창호공사업 삭제");
  assert.equal(document.querySelector('[role="status"]').textContent, "삭제했어요!되돌리기");
  assert.equal(businessButton("다음").disabled, true);
  await click("되돌리기");
  assert.equal(businessButton("다음").disabled, false);
});

for (const keep of [true, false]) {
  test(keep ? "주력 교체 후에도 수기 시평액은 입력한 업종에 남는다" : "수기 시평액을 입력한 업종을 제거하면 금액도 지운다", async t => {
    const companyProfile = {
      ...connection.companyProfile, primaryIndustry: metal, registeredIndustries: [metal, interior],
      capability: { ...connection.companyProfile.capability, amountKrw: null },
    };
    const { calls } = await renderBusiness(t, { ...connection, primaryIndustry: metal, companyProfile }, 503);
    await click("다음");
    await click("다음");
    await click("다음");
    await click("직접 입력하기");
    await enterNumber("150000000");
    await finishManualPerformance();
    await click("뒤로가기");
    await click("뒤로가기");
    await click(keep ? "실내건축공사업 주력 업종으로 지정" : "금속창호공사업 삭제");
    await click("다음");
    await click("다음");
    await finishRegistration();
    const registration = JSON.parse(calls.at(-1).body);
    assert.equal(registration.primaryIndustryCode, interior.code);
    assert.deepEqual(registration.industryCodes, keep ? [metal.code, interior.code] : [interior.code]);
    const assessment = registration.manualProfile?.constructionCapability;
    assert.equal(assessment?.industryId, keep ? metal.industryId : undefined);
    assert.equal(assessment?.amountKrw, keep ? "150000000" : undefined);
  });
}

test("인증만 편집한 후 주력을 바꾸면 처음 입력한 시평액을 새 주력에 저장한다", async t => {
  const companyProfile = {
    ...connection.companyProfile, primaryIndustry: metal, registeredIndustries: [metal, interior],
    capability: { ...connection.companyProfile.capability, amountKrw: null },
    certifications: { ...connection.companyProfile.certifications, WOMEN_OWNED: { status: "NO" } },
  };
  const { calls } = await renderBusiness(t, { ...connection, primaryIndustry: metal, companyProfile }, 503);
  await click("다음");
  await click("다음");
  await click("다음");
  await click("직접 입력하기");
  await click("잘 모르겠어요!");
  await finishManualPerformance({ women: true });
  await click("뒤로가기");
  await click("뒤로가기");
  await click("실내건축공사업 주력 업종으로 지정");
  await click("다음");
  await click("직접 입력하기");
  await enterNumber("170000000");
  await finishManualPerformance({ women: true });
  await finishRegistration();
  const posted = JSON.parse(calls.at(-1).body);
  assert.deepEqual(posted.industryCodes, [metal.code, interior.code]);
  assert.equal(posted.primaryIndustryCode, interior.code);
  assert.equal(posted.manualProfile.publicCertifications.WOMEN_OWNED, true);
  assert.equal(posted.manualProfile.constructionCapability.industryId, interior.industryId);
  assert.equal(posted.manualProfile.constructionCapability.amountKrw, "170000000");
});

for (const clearAmount of [false, true]) {
  test(clearAmount ? "조회한 금액을 지우고 업종을 제외한 뒤 입력한 새 금액에 이전 연도와 대표면허를 저장하지 않는다" : "조회된 시평액의 업종을 제외하면 편집과 등록 뒤 저장은 남은 주력 업종을 사용한다", async t => {
    const companyProfile = {
      ...connection.companyProfile, primaryIndustry: metal, registeredIndustries: [metal, interior],
      capability: { ...connection.companyProfile.capability, amountKrw: "340000000", assessmentYear: 2025, representativeLicenseStatus: "YES" },
    };
    const registration = Promise.withResolvers();
    const { calls } = await renderBusiness(t, { ...connection, primaryIndustry: metal, companyProfile },
      registration.promise, { industries: [{ industryCode: metal.code, assessments: [{ assessmentId: 1 }] }] }, {}, { items: [] });
    await click("다음");
    await click("다음");
    if (clearAmount) {
      await click("다음");
      await click("직접 입력하기");
      await enterNumber("");
      assert.equal(document.querySelector("input").value, "");
      await click("잘 모르겠어요!");
      await finishManualPerformance();
      await click("뒤로가기");
      await click("뒤로가기");
    }
    await click("금속창호공사업 삭제");
    await click("다음");
    await click("직접 입력하기");
    assert.equal(document.querySelector("input").value, "");
    await enterNumber("170000000");
    await finishManualPerformance();
    await finishRegistration();
    globalThis.__MATE_TEST_AUTH__.authentication.companyContext = { companyId: 77 };
    await act(async () => registration.resolve({ companyId: 77 }));
    await flushEffects();
    const write = calls.find(call => call.path.endsWith("/construction-capability-assessments") && call.method === "POST");
    assert.ok(write, JSON.stringify(calls.map(c => [c.method, c.path])));
    assert.deepEqual(JSON.parse(write.body), {
      industryId: interior.industryId, assessmentSubjectName: interior.name, amountKrw: "170000000",
      assessmentYear: null, representativeLicense: false,
    });
    assert.equal(calls.some(call => call.method === "PUT"), false);
  });
}

test("서류에 주력 코드만 있으면 일치하는 식별자를 찾은 뒤에만 다음 단계와 시평액 전송을 허용한다", async t => {
  const { CompanyDocumentRegistrationAccess } = await vite.ssrLoadModule("/src/features/company-onboarding/company-document-registration-client.tsx");
  const { documentId, versionId } = resolved(ACCOUNT_ID);
  const primaryIndustry = { code: metal.code, name: metal.name };
  const proposal = {
    ...connection.companyProfile, proposalId: "proposal", revision: 1, documentId, versionId,
    primaryIndustry, primaryIndustrySelectionRequired: false, conflict: null, businessNumberCorrection: null,
    companyProfile: { ...connection.companyProfile, primaryIndustry, registeredIndustries: undefined,
      capability: { ...connection.companyProfile.capability, amountKrw: null } },
  };
  const processing = { documentId, versionId, status: "COMPANY_CONFIRMATION_REQUIRED", proposalId: proposal.proposalId };
  const { calls, render } = await renderBusiness(t, 404, processing, proposal,
    { items: [interior] }, 503, { items: [interior, metal] }, 503);
  window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(resolved(ACCOUNT_ID)));
  await render(CompanyDocumentRegistrationAccess);
  await click("다음");
  await click("다음");
  assert.match(document.body.textContent, /주력 업종의 식별정보를 확인하지 못했어요/);
  await click("다음");
  assert.match(document.body.textContent, /업종을 확인하지 못했어요/);
  assert.equal(calls.some(call => call.method === "POST"), false);
  await click("다음");
  assert.deepEqual(calls.filter(call => call.path === "/api/v1/industries").map(call => call.query.get("keyword")), ["", "", ""]);
  await click("직접 입력하기");
  await enterNumber("185000000");
  await finishManualPerformance();
  await finishRegistration();
  assert.equal(calls.at(-1).path, "/api/v1/company-registrations");
  const posted = JSON.parse(calls.at(-1).body);
  assert.equal(posted.primaryIndustryCode, metal.code);
  assert.equal(posted.manualProfile.constructionCapability.industryId, metal.industryId);
  assert.equal(posted.manualProfile.constructionCapability.amountKrw, "185000000");
});

for (const [scenario, { profile, required = false, reuseMode = "VERIFY_CURRENT_COMPANY", confirmed, amountKrw = null }] of [
  ["주력 일치", { confirmed: true }],
  ["조회된 금액과 주력 일치", { confirmed: true, amountKrw: "3470000000" }],
  ["보유 업종 누락", { profile: { registeredIndustries: undefined } }],
  ["주력 불일치", { profile: { primaryIndustry: interior } }],
  ["코드 중복", { profile: { registeredIndustries: [metal, metal] } }],
  ["잘못된 식별자", { profile: { registeredIndustries: [{ ...metal, industryId: 0 }] } }],
  ["선택 필수", { required: true }],
  ["일반 회사 충돌", { reuseMode: null }],
]) {
  test("서류 인증 시 수기 평가액은 확정된 주력 업종에만 연결한다 " + scenario, async t => {
    const { CompanyDocumentRegistrationAccess } = await vite.ssrLoadModule("/src/features/company-onboarding/company-document-registration-client.tsx");
    const { documentId, versionId } = resolved(ACCOUNT_ID);
    const primaryIndustry = { code: metal.code, name: metal.name };
    const proposal = {
      ...connection.companyProfile, proposalId: "proposal", revision: 1, documentId, versionId,
      primaryIndustry, primaryIndustrySelectionRequired: required, businessNumberCorrection: null,
      conflict: { decisionRequired: true, reuseMode, existingCompanyId: 77, existingCompanyName: "기존 회사", allowedChoices: ["REUSE_EXISTING"] },
      companyProfile: { ...connection.companyProfile, primaryIndustry, registeredIndustries: [interior, metal],
        capability: { ...connection.companyProfile.capability, amountKrw, representativeLicenseStatus: "NO" }, ...profile },
    };
    const processing = { documentId, versionId, status: "COMPANY_CONFIRMATION_REQUIRED", proposalId: proposal.proposalId };
    const registration = Promise.withResolvers();
    const { calls, render } = await renderBusiness(t, 404, processing, proposal,
      registration.promise, { industries: [] }, {}, { items: [] });
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(resolved(ACCOUNT_ID)));
    await render(CompanyDocumentRegistrationAccess);
    await click("다음");
    await click("직접 입력하기");
    if (!amountKrw) await enterNumber("185000000");
    await finishManualPerformance({ license: true });
    assert.match(document.body.textContent, confirmed ? /현재 회사 인증/ : /회사의 주력 업종을 선택해 주세요/);
    assert.equal(calls.some(call => call.method === "POST" || call.path === "/api/v1/industries"), false);
    if (!confirmed) return;
    await act(async () => document.querySelector('button[aria-pressed="false"]').click());
    await click("다음");
    await finishCurrentCompanyVerification();
    const request = JSON.parse(calls.at(-1).body);
    assert.equal(request.verifyCurrentCompanyId, 77);
    assert.equal(request.conflictChoice, "REUSE_EXISTING");
    assert.equal(request.primaryIndustryCode, metal.code);
    assert.equal(request.industryCodes, undefined);
    globalThis.__MATE_TEST_AUTH__.authentication.companyContext = { companyId: 77 };
    await act(async () => registration.resolve({ companyId: 77, registrationMode: "CONVERTED" }));
    await flushEffects();
    const writes = calls.filter(call => call.path.endsWith("/construction-capability-assessments") && call.method === "POST");
    assert.equal(writes.length, 1);
    const assessment = JSON.parse(writes[0].body);
    assert.equal(assessment.industryId, metal.industryId);
    assert.equal(assessment.amountKrw, amountKrw ?? "185000000");
    assert.equal(assessment.representativeLicense, true);
  });
}

for (const mode of ["NEW", "VERIFY_CURRENT_COMPANY", "PROPOSE_MERGE", "CORRECT"]) {
  test("서류 등록은 신규 회사만 보유 업종을 전송한다 " + mode, async t => {
    const { CompanyDocumentRegistrationAccess } = await vite.ssrLoadModule("/src/features/company-onboarding/company-document-registration-client.tsx");
    const { documentId, versionId } = resolved(ACCOUNT_ID);
    const proposal = {
      ...connection.companyProfile, proposalId: "proposal", revision: 1, documentId, versionId,
      primaryIndustry: { code: metal.code, name: metal.name }, primaryIndustrySelectionRequired: false,
      companyProfile: { ...connection.companyProfile, primaryIndustry: metal, registeredIndustries: [metal, interior] },
      conflict: ["NEW", "CORRECT"].includes(mode) ? null : {
        decisionRequired: true, reuseMode: mode, existingCompanyId: 77, existingCompanyName: "기존 회사",
        allowedChoices: mode === "PROPOSE_MERGE" ? ["REUSE_EXISTING", "CREATE_NEW_VERIFIED"] : ["REUSE_EXISTING"],
      },
      businessNumberCorrection: mode === "CORRECT" ? {
        decisionRequired: true, currentCompanyName: "현재 회사", currentBusinessNumber: "1111111111",
        certificateBusinessNumber: connection.businessNumber, allowedChoices: ["CORRECT_CURRENT_UNVERIFIED"],
      } : null,
    };
    const processing = { documentId, versionId, status: "COMPANY_CONFIRMATION_REQUIRED", proposalId: proposal.proposalId };
    const { calls, render } = await renderBusiness(t, 404, processing, proposal, 503);
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(resolved(ACCOUNT_ID)));
    await render(CompanyDocumentRegistrationAccess);
    const select = async () => {
      await act(async () => document.querySelector('button[aria-pressed="false"]').click());
      await click("다음");
    };
    if (mode === "CORRECT") await select();
    await click("다음");
    const create = mode === "NEW" || mode === "PROPOSE_MERGE";
    if (create) {
      await click("실내건축공사업 주력 업종으로 지정");
      await click("다음");
    } else assert.equal(document.querySelector("[data-registration-industries]"), null);
    await click("다음");
    if (proposal.conflict) await select();
    if (mode === "VERIFY_CURRENT_COMPANY") await finishCurrentCompanyVerification();
    else await finishRegistration();
    assert.equal(calls.at(-1).path, "/api/v1/company-registrations");
    const posted = JSON.parse(calls.at(-1).body);
    assert.equal(posted.primaryIndustryCode, create ? interior.code : metal.code);
    assert.deepEqual(posted.industryCodes, create ? [metal.code, interior.code] : undefined);
  });
}

async function openRegistrationOptions() {
  await click("다음");
  await click("다음");
  await click("다음");
  await click("다음");
}

async function submitRegistration() {
  await openRegistrationOptions();
  await finishRegistration();
}

async function submitConfirmedRegistration() {
  await click("다음");
  await click("다음");
  await click("다음");
  await finishRegistration();
}

async function finishRegistration() {
  await click("대표자예요");
  await click("다음", "상관없어요");
  const submit = [...document.querySelectorAll("button")].find(button => button.textContent.includes("회사 등록하기"));
  await act(async () => submit.click());
}

test("팀원은 추천 직급과 직접 입력을 전환하고 금액까지 선택해야 한 번 등록한다", async t => {
  const { calls } = await renderBusiness(t, connection, 503);
  await openRegistrationOptions();
  assert.ok(businessButton("다음").disabled);
  await click("팀원이에요");
  assert.ok(businessButton("다음").disabled);
  for (const name of ["사원", "대리", "과장", "차장", "부장", "이사", "실장"]) {
    await click(name);
    assert.equal(businessButton(name).getAttribute("aria-pressed"), "true");
    assert.equal(businessButton("다음").disabled, false);
  }
  await click("직접 입력");
  assert.ok(businessButton("다음").disabled);
  for (const invalid of ["  ", "대표자", "가".repeat(31)]) {
    await enterNumber(invalid);
    assert.ok(businessButton("다음").disabled);
  }
  await enterNumber(" 매니저 ");
  await click("대리");
  assert.equal(document.querySelector("input"), null);
  await click("직접 입력");
  assert.equal(document.querySelector("input").value, " 매니저 ");
  await click("다음");
  const submit = businessButton("회사 등록하기");
  assert.ok(submit.disabled);
  await click("1억 원 ~ 5억 원");
  await click("뒤로가기");
  assert.equal(document.querySelector("input").value, " 매니저 ");
  await click("다음");
  assert.equal(businessButton("1억 원 ~ 5억 원").getAttribute("aria-pressed"), "true");
  assert.equal(calls.length, 1);
  const save = businessButton("회사 등록하기");
  await act(async () => { save.click(); save.click(); });
  assert.equal(calls.length, 2);
  assert.deepEqual(JSON.parse(calls[1].body), {
    connectionId: connection.connectionId, representative: false, positionName: "매니저", preferredBidNoticeAmountRange: "FROM_100_MILLION_TO_500_MILLION",
    primaryIndustryCode: "4991", industryCodes: ["4991", "TEST-IND-02", "TEST-IND-03"],
  });
  assert.ok(document.querySelector('[role="alert"]'));
});

test("등록에서 이전 단계에 다녀와도 추천 직급과 같은 직접 입력값과 빈 입력칸을 보존한다", async t => {
  const { calls } = await renderBusiness(t, connection);
  await openRegistrationOptions();
  await click("팀원이에요");
  await click("직접 입력");
  for (const name of ["사원", ""]) {
    await enterNumber(name);
    await click("뒤로가기");
    await click("다음");
    assert.equal(businessButton("직접 입력").getAttribute("aria-pressed"), "true");
    assert.equal(businessButton("사원").getAttribute("aria-pressed"), "false");
    assert.equal(document.querySelector('input[aria-label="직급"]').value, name);
    assert.equal(businessButton("다음").disabled, !name);
  }
  assert.equal(calls.length, 1);
});

test("번호 가입에서 실적을 직접 수정한 대표자는 회사 등록하기로 제출한다", async t => {
  const { calls } = await renderBusiness(t, connection, 503);
  await click("다음");
  await click("다음");
  await click("다음", "직접 입력하기");
  await enterNumber("120000000");
  await finishManualPerformance();
  await click("대표자예요");
  await click("다음");
  await click("상관없어요");
  await click("회사 등록하기");
  assert.equal(calls.length, 2);
  assert.equal(JSON.parse(calls[1].body).representative, true);
});

test("번호 가입에서 실적 수정 없이 대표로 바꾸면 메이트 시작하기로 직급 없이 제출한다", async t => {
  const { calls } = await renderBusiness(t, connection, 503);
  await openRegistrationOptions();
  await click("팀원이에요");
  await click("대리");
  await click("뒤로가기");
  await click("다음");
  assert.equal(businessButton("대리").getAttribute("aria-pressed"), "true");
  await click("다음");
  await click("상관없어요");
  await click("뒤로가기");
  await click("대표자예요");
  await click("다음");
  assert.equal(businessButton("상관없어요").getAttribute("aria-pressed"), "true");
  assert.equal(calls.length, 1);
  const submit = [...document.querySelectorAll("button")].find(button => button.textContent.includes("메이트 시작하기"));
  await act(async () => submit.click());
  assert.deepEqual(JSON.parse(calls[1].body), {
    connectionId: connection.connectionId, representative: true, preferredBidNoticeAmountRange: "ANY",
    primaryIndustryCode: "4991", industryCodes: ["4991", "TEST-IND-02", "TEST-IND-03"],
  });
});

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

async function finishCurrentCompanyVerification() {
  assert.doesNotMatch(document.body.textContent, /대표자|직급/);
  await click("1억 원 ~ 5억 원");
  await click("회사 등록하기");
}

async function openDocumentPosition(t, { reuseMode, correction }, ...responses) {
  const { CompanyDocumentRegistrationAccess } = await vite.ssrLoadModule("/src/features/company-onboarding/company-document-registration-client.tsx");
  const { documentId, versionId } = resolved(ACCOUNT_ID);
  const proposal = {
    ...connection.companyProfile, proposalId: "proposal", revision: 1, documentId, versionId,
    primaryIndustry: { code: "4991", name: "금속창호ㆍ지붕건축물조립공사업" },
    primaryIndustrySelectionRequired: false, companyProfile: connection.companyProfile,
    conflict: reuseMode ? {
      existingCompanyId: 77, existingCompanyName: "기존 회사", decisionRequired: true, reuseMode,
      allowedChoices: reuseMode === "PROPOSE_MERGE" ? ["REUSE_EXISTING", "CREATE_NEW_VERIFIED"] : ["REUSE_EXISTING"],
    } : null,
    businessNumberCorrection: correction ? {
      decisionRequired: true, currentCompanyId: 77, currentCompanyName: "현재 회사",
      currentBusinessNumber: "1111111111", certificateBusinessNumber: connection.businessNumber,
      allowedChoices: ["CORRECT_CURRENT_UNVERIFIED"],
    } : null,
  };
  const processing = { documentId, versionId, status: "COMPANY_CONFIRMATION_REQUIRED", proposalId: proposal.proposalId };
  const { calls, render } = await renderBusiness(t, 404, processing, proposal, ...responses);
  window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(resolved(ACCOUNT_ID)));
  await render(CompanyDocumentRegistrationAccess);
  if (correction) await selectCompanyRegistrationChoice("현재 회사 번호를 증명서 번호로 바로잡기");
  await click("다음");
  if (!correction && reuseMode !== "VERIFY_CURRENT_COMPANY") {
    assert.ok(document.querySelector("[data-registration-industries]"));
    await click("다음");
  }
  await click("다음");
  return calls;
}

async function selectCompanyRegistrationChoice(label) {
  const choice = [...document.querySelectorAll("button")].find(button => button.textContent.startsWith(label));
  assert.ok(choice, label);
  await act(async () => choice.click());
  await click("다음");
}

test("현재 회사 인증은 직급 없이 희망 금액만 묻고 뒤로가기와 재시도에도 인증 대상을 유지한다", async t => {
  const calls = await openDocumentPosition(t, { reuseMode: "VERIFY_CURRENT_COMPANY" }, 503, 409);
  await selectCompanyRegistrationChoice("현재 회사 인증");
  assert.doesNotMatch(document.body.textContent, /대표자|직급/);
  assert.match(document.body.textContent, /희망하시는 입찰공고 금액대가 있나요/);
  assert.ok(businessButton("회사 등록하기").disabled);
  await click("1억 원 ~ 5억 원");
  await click("뒤로가기");
  assert.match(document.body.textContent, /현재 회사 인증/);
  assert.equal(calls.filter(call => call.method === "POST").length, 0);
  await selectCompanyRegistrationChoice("현재 회사 인증");
  assert.equal(businessButton("1억 원 ~ 5억 원").getAttribute("aria-pressed"), "true");
  await click("회사 등록하기");
  assert.match(document.body.textContent, /다시 시도/);
  const request = calls.at(-1);
  assert.equal(request.path, "/api/v1/company-registrations");
  const body = JSON.parse(request.body);
  assert.equal(body.conflictChoice, "REUSE_EXISTING");
  assert.equal(body.verifyCurrentCompanyId, 77);
  assert.equal(body.preferredBidNoticeAmountRange, "FROM_100_MILLION_TO_500_MILLION");
  assert.ok(!("representative" in body) && !("positionName" in body));
  await click("회사 등록하기");
  assert.equal(calls.filter(call => call.method === "POST").length, 2);
  assert.equal(calls.at(-1).body, request.body);
  assert.ok(request.headers.get("Idempotency-Key"));
  assert.equal(calls.at(-1).headers.get("Idempotency-Key"), request.headers.get("Idempotency-Key"));
  assert.match(document.body.textContent, /최신 상태를 다시 확인/);
});

for (const [scenario, options, choice, conflictChoice] of [
  ["외부인의 합치기 제안", { reuseMode: "PROPOSE_MERGE" }, "기존 회사에 합치기 제안", "REUSE_EXISTING"],
  ["외부인의 새 인증 회사 등록", { reuseMode: "PROPOSE_MERGE" }, "새 인증 회사로 등록", "CREATE_NEW_VERIFIED"],
  ["첫 서류 등록", {}, null, undefined],
  ["사업자번호 정정", { correction: true }, null, undefined],
]) {
  test(scenario + "은 현재 회사 인증으로 간주하지 않고 직급을 받아 전송한다", async t => {
    const calls = await openDocumentPosition(t, options, 503);
    if (choice) await selectCompanyRegistrationChoice(choice);
    await click("팀원이에요", "직접 입력");
    await enterNumber("매니저");
    await click("다음", "상관없어요");
    const submit = [...document.querySelectorAll("button")].find(button => button.textContent.includes("회사 등록하기"));
    await act(async () => submit.click());
    const body = JSON.parse(calls.at(-1).body);
    assert.equal(body.conflictChoice, conflictChoice);
    assert.equal(body.businessNumberCorrectionChoice, options.correction ? "CORRECT_CURRENT_UNVERIFIED" : undefined);
    assert.equal(body.representative, false);
    assert.equal(body.positionName, "매니저");
    assert.ok(!("verifyCurrentCompanyId" in body));
  });
}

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

test("현재 회사 인증을 다시 열어 편집 권한이 없어지면 이전 주력 선택을 전송하지 않는다", async t => {
  const { calls, reopen } = await renderCurrentVerification(t, { allowed: true, reopenReadOnly: true }, 503);
  await click("실내건축공사업 주력 업종으로 지정");
  await reopen();
  await click("다음");
  assert.equal(document.querySelector("[data-registration-industries]"), null);
  await click("다음");
  await confirmCurrentChoice();
  await finishCurrentCompanyVerification();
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
  await finishCurrentCompanyVerification();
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
  await finishCurrentCompanyVerification();
  assert.match(document.body.textContent, /보유한 업종 중에서 주력 업종을 선택/);
  await click("뒤로가기");
  await click("이전");
  await selectPrimary(roofTrade);
  assert.doesNotMatch(document.body.textContent, /100개까지/);
  await finishCurrentCompanyVerification();
  const writes = calls.filter(call => call.method === "POST").map(call => JSON.parse(call.body));
  assert.deepEqual(writes.map(r => [r.primaryIndustryCode, r.industryCodes]), [["4992", undefined], ["4991", undefined]]);
});

test("현재 회사 인증에서 주력을 자동으로 불러온 경우 수정할 수 없는 업종 선택으로 유도하지 않는다", async t => {
  const rejected = Response.json({ isSuccess: false, code: "COMPANY_REGISTRATION_INDUSTRY_LIMIT_EXCEEDED" }, { status: 400 });
  await renderCurrentVerification(t, { allowed: false }, rejected);
  await click("다음");
  await confirmCurrentChoice();
  await finishCurrentCompanyVerification();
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
  await finishCurrentCompanyVerification();
  assert.match(document.body.textContent, /기존 업종을 포함해 100개까지/);
  await click("뒤로가기");
  await click("이전");
  await click("뒤로가기");
  await click("도장공사업 이번 인증에서 제외");
  await click("다음");
  await click("다음");
  await confirmCurrentChoice();
  assert.doesNotMatch(document.body.textContent, /기존 업종을 포함해 100개까지/);
  await finishCurrentCompanyVerification();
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
  await finishCurrentCompanyVerification();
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
    const create = options.newCompany || options.mode === "PROPOSE_MERGE";
    assert.equal(Boolean(document.querySelector("[data-registration-industries]")), Boolean(create));
    if (create) {
      assert.ok(document.querySelector('button[aria-label$=" 삭제"]'));
      assert.equal(document.querySelector('button[aria-label$=" 이번 인증에서 제외"]'), null);
      await click("다음");
    }
    await click("다음");
    if (!options.newCompany && !options.correction) await confirmCurrentChoice();
    if (create || options.correction) await finishRegistration();
    else await finishCurrentCompanyVerification();
    assert.equal(calls.at(-1).path, "/api/v1/company-registrations");
    const posted = JSON.parse(calls.at(-1).body);
    assert.equal(posted.primaryIndustryCode, "4991");
    assert.deepEqual(posted.industryCodes, create ? ["4991", "0037", "9011"] : undefined);
    assert.equal(posted.verifyCurrentCompanyId, create || options.correction ? undefined : 77);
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
    await click("직접 입력하기");
    await enterNumber("185000000");
    await finishManualPerformance();
    if (!missingId) {
      await click("이전");
      await click("뒤로가기");
      await click("실내건축공사업 주력 업종으로 지정");
      await click("다음");
      await click("다음");
    }
    await confirmCurrentChoice();
    await finishCurrentCompanyVerification();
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
  await finishCurrentCompanyVerification();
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
  assert.ok(businessButton("직접 입력하기"));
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
    assert.ok(businessButton("직접 입력하기"));
    assert.equal(calls.some(call => call.path === "/api/v1/industries"), false);
  });
}

async function saveCurrentPerformance(registration) {
  await confirmCurrentChoice();
  await finishCurrentCompanyVerification();
  globalThis.__MATE_TEST_AUTH__.authentication.companyContext = { companyId: 77 };
  await act(async () => registration.resolve({ companyId: 77, registrationMode: "CONVERTED" }));
  await flushEffects();
}

async function confirmPerformanceSummary() {
  assert.ok(document.querySelector('[data-registration-performance="certifications"]'));
  await act(async () => document.querySelector('button[type="submit"]').click());
  assert.ok(document.querySelector('[data-registration-performance="summary"]'));
  await click("다음");
}

async function finishManualPerformance({ license = false, women = false } = {}) {
  await click("다음", license ? "네, 있어요" : "아니요, 없어요", "다음");
  const choice = women ? "여성기업" : "해당 없어요";
  if (businessButton(choice).getAttribute("aria-pressed") !== "true") await click(choice);
  await confirmPerformanceSummary();
}

test("현재 회사 인증에서 금액 없는 조회 업종의 연도와 대표면허는 새 주력의 첫 실적으로 옮기지 않는다", async t => {
  const registration = Promise.withResolvers();
  const { calls } = await renderCurrentVerification(t, {
    allowed: true, capability: { assessmentYear: 2025, representativeLicenseStatus: "NO" },
  }, registration.promise, { industries: [] }, {}, { items: [] });
  await click("실내건축공사업 주력 업종으로 지정");
  await click("다음");
  await click("직접 입력하기");
  await enterNumber("185000000");
  await finishManualPerformance();
  await saveCurrentPerformance(registration);
  const write = calls.find(c => c.method === "POST" && c.path.endsWith("/construction-capability-assessments"));
  assert.deepEqual(JSON.parse(write.body), {
    industryId: 7, assessmentSubjectName: finishTrade.name, amountKrw: "185000000", assessmentYear: null, representativeLicense: false,
  });
});

test("현재 회사 인증에서 수기 실적 업종을 제외하면 회사 인증만 유지하며 실적을 전송하지 않는다", async t => {
  const registration = Promise.withResolvers();
  const { calls } = await renderCurrentVerification(t, { allowed: true }, registration.promise,
    { items: [{ type: "WOMEN_OWNED", status: "NO", version: 2 }] }, {});
  await click("다음");
  await click("직접 입력하기");
  await enterNumber("185000000");
  await finishManualPerformance({ license: true, women: true });
  await click("이전");
  await click("뒤로가기");
  await click(roofTrade.name + " 이번 인증에서 제외");
  await click("다음");
  assert.doesNotMatch(document.body.textContent, /1\.85억 원/);
  await click("직접 입력하기");
  assert.equal(document.querySelector("input").value, "");
  await click("잘 모르겠어요!", "다음");
  assert.equal(businessButton("네, 있어요").getAttribute("aria-pressed"), "false");
  await click("아니요, 없어요", "다음");
  assert.equal(businessButton("여성기업").getAttribute("aria-pressed"), "true");
  await confirmPerformanceSummary();
  await saveCurrentPerformance(registration);
  const writes = calls.filter(c => c.method !== "GET");
  assert.deepEqual(writes.map(c => c.path), ["/api/v1/company-registrations", "/api/v1/companies/77/public-certifications/WOMEN_OWNED"]);
  assert.deepEqual(JSON.parse(writes[1].body), { value: true, expectedVersion: 2 });
});

test("조회 업종을 복원하고 바로 등록하면 다른 업종의 면허 답변은 제외하고 회사 인증만 저장한다", async t => {
  const registration = Promise.withResolvers();
  const { calls } = await renderCurrentVerification(t, {
    allowed: true, amountKrw: "3470000000", capability: { assessmentYear: 2025, representativeLicenseStatus: "YES" },
  }, { items: [roofTrade] }, registration.promise,
    { items: [{ type: "WOMEN_OWNED", status: "NO", version: 2 }] }, {});
  await click("다음", "뒤로가기", roofTrade.name + " 이번 인증에서 제외", "다음");
  await click("직접 입력하기", "잘 모르겠어요!");
  await finishManualPerformance({ license: false, women: true });
  await click("이전", "뒤로가기", "업종 추가하기", roofTrade.name + " 추가", "다음");
  assert.match(document.body.textContent, /25년 시공능력평가액34[.]7억 원/);
  assert.match(document.body.textContent, /대표면허(?: 여부)?보유/);
  await click("다음");
  await saveCurrentPerformance(registration);
  const writes = calls.filter(c => c.method !== "GET");
  assert.equal(JSON.parse(writes[0].body).manualProfile?.representativeLicense, undefined);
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
      await click("직접 입력하기");
      await enterNumber("185000000");
      await finishManualPerformance({ license: true, women: true });
      await click("이전");
    }
    await click("뒤로가기");
    await click(roofTrade.name + " 이번 인증에서 제외");
    await click("다음");
    assert.doesNotMatch(document.body.textContent, /34\.7억 원|1\.85억 원|25년 시공능력평가액/);
    if (editAfterRemoval) {
      await click("직접 입력하기");
      assert.equal(document.querySelector("input").value, "");
      await click("잘 모르겠어요!");
      await finishManualPerformance({ women: true });
      await click("이전");
    }
    await click("뒤로가기");
    await click("업종 추가하기");
    await click(roofTrade.name + " 추가");
    await click("다음");
    assert.match(document.body.textContent, /25년 시공능력평가액34\.7억 원/);
    await click("직접 입력하기");
    assert.equal(document.querySelector("input").value.replaceAll(",", ""), "3470000000");
    await enterNumber("235000000");
    await click("다음");
    assert.equal(businessButton("네, 있어요").getAttribute("aria-pressed"), "true");
    await click("다음");
    assert.equal(businessButton("여성기업").getAttribute("aria-pressed"), "true");
    await confirmPerformanceSummary();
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
  await click("직접 입력하기");
  assert.equal(document.querySelector("input").value, "");
  await enterNumber("185000000");
  await click("다음");
  assert.equal(businessButton("네, 있어요").getAttribute("aria-pressed"), "false");
  await click("아니요, 없어요", "다음");
  if (businessButton("해당 없어요").getAttribute("aria-pressed") !== "true") await click("해당 없어요");
  await confirmPerformanceSummary();
  await click("이전");
  assert.match(document.body.textContent, /1\.85억 원/);
  await click("다음");
  await saveCurrentPerformance(registration);
  const writes = calls.filter(c => c.method !== "GET" && c.path.includes("construction-capability-assessments"));
  assert.deepEqual(writes.map(c => [c.method, c.path]), [["POST", "/api/v1/companies/77/construction-capability-assessments"]]);
  assert.deepEqual(JSON.parse(writes[0].body), {
    industryId: 7, assessmentSubjectName: finishTrade.name, amountKrw: "185000000", assessmentYear: null, representativeLicense: false,
  });
});

test("가입 서류 첨부는 닫기로 등록 방법에 복귀하고 잘못된 파일을 다시 고를 수 있다", async () => {
  resetBrowser();
  const { CompanyDocumentRegistrationClient } = await vite.ssrLoadModule(
    "/src/features/company-onboarding/company-document-registration-client.tsx",
  );
  const root = createRoot(document.getElementById("root"));
  const initialUrl = window.location.href;
  const render = async (search = "") => {
    window.history.replaceState({}, "", DOCUMENT_PATH + search);
    await act(async () => root.render(React.createElement(CompanyDocumentRegistrationClient, {
      accessToken: "test", accountId: ACCOUNT_ID, refreshAuthentication: async () => {},
    })));
    await flushEffects();
  };
  const attach = async (name, type) => {
    const input = document.querySelector('input[type="file"]');
    const file = new window.File(["첨부"], name, { type });
    Object.defineProperty(input, "files", { configurable: true, value: { item: () => file } });
    await act(async () => input.dispatchEvent(new window.Event("change", { bubbles: true })));
  };
  try {
    await render();
    const close = document.querySelector('a[aria-label="서류 첨부 닫기"]');
    assert.equal(close?.getAttribute("href"), "/auth/company/register");
    assert.doesNotMatch(document.body.textContent, /뒤로가기/);
    assert.equal(businessButton("정보 불러오기").disabled, true);
    await attach("문서.txt", "text/plain");
    assert.match(document.querySelector('[role="dialog"]').textContent, /올릴 수 없는 파일 형식/);
    await click("확인");
    await attach("문서.pdf", "application/pdf");
    assert.equal(businessButton("정보 불러오기").disabled, false);
    await act(async () => document.querySelector('[aria-label="첨부 파일 삭제"]').click());
    assert.equal(businessButton("정보 불러오기").disabled, true);
    await render("?entry=my");
    assert.equal(document.querySelector('a[aria-label="서류 첨부 닫기"]'), null);
    assert.equal(document.querySelector("a").textContent, "뒤로가기");
  } finally {
    await act(async () => root.unmount());
    window.history.replaceState({}, "", initialUrl);
  }
});

test("가입 서류 첨부 미리보기는 최초 오류 시안과 사용자가 선택한 파일의 오류를 구분한다", async (t) => {
  resetBrowser();
  const { FigmaOnboarding } = await vite.ssrLoadModule("/src/features/reference-preview/figma-onboarding.tsx");
  const { PreviewProvider } = await vite.ssrLoadModule("/src/features/reference-preview/preview-provider.tsx");
  t.mock.method(window, "scrollTo", () => {});
  const root = createRoot(document.getElementById("root"));
  t.after(async () => act(async () => root.unmount()));
  await act(async () => root.render(React.createElement(PreviewProvider, { initialProfile: {}, initialAlerts: [] },
    React.createElement(FigmaOnboarding, { frameId: "3140:122897" }))));
  const dialog = () => document.querySelector('[role="dialog"]');
  const choose = async (file) => {
    const input = document.querySelector('input[type="file"]');
    Object.defineProperty(input, "files", { configurable: true, value: [file] });
    Object.defineProperty(input, "value", { configurable: true, writable: true, value: file.name });
    await act(async () => input.dispatchEvent(new window.Event("change", { bubbles: true })));
    assert.equal(input.value, "", "같은 파일을 다시 선택할 수 있도록 입력값을 비운다");
  };
  assert.match(dialog().textContent, /회사 정보만 먼저 불러왔어요!/);
  await click("확인");
  await choose(new window.File(["첨부"], "문서.txt", { type: "text/plain" }));
  assert.match(dialog().textContent, /올릴 수 없는 파일 형식이에요!/);
  await click("확인");
  await choose(new window.File([], "빈 문서.pdf", { type: "application/pdf" }));
  assert.match(dialog().textContent, /파일 크기를 확인해주세요!/);
  await click("확인");
  await choose(new window.File(["첨부"], "문서.pdf", { type: "application/pdf" }));
  assert.equal(dialog(), null);
  assert.equal(businessButton("정보 불러오기").disabled, false);
});

async function registrationPreview(t, documents = false) {
  resetBrowser();
  const { PreviewProvider } = await vite.ssrLoadModule("/src/features/reference-preview/preview-provider.tsx");
  const { readReferenceProfile, readReferenceAlerts } = await vite.ssrLoadModule("/src/data/reference-preview/reader.ts");
  const Preview = documents
    ? (await vite.ssrLoadModule("/src/features/reference-preview/figma-documents.tsx")).FigmaDocuments
    : (await vite.ssrLoadModule("/src/features/reference-preview/figma-onboarding.tsx")).FigmaOnboarding;
  const root = createRoot(document.getElementById("root"));
  t.after(async () => { await act(async () => root.unmount()); });
  t.mock.method(window, "scrollTo", () => {});
  window.HTMLElement.prototype.scrollTo = () => {};
  t.after(() => { delete window.HTMLElement.prototype.scrollTo; });
  return (frameId, screen = React.createElement(Preview, { frameId })) => act(async () => root.render(React.createElement(
    PreviewProvider, { key: frameId, initialProfile: readReferenceProfile(), initialAlerts: readReferenceAlerts() }, screen,
  )));
}

for (const manual of [true, false]) {
  test("번호 가입 업종 시안에서 등록한 업종과 실적을 마이페이지에 표시한다. " + (manual ? "직접 입력" : "조회 업종 삭제"), async t => {
    const { PreviewProfile } = await vite.ssrLoadModule("/src/features/reference-preview/preview-profile.tsx");
    const render = await registrationPreview(t);
    await render("3141:52919");
    await click("업종을 직접 추가해 주세요.");
    if (manual) {
      await click("실내건축공사업 추가", "다음", "직접 입력하기");
      await enterNumber("185000000");
      await finishManualPerformance({ license: true, women: true });
    } else {
      await click("지붕판금·건축물조립 추가", "다음");
      assert.match(document.body.textContent, /34\.7억 원/);
      await click("뒤로가기", "업종 추가하기", "실내건축공사업 추가", "지붕판금·건축물조립 삭제", "다음", "다음");
    }
    await finishRegistration();
    assert.ok(document.querySelector('a[href="/preview/my"]'));
    await render("3141:52919", React.createElement(PreviewProfile));
    assert.match(document.body.textContent, /주력업종실내건축공사업/);
    assert.doesNotMatch(document.body.textContent, /지붕판금|34\.7억 원|25년 시공능력평가액/);
    if (manual) {
      assert.match(document.body.textContent, /시공능력평가액1\.85억 원/);
      assert.match(document.body.textContent, /대표면허보유/);
      assert.match(document.body.textContent, /여성기업해당(?! 없음)/);
    } else {
      assert.match(document.body.textContent, /시공능력평가액확인된 정보가 없어요/);
      assert.match(document.body.textContent, /대표면허미확인/);
    }
  });
}

test("등록 미리보기에서 금액 모름으로 답한 면허는 기존 평가와 분리한다", async () => {
  const { applyPreviewPerformance } = await vite.ssrLoadModule("/src/features/reference-preview/figma-performance.tsx");
  const { readReferenceProfile } = await vite.ssrLoadModule("/src/data/reference-preview/reader.ts");
  const industry = { code: "4991", industryId: 8, name: "지붕판금·건축물조립" };
  const profile = applyPreviewPerformance(readReferenceProfile(), {
    primaryIndustryCode: industry.code, amountKrw: "", assessmentYear: null, representativeLicense: true, certifications: {},
  }, { items: [industry], primaryIndustryCode: industry.code });
  const [assessment] = profile.capabilities.industries[0].assessments;
  assert.equal(assessment.amountKrw, 3_470_000_000);
  assert.equal(assessment.representativeLicense, false);
  assert.equal(profile.basic.registrationRepresentativeLicense, true);
});

test("등록 미리보기의 주력을 바꿔도 수기 실적은 입력한 업종에 남는다", async () => {
  const { applyPreviewPerformance } = await vite.ssrLoadModule("/src/features/reference-preview/figma-performance.tsx");
  const { readReferenceProfile } = await vite.ssrLoadModule("/src/data/reference-preview/reader.ts");
  const interior = { code: "TEST-IND-02", industryId: 9, name: "실내건축공사업" };
  const concrete = { code: "TEST-IND-03", industryId: 10, name: "철근콘크리트공사업" };
  const profile = applyPreviewPerformance(readReferenceProfile(), {
    primaryIndustryCode: interior.code, amountKrw: "185000000", assessmentYear: null, representativeLicense: true, certifications: {},
  }, { items: [interior, concrete], primaryIndustryCode: concrete.code });
  assert.equal(profile.basic.primaryIndustry.code, concrete.code);
  assert.deepEqual(profile.presentation.industries, [concrete.name, interior.name]);
  const [group] = profile.capabilities.industries;
  assert.equal(group.industryCode, interior.code);
  assert.equal(group.assessments[0].assessmentSubjectName, interior.name);
  assert.equal(group.assessments[0].amountKrw, "185000000");
});

test("번호 가입에서 실적을 수정한 대표자의 직급과 금액 시안은 실적 화면에서 이어온 경우와 같은 문구를 쓴다", async t => {
  const render = await registrationPreview(t);
  await render("4051:75412");
  await click("다음", "대표자예요", "다음");
  assert.ok(businessButton("회사 등록하기"));
  await render("4051:75493");
  await click("다음");
  assert.ok(businessButton("회사 등록하기"));
  await render("4051:75582");
  assert.ok(businessButton("회사 등록하기"));
  await render("3988:77128");
  assert.ok([...document.querySelectorAll("button")].some(button => button.textContent.includes("메이트 시작하기")));
});

test("번호 가입 실적 시안에서 바로 시작해도 대표자가 수정 없이 넘어가면 메이트 시작하기를 표시한다", async t => {
  const render = await registrationPreview(t);
  await render("3988:75756");
  await click("다음", "대표자예요", "다음");
  assert.ok([...document.querySelectorAll("button")].some(button => button.textContent.includes("메이트 시작하기")));
});

test("번호 가입 미리보기는 실적 직접 수정 여부에 따라 대표자의 마지막 문구를 구분한다", async t => {
  const render = await registrationPreview(t);
  await render("3141:52692");
  await enterNumber("3058178663");
  await click("다음", "다음");
  await click("직접 입력하기");
  await enterNumber("120000000");
  await finishManualPerformance();
  await click("대표자예요");
  await click("다음");
  assert.ok(businessButton("회사 등록하기").disabled);

  // 등록 경로를 처음부터 다시 진행하고 직접 수정을 취소한다.
  await click("뒤로가기");
  await click("뒤로가기");
  await click("뒤로가기");
  await click("뒤로가기");
  await click("다음", "다음");
  await click("직접 입력하기");
  await click("뒤로가기");
  await click("다음");
  await click("대표자예요");
  await click("다음");
  assert.ok([...document.querySelectorAll("button")].some(button => button.textContent.includes("메이트 시작하기")));
});

test("등록 미리보기는 기존 팀원 시안의 초기 직급과 지워진 직급을 구분하고 복귀할 때 현재 입력 방식을 유지한다", async t => {
  const render = await registrationPreview(t);
  const name = () => document.querySelector('input[aria-label="직급"]')?.value;
  for (const [id, step] of [["3140:123469", "license"], ["3140:123674", "certifications"]]) {
    await render(id);
    assert.ok(document.querySelector(`[data-registration-performance="${step}"]`));
    assert.equal(document.querySelector('input[aria-label="직급"]'), null);
  }
  for (const id of ["3162:51950", "3141:55492", "3141:55594"]) {
    const cleared = id === "3141:55594";
    await render(id);
    assert.equal(businessButton("팀원이에요").getAttribute("aria-pressed"), "true");
    assert.equal(name(), cleared ? "" : "사원");
    assert.equal(businessButton("다음").disabled, cleared);
  }
  await render("4051:79096");
  await click("직접 입력");
  for (const title of ["매니저", "사원", ""]) {
    await enterNumber(title);
    await click("뒤로가기");
    await click("다음");
    assert.equal(name(), title);
    assert.equal(businessButton("직접 입력").getAttribute("aria-pressed"), "true");
    assert.equal(businessButton("다음").disabled, !title);
  }
  await click("과장");
  await click("뒤로가기");
  await click("다음");
  assert.equal(name(), undefined);
  assert.equal(businessButton("과장").getAttribute("aria-pressed"), "true");
});

for (const [frameId, reason, message] of [
  ["3135:75671", "파일 형식 오류", /사업자등록증명서 파일을 PDF나 이미지\(JPG, PNG\)로\s*변환해서 다시 올려주세요\./],
  ["3135:79553", "서류 판독 실패", /서류 확인이 어려워 정보를 불러오지 못했어요\.\s*정확한 사업자등록증명서 파일을 다시 첨부해 주세요\./],
]) {
  test(`서류함 미리보기는 ${reason} 안내 후 다시 업로드하면 빈 첨부창을 연다`, async t => {
    const render = await registrationPreview(t, true);
    await render(frameId);
    const dialog = document.querySelector('[role="dialog"]');
    assert.equal(dialog.querySelector("h2").textContent, "올릴 수 없는 파일 형식이에요!");
    assert.match(dialog.textContent, message);
    await click("다시 업로드하기");
    assert.equal(businessButton("업로드하기").disabled, true);
    await click("닫기");
    assert.equal(document.querySelector('[role="dialog"]'), null);
  });
}

test("서류함의 기존 사원 미리보기는 팀원 직급과 희망 금액을 선택한 상태다", async () => {
  const { previewDocumentOptions } = await vite.ssrLoadModule("/src/features/reference-preview/figma-registration-options.ts");
  const { draft, step } = previewDocumentOptions("3135:82035");
  assert.equal(step, "amount");
  assert.deepEqual(draft, { representative: false, positionName: "사원", preferredRange: "FROM_100_MILLION_TO_500_MILLION" });
});

test("서류함의 직급과 희망 금액 시안은 실제 등록 단계에서 열리고 선택을 보존한다", async t => {
  const render = await registrationPreview(t, true);
  const { documentFrames } = await vite.ssrLoadModule("/src/data/reference-preview/figma-coverage.ts");
  const open = async (id, step) => {
    assert.ok(documentFrames.includes(id), id);
    await render(id);
    assert.ok(document.querySelector(`[data-company-entry="documents"] [data-registration-options="${step}"]`), id);
  };
  for (const id of ["4052:70467", "3135:79000"]) {
    await open(id, "role");
    assert.equal(businessButton("대표자예요").getAttribute("aria-pressed"), "true");
    await click("다음");
    assert.equal(businessButton("회사 등록하기").disabled, true);
  }
  for (const id of ["4052:70778", "4052:64965", "4052:71619"]) {
    await open(id, "amount");
    assert.equal(businessButton("1억 원 ~ 5억 원").getAttribute("aria-pressed"), "true");
    assert.equal(businessButton("회사 등록하기").disabled, false);
    await click("뒤로가기");
    assert.equal(businessButton(id === "4052:71619" ? "팀원이에요" : "대표자예요").getAttribute("aria-pressed"), "true");
  }
  await open("4052:67727", "team");
  assert.equal(businessButton("다음").disabled, true);
  assert.equal(document.querySelector("fieldset"), null);
  await click("팀원이에요");
  assert.ok(businessButton("직접 입력"));
  await open("4052:68036", "team");
  assert.equal(businessButton("다음").disabled, true);
  assert.ok(businessButton("직접 입력"));
  await open("4052:71288", "team");
  assert.equal(document.querySelector('input[aria-label="직급"]').value, "매니저");
  await open("4060:78607", "team");
  assert.equal(businessButton("다음").disabled, true);
  await enterNumber("매니저");
  await click("다음");
  await click("1억 원 ~ 5억 원");
  await click("뒤로가기");
  assert.equal(document.querySelector('input[aria-label="직급"]').value, "매니저");
  await click("다음");
  await click("회사 등록하기");
  assert.match(document.body.textContent, /회사 등록이 완료되었어요!/);
});
