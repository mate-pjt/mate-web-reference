import assert from "node:assert/strict";
import path from "node:path";
import test, { after, before } from "node:test";
import { fileURLToPath } from "node:url";

import { JSDOM } from "jsdom";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { createServer } from "vite";

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
let dom;
let vite;
let AlarmPageClient;
const observers = new Set();
class MockIntersectionObserver {
  constructor(callback) { this.callback = callback; observers.add(this); }
  observe() {}
  disconnect() { observers.delete(this); }
}
function reachListEnd() { for (const observer of [...observers]) observer.callback([{ isIntersecting: true }]); }

const virtualModules = {
  "next/navigation": `
    export function usePathname() { return "/alarms"; }
    export function useRouter() { return { push: (path) => globalThis.__MATE_ALARM_NAVIGATIONS__?.push(path) }; }
  `,
  "@/features/auth/session/auth-session-provider": `
    export function useAuthSession() { return globalThis.__MATE_ALARM_AUTH__; }
  `,
  "@/features/notifications/notification-realtime-provider": `
    export function useNotificationRealtime() { return globalThis.__MATE_ALARM_REALTIME__; }
  `,
  "next/image": `
    import React from "react";
    export default function Image({ src, alt = "", ...props }) {
      return React.createElement("img", { src: typeof src === "string" ? src : "", alt, ...props });
    }
  `,
  "next/link": `
    import React from "react";
    export default function Link({ href, children, ...props }) {
      return React.createElement("a", { href, ...props }, children);
    }
  `,
};

before(async () => {
  dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", { url: "http://localhost/alarms" });
  Object.defineProperties(globalThis, {
    window: { configurable: true, value: dom.window },
    document: { configurable: true, value: dom.window.document },
    HTMLElement: { configurable: true, value: dom.window.HTMLElement },
    MouseEvent: { configurable: true, value: dom.window.MouseEvent },
    IntersectionObserver: { configurable: true, value: MockIntersectionObserver },
    IS_REACT_ACT_ENVIRONMENT: { configurable: true, value: true, writable: true },
  });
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
      name: "mate-alarm-realtime-mocks",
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
  ({ AlarmPageClient } = await vite.ssrLoadModule("/src/components/alarms/alarm-page-client.tsx"));
});

after(async () => {
  await vite?.close();
  dom?.window.close();
});

test("NOTIFICATION_CHANGED revision reloads the existing planned alarm page from REST", async () => {
  let listCalls = 0;
  let requestedResyncs = 0;
  globalThis.__MATE_ALARM_AUTH__ = {
    status: "authenticated",
    authentication: {
      accessToken: "mate-token",
      account: { id: 42, email: "member@example.com" },
    },
  };
  globalThis.__MATE_ALARM_REALTIME__ = {
    resyncRevision: 0,
    requestResync: () => { requestedResyncs += 1; },
  };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (_url, init = {}) => {
    if (init.method === "PATCH") {
      return success(notification(2, "2026-09-01T08:00:00Z"));
    }
    listCalls += 1;
    return success({
      content: [notification(listCalls, null)],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
      unreadCount: listCalls,
    });
  };

  const root = createRoot(document.getElementById("root"));
  try {
    await act(async () => {
      root.render(React.createElement(AlarmPageClient));
      await flushEffects();
    });
    assert.match(document.body.textContent, /읽지 않은 소식이 1개/);

    globalThis.__MATE_ALARM_REALTIME__ = {
      ...globalThis.__MATE_ALARM_REALTIME__,
      resyncRevision: 1,
    };
    await act(async () => {
      root.render(React.createElement(AlarmPageClient));
      await flushEffects();
    });
    assert.equal(listCalls, 2);
    assert.match(document.body.textContent, /읽지 않은 소식이 2개/);

    await act(async () => {
      document.querySelector("ul button").dispatchEvent(new MouseEvent("click", { bubbles: true }));
      await flushEffects();
    });
    assert.equal(requestedResyncs, 1);
  } finally {
    await act(async () => root.unmount());
    globalThis.fetch = originalFetch;
  }
});

test("a late read response from the previous account cannot mutate the next account", async () => {
  let resolveRead;
  let requestedResyncs = 0;
  globalThis.__MATE_ALARM_AUTH__ = authenticatedAlarmSession(42, "old-token");
  globalThis.__MATE_ALARM_REALTIME__ = {
    resyncRevision: 0,
    requestResync: () => { requestedResyncs += 1; },
  };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (_url, init = {}) => {
    if (init.method === "PATCH") {
      return new Promise((resolve) => { resolveRead = resolve; });
    }
    const accountNotificationId = init.headers.Authorization === "Bearer old-token" ? 1 : 2;
    return success({
      content: [notification(accountNotificationId, null)],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
      unreadCount: 1,
    });
  };

  const root = createRoot(document.getElementById("root"));
  try {
    await act(async () => {
      root.render(React.createElement(AlarmPageClient));
      await flushEffects();
    });
    await act(async () => {
      document.querySelector("ul button").dispatchEvent(new MouseEvent("click", { bubbles: true }));
      await flushEffects();
    });

    globalThis.__MATE_ALARM_AUTH__ = authenticatedAlarmSession(43, "new-token");
    await act(async () => {
      root.render(React.createElement(AlarmPageClient));
      await flushEffects();
    });

    await act(async () => {
      resolveRead(success(notification(1, "2026-09-01T08:00:00Z")));
      await flushEffects();
    });

    assert.equal(requestedResyncs, 0);
    assert.match(document.body.textContent, /읽지 않은 소식이 1개/);
    assert.match(document.body.textContent, /미확인 소식/);
  } finally {
    await act(async () => root.unmount());
    globalThis.fetch = originalFetch;
  }
});

function success(data) {
  return { ok: true, status: 200, json: async () => ({ isSuccess: true, data }) };
}

function notification(notificationId, readAt) {
  return {
    notificationId,
    type: "COMPANY_MEMBERSHIP_REQUEST_RECEIVED",
    resourceId: 7,
    title: null,
    body: null,
    actionPath: null,
    createdAt: "2026-09-01T07:00:00Z",
    readAt,
  };
}

function authenticatedAlarmSession(accountId, accessToken) {
  return {
    status: "authenticated",
    authentication: {
      accessToken,
      account: { id: accountId, email: `member-${accountId}@example.com` },
    },
  };
}

async function flushEffects(count = 10) {
  for (let index = 0; index < count; index += 1) await Promise.resolve();
}


test("infinite scrolling deduplicates requests, retries a failed page, and resyncs every loaded page", async () => {
  globalThis.__MATE_ALARM_AUTH__ = authenticatedAlarmSession(42, "test-token");
  globalThis.__MATE_ALARM_REALTIME__ = { resyncRevision: 0, requestResync() {} };
  const calls = [];
  let pendingPage;
  let refreshed = false;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async url => {
    const page = Number(new URL(url, "http://localhost").searchParams.get("page"));
    calls.push(page);
    if (page === 1 && !refreshed) return new Promise(resolve => { pendingPage = resolve; });
    return success(notificationPage(page, page === 0 ? (refreshed ? [9, 1] : [1, 2]) : [2, 3], 2));
  };
  const root = createRoot(document.getElementById("root"));
  try {
    await act(async () => { root.render(React.createElement(AlarmPageClient)); await flushEffects(); });
    assert.doesNotMatch(document.body.textContent, /소식 더 보기/);
    await act(async () => { reachListEnd(); reachListEnd(); await flushEffects(); });
    assert.deepEqual(calls, [0, 1]);
    await act(async () => { pendingPage({ ok: false, status: 500, json: async () => ({ message: "조회 실패" }) }); await flushEffects(); });
    assert.equal(document.querySelectorAll('ul[aria-label="받은 소식"] > li').length, 2);
    await act(async () => { reachListEnd(); await flushEffects(); });
    assert.deepEqual(calls, [0, 1], "failed sentinel must not spin in automatic retries");
    await act(async () => { [...document.querySelectorAll("button")].find(button => button.textContent === "다시 불러오기").click(); await flushEffects(); });
    assert.deepEqual(calls, [0, 1, 1]);
    await act(async () => { pendingPage(success(notificationPage(1, [2, 3], 2))); await flushEffects(); });
    assert.equal(document.querySelectorAll('ul[aria-label="받은 소식"] > li').length, 3, "overlapping notification IDs are not duplicated");
    assert.equal(document.querySelector('[data-testid="notification-next-page"]'), null);
    refreshed = true;
    globalThis.__MATE_ALARM_REALTIME__ = { ...globalThis.__MATE_ALARM_REALTIME__, resyncRevision: 1 };
    await act(async () => { root.render(React.createElement(AlarmPageClient)); await flushEffects(30); });
    assert.deepEqual(calls, [0, 1, 1, 0, 1]);
    assert.equal(document.querySelectorAll('ul[aria-label="받은 소식"] > li').length, 4);
  } finally { await act(async () => root.unmount()); globalThis.fetch = originalFetch; }
});

test("an old account's in-flight next page cannot leak into the new account", async () => {
  globalThis.__MATE_ALARM_AUTH__ = authenticatedAlarmSession(42, "old-token");
  globalThis.__MATE_ALARM_REALTIME__ = { resyncRevision: 0, requestResync() {} };
  const originalFetch = globalThis.fetch;
  let pendingPage;
  globalThis.fetch = async (url, init) => {
    const page = Number(new URL(url, "http://localhost").searchParams.get("page"));
    if (init.headers.Authorization === "Bearer new-token") return success(notificationPage(0, [8], 1));
    if (page === 1) return new Promise(resolve => { pendingPage = resolve; });
    return success(notificationPage(0, [1], 2));
  };
  const root = createRoot(document.getElementById("root"));
  try {
    await act(async () => { root.render(React.createElement(AlarmPageClient)); await flushEffects(); });
    await act(async () => { reachListEnd(); await flushEffects(); });
    globalThis.__MATE_ALARM_AUTH__ = authenticatedAlarmSession(43, "new-token");
    await act(async () => { root.render(React.createElement(AlarmPageClient)); await flushEffects(); });
    await act(async () => { pendingPage(success(notificationPage(1, [2], 2))); await flushEffects(); });
    assert.equal(document.querySelectorAll('ul[aria-label="받은 소식"] > li').length, 1);
    assert.equal(document.querySelector('[data-testid="notification-next-page"]'), null);
  } finally { await act(async () => root.unmount()); globalThis.fetch = originalFetch; }
});

test("opening a notification waits for its read result; selection enables deletion without submitting it", async () => {
  globalThis.__MATE_ALARM_AUTH__ = authenticatedAlarmSession(42, "test-token");
  globalThis.__MATE_ALARM_REALTIME__ = { resyncRevision: 0, requestResync() {} };
  globalThis.__MATE_ALARM_NAVIGATIONS__ = [];
  const item = { ...notification(1, null), type: "BID_NOTICE_CORRECTED", resourceId: 7, actionPath: "/bid-notices/7" };
  const originalFetch = globalThis.fetch;
  const mutations = [];
  let rejectRead = true;
  globalThis.fetch = async (url, init = {}) => {
    if (init.method === "PATCH") {
      mutations.push(init.method);
      if (rejectRead) return { ok: false, status: 500, json: async () => ({ message: "읽음 실패" }) };
      return success({ ...item, readAt: "2026-09-01T08:00:00Z" });
    }
    return success({ ...notificationPage(0, [], 1), content: [item] });
  };
  const root = createRoot(document.getElementById("root"));
  try {
    await act(async () => { root.render(React.createElement(AlarmPageClient)); await flushEffects(); });
    assert.equal(document.querySelector("time").textContent, "2026.09.01");
    await act(async () => { document.querySelector("ul button").click(); await flushEffects(); });
    assert.deepEqual(globalThis.__MATE_ALARM_NAVIGATIONS__, []);
    rejectRead = false;
    await act(async () => { document.querySelector("ul button").click(); await flushEffects(); });
    assert.deepEqual(globalThis.__MATE_ALARM_NAVIGATIONS__, ["/bids/7"]);
    await act(async () => { [...document.querySelectorAll("button")].find(button => button.textContent === "편집").click(); });
    await act(async () => { document.querySelector('[role="checkbox"]').click(); });
    assert.equal(document.querySelector('[role="checkbox"]').getAttribute("aria-checked"), "true");
    assert.equal([...document.querySelectorAll("button")].find(button => button.textContent === "삭제").disabled, false);
    assert.deepEqual(mutations, ["PATCH", "PATCH"]);
    assert.equal(document.querySelectorAll('ul[aria-label="받은 소식"] > li').length, 1);
  } finally { await act(async () => root.unmount()); globalThis.fetch = originalFetch; }
});

function notificationPage(page, ids, totalPages) {
  return { content: ids.map(id => notification(id, null)), page, size: 20, totalElements: 40, totalPages, unreadCount: ids.length };
}

async function clickAlarmButton(text) {
  await act(async () => { [...document.querySelectorAll("button")].find(button => button.textContent === text).click(); await flushEffects(40); });
}
const rowCount = () => document.querySelectorAll('ul[aria-label="받은 소식"] > li').length;
const deletionNotice = () => document.querySelector('[role="status"]')?.textContent;
const checkboxIds = () => [...document.querySelectorAll('[role="checkbox"]')].map(item => Number(/(\d+) 선택$/.exec(item.getAttribute("aria-label"))[1]));

async function withDeletionPage(run, count = 45, hooks = {}) {
  globalThis.__MATE_ALARM_AUTH__ = authenticatedAlarmSession(42, "delete-token");
  let resyncs = 0;
  globalThis.__MATE_ALARM_REALTIME__ = { resyncRevision: 0, requestResync() { resyncs += 1; } };
  let items = Array.from({ length: count }, (_, index) => notification(index + 1, (index + 1) % 3 === 0 ? "2026-09-01T08:00:00Z" : null));
  const calls = [];
  const originalFetch = globalThis.fetch;
  const page = (index) => ({ content: items.slice(index * 20, (index + 1) * 20), page: index, size: 20, totalElements: items.length, totalPages: Math.ceil(items.length / 20), unreadCount: items.filter(item => !item.readAt).length });
  globalThis.fetch = async (url, init = {}) => {
    const parsed = new URL(url, "http://localhost");
    const body = init.body ? JSON.parse(init.body) : null;
    const index = Number(parsed.searchParams.get("page"));
    calls.push({ method: init.method ?? "GET", page: index, body, token: init.headers.Authorization });
    const override = await hooks.fetch?.({ url: parsed, init, body, page: index, snapshot: page(index), calls });
    if (override) return override;
    if (body) {
      const before = items.length;
      items = body.scope === "ALL" ? [] : items.filter(item => !body.notificationIds.includes(item.notificationId));
      return success({ deletedCount: before - items.length, unreadCount: items.filter(item => !item.readAt).length });
    }
    return success(page(index));
  };
  const root = createRoot(document.getElementById("root"));
  try {
    await act(async () => { root.render(React.createElement(AlarmPageClient)); await flushEffects(40); });
    await run({ root, calls, items: () => items, resyncs: () => resyncs });
  } finally { await act(async () => root.unmount()); globalThis.fetch = originalFetch; }
}

test("selected deletion fills offset holes and infinite scroll reaches every remaining id once with exact unread count", async t => {
  await withDeletionPage(async ({ calls, resyncs }) => {
    const timers = t.mock.method(window, "setTimeout");
    const topButton = () => document.querySelector('button[aria-label="페이지 상단으로 이동"]');
    const firstRow = () => document.querySelector('ul[aria-label="받은 소식"] > li > div');
    assert.ok(topButton());
    assert.ok(firstRow().classList.contains("bg-grayscale-50"));
    await clickAlarmButton("편집");
    await act(async () => { const boxes = document.querySelectorAll('[role="checkbox"]'); boxes[0].click(); boxes[1].click(); });
    await clickAlarmButton("삭제");
    assert.deepEqual(calls.find(call => call.body).body, { scope: "SELECTED", notificationIds: [1, 2] });
    assert.equal(rowCount(), 20);
    assert.equal(deletionNotice(), "선택한 소식을 삭제했어요!");
    assert.equal(topButton(), null);
    assert.ok(firstRow().classList.contains("bg-white"));
    const dismiss = timers.mock.calls.find(call => call.arguments[1] === 3000).arguments[0];
    await act(async () => { dismiss(); });
    assert.equal(deletionNotice(), undefined);
    assert.ok(topButton());
    assert.ok(firstRow().classList.contains("bg-grayscale-50"));
    assert.deepEqual(checkboxIds(), []);
    await clickAlarmButton("편집");
    assert.deepEqual(checkboxIds(), Array.from({ length: 20 }, (_, i) => i + 3));
    assert.match(document.body.textContent, /읽지 않은 소식이 28개/);
    await act(async () => { reachListEnd(); await flushEffects(40); });
    assert.equal(rowCount(), 40);
    await act(async () => { reachListEnd(); await flushEffects(40); });
    assert.equal(rowCount(), 43);
    assert.equal(new Set(checkboxIds()).size, 43);
    assert.equal(document.querySelector('[data-testid="notification-next-page"]'), null);
    assert.equal(resyncs(), 1);
  });
});

test("account ALL deletion removes unloaded pages and shows empty state with unread resync", async () => {
  await withDeletionPage(async ({ calls, items, resyncs }) => {
    assert.equal(rowCount(), 20);
    await clickAlarmButton("편집"); await clickAlarmButton("전체선택"); await clickAlarmButton("삭제");
    assert.deepEqual(calls.find(call => call.body).body, { scope: "ALL" });
    assert.equal(items().length, 0);
    assert.equal(deletionNotice(), "소식을 삭제했어요!");
    assert.equal(rowCount(), 0);
    assert.equal(document.querySelector('[data-testid="notification-next-page"]'), null);
    assert.equal(resyncs(), 1);
  });
});

test("전체 삭제 후 실시간 재조회가 진행되는 동안에도 빈 화면과 완료 안내를 유지한다", async () => {
  let release;
  await withDeletionPage(async ({ root, calls, resyncs }) => {
    await clickAlarmButton("편집");
    await clickAlarmButton("전체선택");
    await clickAlarmButton("삭제");
    assert.equal(resyncs(), 1);
    const beforeRefresh = calls.length;
    globalThis.__MATE_ALARM_REALTIME__ = { ...globalThis.__MATE_ALARM_REALTIME__, resyncRevision: 1 };
    await act(async () => { root.render(React.createElement(AlarmPageClient)); await flushEffects(); });
    assert.deepEqual(calls.slice(beforeRefresh).map(({ method, page }) => [method, page]), [["GET", 0]]);
    assert.ok(document.getElementById("alarm-empty-title"));
    assert.equal(deletionNotice(), "소식을 삭제했어요!");
    await act(async () => { release(); await flushEffects(40); });
    assert.ok(document.getElementById("alarm-empty-title"));
    assert.equal(deletionNotice(), "소식을 삭제했어요!");
  }, 2, {
    fetch({ snapshot }) {
      if (globalThis.__MATE_ALARM_REALTIME__.resyncRevision === 1) {
        return new Promise(resolve => { release = () => resolve(success(snapshot)); });
      }
    },
  });
});

test("마지막 소식 한 건을 개별 삭제하면 빈 화면 안내가 뜨고 계정 전환 시 사라진다", async () => {
  await withDeletionPage(async ({ root }) => {
    await clickAlarmButton("편집");
    await act(async () => { document.querySelector('[role="checkbox"]').click(); });
    await clickAlarmButton("삭제");
    assert.equal(rowCount(), 0);
    assert.equal(deletionNotice(), "소식을 삭제했어요!");
    globalThis.__MATE_ALARM_AUTH__ = authenticatedAlarmSession(43, "new-account");
    await act(async () => { root.render(React.createElement(AlarmPageClient)); await flushEffects(40); });
    assert.equal(deletionNotice(), undefined);
  }, 1);
});

test("ALL selection includes appended rows and unchecking switches to explicit loaded ids", async () => {
  await withDeletionPage(async ({ calls, items }) => {
    await clickAlarmButton("편집"); await clickAlarmButton("전체선택");
    await act(async () => { reachListEnd(); await flushEffects(40); });
    assert.equal(document.querySelectorAll('[role="checkbox"][aria-checked="true"]').length, 40);
    await act(async () => { document.querySelector('[role="checkbox"]').click(); });
    await clickAlarmButton("삭제");
    const body = calls.find(call => call.body).body;
    assert.equal(body.scope, "SELECTED"); assert.equal(body.notificationIds.length, 39);
    assert.deepEqual(items().map(item => item.notificationId), [1, 41, 42, 43, 44, 45]);
    assert.equal(rowCount(), 6);
  });
});

test("failed deletion retains selection and can retry without hiding records", async () => {
  let failed = false;
  await withDeletionPage(async ({ items }) => {
    await clickAlarmButton("편집");
    await act(async () => { document.querySelector('[role="checkbox"]').click(); });
    await clickAlarmButton("삭제");
    assert.equal(items().length, 45);
    assert.equal(document.querySelector('[role="checkbox"]').getAttribute("aria-checked"), "true");
    assert.match(document.body.textContent, /선택을 유지/);
    assert.equal(deletionNotice(), undefined);
    await clickAlarmButton("삭제");
    assert.equal(items().length, 44);
    assert.equal(rowCount(), 20);
  }, 45, { fetch({ body }) { if (body && !failed) { failed = true; return { ok: false, status: 503, json: async () => ({ message: "합성 삭제 오류" }) }; } } });
});

test("a next-page response started before ALL deletion cannot restore deleted rows", async () => {
  let release;
  let pending = true;
  await withDeletionPage(async () => {
    await act(async () => { reachListEnd(); await flushEffects(30); });
    await clickAlarmButton("편집"); await clickAlarmButton("전체선택"); await clickAlarmButton("삭제");
    await act(async () => { release(); await flushEffects(40); });
    assert.equal(rowCount(), 0);
    assert.equal(document.querySelector('[data-testid="notification-next-page"]'), null);
  }, 45, { fetch({ body, page, snapshot }) { if (!body && page === 1 && pending) { pending = false; return new Promise(resolve => { release = () => resolve(success(snapshot)); }); } } });
});

test("late deletion response cannot mutate a new account or request its unread resync", async () => {
  let release;
  await withDeletionPage(async ({ root, resyncs }) => {
    await clickAlarmButton("편집"); await clickAlarmButton("전체선택");
    await act(async () => { [...document.querySelectorAll("button")].find(button => button.textContent === "삭제").click(); await flushEffects(); });
    globalThis.__MATE_ALARM_AUTH__ = authenticatedAlarmSession(43, "new-account");
    await act(async () => { root.render(React.createElement(AlarmPageClient)); await flushEffects(40); });
    await act(async () => { release(success({ deletedCount: 45, unreadCount: 0 })); await flushEffects(40); });
    assert.equal(rowCount(), 20);
    assert.match(document.body.textContent, /읽지 않은 소식이 30개/);
    assert.equal(resyncs(), 0);
  }, 45, { fetch({ body }) { if (body) return new Promise(resolve => { release = resolve; }); } });
});

test("confirmed deletion with failed reload is reported separately and list retry restores pagination", async () => {
  let deleted = false; let failed = false;
  await withDeletionPage(async () => {
    await clickAlarmButton("편집");
    await act(async () => { document.querySelector('[role="checkbox"]').click(); });
    await clickAlarmButton("삭제");
    assert.match(document.body.textContent, /삭제는 완료됐지만 목록/);
    assert.equal(deletionNotice(), undefined);
    await clickAlarmButton("다시 불러오기");
    assert.equal(rowCount(), 20);
    assert.equal(checkboxIds()[0], 2);
    assert.doesNotMatch(document.body.textContent, /삭제는 완료됐지만 목록/);
    assert.equal(document.querySelectorAll('[role="alert"]').length, 0);
  }, 45, { fetch({ body }) { if (body) { deleted = true; return; } if (deleted && !failed) { failed = true; return { ok: false, status: 503, json: async () => ({ message: "재조회 실패" }) }; } } });
});

test("explicit selections over 1000 use bounded batches and retain only failed batch for retry", async () => {
  let posts = 0;
  await withDeletionPage(async ({ calls, items }) => {
    await clickAlarmButton("편집");
    for (let i = 0; i < 55; i++) await act(async () => { reachListEnd(); await flushEffects(40); });
    assert.equal(rowCount(), 1101);
    await clickAlarmButton("전체선택");
    await act(async () => { document.querySelector('[role="checkbox"]').click(); });
    await clickAlarmButton("삭제");
    assert.deepEqual(calls.filter(call => call.body).map(call => call.body.notificationIds.length), [1000, 100]);
    assert.equal(items().length, 101);
    assert.equal(deletionNotice(), undefined);
    assert.equal(document.querySelectorAll('[role="checkbox"][aria-checked="true"]').length, 100);
    await clickAlarmButton("삭제");
    assert.equal(calls.filter(call => call.body).at(-1).body.notificationIds.length, 100);
    assert.deepEqual(items().map(item => item.notificationId), [1]);
  }, 1101, { fetch({ body }) { if (body && ++posts === 2) return { ok: false, status: 503, json: async () => ({ message: "두 번째 batch 합성 오류" }) }; } });
});


test("read response started before deletion cannot restore unread state or trigger another resync", async () => {
  let releaseRead;
  await withDeletionPage(async ({ resyncs }) => {
    await act(async () => { document.querySelector("ul button").click(); await flushEffects(20); });
    await clickAlarmButton("편집"); await clickAlarmButton("전체선택"); await clickAlarmButton("삭제");
    assert.equal(rowCount(), 0); assert.equal(resyncs(), 1);
    await act(async () => { releaseRead(success(notification(1, "2026-09-01T08:00:00Z"))); await flushEffects(40); });
    assert.equal(rowCount(), 0); assert.equal(resyncs(), 1);
  }, 45, { fetch({ init }) { if (init.method === "PATCH") return new Promise(resolve => { releaseRead = resolve; }); } });
});
