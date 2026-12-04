import assert from "node:assert/strict";
import path from "node:path";
import test, { before, after } from "node:test";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { createServer } from "vite";

const rootPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
let dom, vite, Provider, useSession, authenticatedFetch, NotificationProvider, useRealtime;
const auth = (id = 1, accessToken = "initial", expiresInSeconds = 3600) => ({
  account: { id, email: `member${id}@example.test` }, accessToken, tokenType: "Bearer", expiresInSeconds,
  companyContext: null, companyOnboarding: { status: "NOT_STARTED", availableActions: [] },
});
const gate = () => { let resolve, reject; const promise = new Promise((a,b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
const settle = () => new Promise(r => setTimeout(r, 0));

before(async () => {
  dom = new JSDOM("<html><body></body></html>", { url: "http://localhost/" });
  Object.defineProperties(globalThis, {
    window: { configurable: true, value: dom.window }, document: { configurable: true, value: dom.window.document },
    HTMLElement: { configurable: true, value: dom.window.HTMLElement }, IS_REACT_ACT_ENVIRONMENT: { configurable: true, value: true },
  });
  const modules = {
    "next/navigation": `export function usePathname() { return globalThis.__SESSION_PATH__ ?? '/my'; }`,
    "@/data/auth/client": `export function refreshBrowserSession() { return globalThis.__SESSION_REFRESH__(); } export async function logoutBrowserSession() {}`,
    "@/data/notifications/realtime-client": `export function connectAccountNotificationRealtime() { return { deactivate: async () => {} }; }`,
  };
  vite = await createServer({ root: rootPath, appType: "custom", logLevel: "silent", server: { middlewareMode: true },
    resolve: { alias: [...Object.keys(modules).map(find => ({ find, replacement: `virtual:session:${find}` })), { find: "@", replacement: path.join(rootPath, "src") }] },
    plugins: [{ name: "session-mocks", enforce: "pre", resolveId(id) { return id.startsWith("virtual:session:") ? `\0${id}` : null; }, load(id) { return id.startsWith("\0virtual:session:") ? modules[id.slice(17)] : null; } }],
  });
  ({ AuthSessionProvider: Provider, useAuthSession: useSession } = await vite.ssrLoadModule("/src/features/auth/session/auth-session-provider.tsx"));
  ({ authenticatedFetch } = await vite.ssrLoadModule("/src/data/auth/authenticated-fetch.ts"));
  ({ NotificationRealtimeProvider: NotificationProvider, useNotificationRealtime: useRealtime } = await vite.ssrLoadModule("/src/features/notifications/notification-realtime-provider.tsx"));
});
after(async () => { await vite?.close(); dom?.window.close(); });

async function mount() {
  const host = document.createElement("div"); document.body.appendChild(host);
  const root = createRoot(host); let session;
  function Probe() { session = useSession(); return React.createElement("output", null, session.status); }
  await act(async () => { root.render(React.createElement(Provider, null, React.createElement(Probe))); await settle(); });
  return { get session() { return session; }, async close() { await act(async () => { await session.logout(); root.unmount(); }); host.remove(); } };
}

test("provider refresh is single-flight and updates shared request tokens", async (t) => {
  globalThis.__SESSION_REFRESH__ = async () => auth();
  const app = await mount();
  await act(async () => app.session.acceptAuthentication(auth()));
  const pending = gate(); let calls = 0;
  globalThis.__SESSION_REFRESH__ = () => { calls++; return pending.promise; };
  let a, b;
  await act(async () => { a = app.session.refreshAuthentication(); b = app.session.refreshAuthentication(); });
  assert.equal(a, b); assert.equal(calls, 1);
  await act(async () => { pending.resolve(auth(1, "fresh")); await a; });
  assert.equal(app.session.authentication.accessToken, "fresh");
  t.mock.method(globalThis, "fetch", async (_, init) => { assert.equal(init.headers.get("Authorization"), "Bearer fresh"); return Response.json({ isSuccess: true }); });
  assert.equal((await authenticatedFetch("https://api.example.test/", { headers: { Authorization: "Bearer initial" } })).status, 200);
  await app.close();
});

test("in-flight refresh cannot overwrite a newly accepted account", async () => {
  globalThis.__SESSION_REFRESH__ = async () => auth();
  const app = await mount();
  await act(async () => app.session.acceptAuthentication(auth()));
  const pending = gate(); globalThis.__SESSION_REFRESH__ = () => pending.promise;
  let result;
  await act(async () => { result = app.session.refreshAuthentication(); });
  const rejected = assert.rejects(result, /Session changed/);
  await act(async () => { app.session.acceptAuthentication(auth(2, "account-b")); pending.resolve(auth(1, "late-a")); await rejected; });
  assert.equal(app.session.authentication.account.id, 2);
  await app.close();
});

test("refresh cookie belonging to another account requires login and never accepts it", async () => {
  globalThis.__SESSION_REFRESH__ = async () => auth();
  const app = await mount();
  await act(async () => app.session.acceptAuthentication(auth()));
  globalThis.__SESSION_REFRESH__ = async () => auth(2, "other");
  await act(async () => { await assert.rejects(app.session.refreshAuthentication(), /account changed/); });
  assert.equal(app.session.status, "unauthenticated"); assert.equal(app.session.authentication, null);
  await app.close();
});

test("expiry timer renews without a notification and an invalid refresh clears authentication", async () => {
  globalThis.__SESSION_REFRESH__ = async () => auth();
  const app = await mount(); let calls = 0;
  globalThis.__SESSION_REFRESH__ = async () => { calls++; return auth(1, "renewed"); };
  await act(async () => app.session.acceptAuthentication(auth(1, "soon-expired", 31)));
  await act(async () => { await new Promise(r => setTimeout(r, 1100)); });
  assert.equal(calls, 1); assert.equal(app.session.authentication.accessToken, "renewed");
  globalThis.__SESSION_REFRESH__ = async () => { throw Object.assign(new Error("SESSION_INVALID"), { status: 401 }); };
  await act(async () => { await assert.rejects(app.session.refreshAuthentication()); });
  assert.equal(app.session.status, "unauthenticated");
  await app.close();
});

test("notification resync after an expired-token response publishes with refreshed authentication", async (t) => {
  globalThis.__SESSION_REFRESH__ = async () => auth(1, "fresh");
  t.mock.method(globalThis, "fetch", async (_, init) => {
    return init.headers.get("Authorization") === "Bearer old"
      ? Response.json({ isSuccess: false, code: "ACCESS_TOKEN_INVALID" }, { status: 401 })
      : Response.json({ isSuccess: true, data: { unreadCount: 7 } });
  });
  const host = document.createElement("div"); document.body.appendChild(host);
  const root = createRoot(host); let session; let realtime;
  const observed = [];
  function Probe() {
    session = useSession(); realtime = useRealtime();
    observed.push({ token: session.authentication?.accessToken, revision: realtime.resyncRevision });
    return null;
  }
  try {
    await act(async () => { root.render(React.createElement(Provider, null, React.createElement(NotificationProvider, null, React.createElement(Probe)))); await settle(); });
    await act(async () => { session.acceptAuthentication(auth(1, "old")); await settle(); });
    await act(async () => { await new Promise(r => setTimeout(r, 20)); });
    assert.equal(session.authentication.accessToken, "fresh");
    assert.equal(realtime.unreadCount, 7);
    assert.ok(observed.some(x => x.revision > 0 && x.token === "fresh"));
    assert.ok(!observed.some(x => x.revision > 0 && x.token === "old"));
  } finally {
    await act(async () => { await session.logout(); root.unmount(); }); host.remove();
  }
});

test("preview navigation disposes live timers and reentry restores the cached session", async () => {
  let refreshes = 0;
  globalThis.__SESSION_REFRESH__ = async () => { refreshes++; return auth(); };
  const host = document.createElement("div"); document.body.appendChild(host);
  const root = createRoot(host); let session;
  function Probe() { session = useSession(); return null; }
  const render = () => root.render(React.createElement(Provider, null, React.createElement(Probe)));
  try {
    await act(async () => { render(); await settle(); });
    await act(async () => session.acceptAuthentication(auth(1, "live", 31)));
    const before = refreshes;
    await act(async () => { globalThis.__SESSION_PATH__ = "/preview/bids"; render(); });
    assert.equal(session.status, "unauthenticated"); assert.equal(session.authentication, null);
    await act(async () => { await new Promise(r => setTimeout(r, 1100)); });
    assert.equal(refreshes, before);
    await act(async () => { globalThis.__SESSION_PATH__ = "/my"; render(); await settle(); });
    assert.equal(session.authentication.accessToken, "live");
  } finally {
    await act(async () => { await session.logout(); root.unmount(); }); host.remove(); delete globalThis.__SESSION_PATH__;
  }
});

test("callbacks retained by a disposed provider cannot replace or log out a later session", async (t) => {
  globalThis.__SESSION_REFRESH__ = async () => auth();
  const first = await mount();
  await act(async () => first.session.acceptAuthentication(auth()));
  const disposed = first.session;
  await first.close();
  const next = await mount();
  await act(async () => next.session.acceptAuthentication(auth(2, "account-b")));
  await act(async () => {
    disposed.acceptAuthentication(auth(1, "late-signup"));
    await disposed.logout();
    await assert.rejects(disposed.refreshAuthentication(), /disposed/);
  });
  const fetchMock = t.mock.method(globalThis, "fetch", async (_, init) => {
    assert.equal(init.headers.get("Authorization"), "Bearer account-b"); return Response.json({ isSuccess: true });
  });
  assert.equal(next.session.authentication.account.id, 2);
  assert.equal((await authenticatedFetch("https://api.example.test/", { headers: { Authorization: "Bearer account-b" } })).status, 200);
  assert.equal((await authenticatedFetch("https://api.example.test/", { headers: { Authorization: "Bearer late-signup" } })).status, 401);
  assert.equal(fetchMock.mock.calls.length, 1);
  await next.close();
});

test("origin configuration failure retains authentication while an inactive account expires it", async () => {
  globalThis.__SESSION_REFRESH__ = async () => auth();
  const app = await mount();
  await act(async () => app.session.acceptAuthentication(auth()));
  globalThis.__SESSION_REFRESH__ = async () => { throw Object.assign(new Error("origin configuration"), { status: 403, code: "INVALID_REQUEST_ORIGIN" }); };
  await act(async () => { await assert.rejects(app.session.refreshAuthentication(), /origin configuration/); });
  assert.equal(app.session.authentication.accessToken, "initial");
  globalThis.__SESSION_REFRESH__ = async () => { throw Object.assign(new Error("inactive"), { status: 403, code: "AUTHENTICATION_ACCOUNT_NOT_ACTIVE" }); };
  await act(async () => { await assert.rejects(app.session.refreshAuthentication(), /inactive/); });
  assert.equal(app.session.status, "unauthenticated");
  await app.close();
});

test("overlapping visibility and expiry failures keep one retry and disposed timers cannot renew", async (t) => {
  globalThis.__SESSION_REFRESH__ = async () => auth();
  const app = await mount();
  const originalTimeout = globalThis.setTimeout;
  const originalClear = globalThis.clearTimeout;
  const scheduled = new Map();
  const allCallbacks = [];
  t.mock.method(globalThis, "setTimeout", (callback, delay, ...args) => {
    if (delay < 1000) return originalTimeout(callback, delay, ...args);
    const handle = {}; scheduled.set(handle, { callback, delay }); allCallbacks.push(callback); return handle;
  });
  t.mock.method(globalThis, "clearTimeout", handle => { if (!scheduled.delete(handle)) originalClear(handle); });
  Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
  const pending = gate(); let calls = 0;
  globalThis.__SESSION_REFRESH__ = () => { calls++; return pending.promise; };
  await act(async () => app.session.acceptAuthentication(auth(1, "expires-soon", 1)));
  const initial = [...scheduled.values()][0];
  await act(async () => {
    initial.callback();
    document.dispatchEvent(new window.Event("visibilitychange"));
    pending.reject(new Error("temporarily unavailable"));
    await settle();
  });
  assert.equal(calls, 1);
  assert.equal([...scheduled.values()].filter(x => x.delay === 30000).length, 1);
  await act(async () => app.session.logout());
  assert.equal(scheduled.size, 0);
  await act(async () => { allCallbacks.forEach(callback => callback()); await settle(); });
  assert.equal(calls, 1);
  await app.close();
});
