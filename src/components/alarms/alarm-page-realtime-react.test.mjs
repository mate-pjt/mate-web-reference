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

const virtualModules = {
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
    assert.match(document.body.textContent, /읽지 않은 회사 소식이 1개/);

    globalThis.__MATE_ALARM_REALTIME__ = {
      ...globalThis.__MATE_ALARM_REALTIME__,
      resyncRevision: 1,
    };
    await act(async () => {
      root.render(React.createElement(AlarmPageClient));
      await flushEffects();
    });
    assert.equal(listCalls, 2);
    assert.match(document.body.textContent, /읽지 않은 회사 소식이 2개/);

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
    assert.match(document.body.textContent, /읽지 않은 회사 소식이 1개/);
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
