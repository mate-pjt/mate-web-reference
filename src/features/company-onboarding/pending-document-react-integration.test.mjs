import assert from "node:assert/strict";
import path from "node:path";
import test, { after, before } from "node:test";
import { fileURLToPath } from "node:url";

import { JSDOM } from "jsdom";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { createServer } from "vite";

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const DOCUMENT_PATH = "/auth/company/register/document";
const STORAGE_KEY = "mate.company-onboarding.document-session.v2";
const ACCOUNT_ID = 17;
const DIGEST = "a".repeat(64);

let dom;
let vite;
let Guard;
let BackLink;
let BusinessAccess;
let documentSession;

const virtualModules = {
  "next/navigation": `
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
  "@/components/ui/button": `
    import React from "react";
    export function ButtonLink({ children, href, className }) {
      return React.createElement("a", { href, className }, children);
    }
    export function Button({ children, onClick, type = "button" }) {
      return React.createElement("button", { onClick, type }, children);
    }
  `,
};

before(async () => {
  dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", {
    url: "http://localhost/auth/company/register/business-number",
  });
  Object.defineProperties(globalThis, {
    window: { configurable: true, value: dom.window },
    document: { configurable: true, value: dom.window.document },
    HTMLElement: { configurable: true, value: dom.window.HTMLElement },
    Event: { configurable: true, value: dom.window.Event },
    IS_REACT_ACT_ENVIRONMENT: { configurable: true, value: true, writable: true },
  });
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
