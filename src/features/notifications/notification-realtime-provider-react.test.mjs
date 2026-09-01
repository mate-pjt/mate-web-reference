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
let NotificationRealtimeProvider;
let useNotificationRealtime;

const virtualModules = {
  "@/features/auth/session/auth-session-provider": `
    export function useAuthSession() { return globalThis.__MATE_AUTH_SESSION__; }
  `,
  "@/data/notifications/realtime-client": `
    export function connectAccountNotificationRealtime(options) {
      globalThis.__MATE_REALTIME_OPTIONS__ = options;
      return { deactivate: async () => { globalThis.__MATE_REALTIME_DEACTIVATED__ += 1; } };
    }
  `,
};

before(async () => {
  dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", { url: "http://localhost/" });
  Object.defineProperties(globalThis, {
    window: { configurable: true, value: dom.window },
    document: { configurable: true, value: dom.window.document },
    HTMLElement: { configurable: true, value: dom.window.HTMLElement },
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
      name: "mate-notification-provider-mocks",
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
  ({ NotificationRealtimeProvider, useNotificationRealtime } = await vite.ssrLoadModule(
    "/src/features/notifications/notification-realtime-provider.tsx",
  ));
});

after(async () => {
  await vite?.close();
  dom?.window.close();
});

test("authenticated provider synchronizes unread count, refreshes reconnect token and cleans up logout", async () => {
  let unreadCount = 2;
  let refreshes = 0;
  globalThis.__MATE_REALTIME_OPTIONS__ = null;
  globalThis.__MATE_REALTIME_DEACTIVATED__ = 0;
  globalThis.__MATE_AUTH_SESSION__ = authenticatedSession(async () => {
    refreshes += 1;
    return authentication("refreshed-token");
  });
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({ isSuccess: true, data: { unreadCount } }),
  });

  function Probe() {
    const value = useNotificationRealtime();
    globalThis.__MATE_REALTIME_CONTEXT__ = value;
    return React.createElement("output", null, value.unreadCount ?? "unknown");
  }

  const root = createRoot(document.getElementById("root"));
  try {
    await act(async () => {
      root.render(React.createElement(NotificationRealtimeProvider, null, React.createElement(Probe)));
      await flushEffects();
    });
    assert.equal(document.querySelector("output").textContent, "2");
    assert.equal(globalThis.__MATE_REALTIME_OPTIONS__.initialAccessToken, "initial-token");

    unreadCount = 5;
    await act(async () => {
      globalThis.__MATE_REALTIME_OPTIONS__.onNotificationChanged();
      globalThis.__MATE_REALTIME_OPTIONS__.onNotificationChanged();
      await flushEffects();
    });
    assert.equal(document.querySelector("output").textContent, "5");

    assert.equal(await globalThis.__MATE_REALTIME_OPTIONS__.resolveReconnectAccessToken(), "refreshed-token");
    assert.equal(refreshes, 1);

    globalThis.__MATE_AUTH_SESSION__ = {
      ...globalThis.__MATE_AUTH_SESSION__,
      authentication: null,
      status: "unauthenticated",
    };
    await act(async () => {
      root.render(React.createElement(NotificationRealtimeProvider, null, React.createElement(Probe)));
      await flushEffects();
    });
    assert.equal(globalThis.__MATE_REALTIME_DEACTIVATED__, 1);
    assert.equal(document.querySelector("output").textContent, "unknown");
  } finally {
    await act(async () => root.unmount());
    globalThis.fetch = originalFetch;
  }
});

function authenticatedSession(refreshAuthentication) {
  return {
    authentication: authentication("initial-token"),
    status: "authenticated",
    refreshAuthentication,
  };
}

function authentication(accessToken) {
  return {
    accessToken,
    tokenType: "Bearer",
    expiresInSeconds: 1800,
    account: { id: 42, email: "member@example.com" },
    companyContext: null,
    companyOnboarding: { status: "NOT_STARTED", availableActions: [] },
  };
}

async function flushEffects(count = 8) {
  for (let index = 0; index < count; index += 1) await Promise.resolve();
}
