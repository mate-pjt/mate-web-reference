import assert from "node:assert/strict";
import path from "node:path";
import test, { after, before } from "node:test";
import { fileURLToPath } from "node:url";

import { JSDOM } from "jsdom";
import React, { act } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { createServer } from "vite";

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

let dom;
let vite;
let OAuthCallbackClient;

const virtualModules = {
  "next/navigation": `
    export function useRouter() { return globalThis.__MATE_CALLBACK_ROUTER__; }
  `,
  "next/link": `
    import React from "react";
    export default function Link({ children, href, ...props }) {
      return React.createElement("a", { href, ...props }, children);
    }
  `,
  "@/data/auth/client": `
    export class AuthApiError extends Error {}
    export function completeGoogleOAuthSession(flowId) {
      globalThis.__MATE_CALLBACK_FLOWS__.push(flowId);
      return globalThis.__MATE_CALLBACK_COMPLETE__(flowId);
    }
  `,
  "@/features/auth/session/auth-session-provider": `
    export function useAuthSession() {
      return { acceptAuthentication: globalThis.__MATE_CALLBACK_ACCEPT__ };
    }
  `,
};

before(async () => {
  dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", {
    url: "https://local.mate-bid.com:3000/auth/callback",
  });
  Object.defineProperties(globalThis, {
    window: { configurable: true, value: dom.window },
    document: { configurable: true, value: dom.window.document },
    HTMLElement: { configurable: true, value: dom.window.HTMLElement },
    Event: { configurable: true, value: dom.window.Event },
    MouseEvent: { configurable: true, value: dom.window.MouseEvent },
    IS_REACT_ACT_ENVIRONMENT: { configurable: true, value: true, writable: true },
  });
  vite = await createServer({
    root: PROJECT_ROOT,
    appType: "custom",
    logLevel: "silent",
    resolve: {
      alias: [
        ...Object.keys(virtualModules).map((source) => ({ find: source, replacement: `virtual:callback:${source}` })),
        { find: "@", replacement: path.join(PROJECT_ROOT, "src") },
      ],
    },
    server: { middlewareMode: true },
    plugins: [{
      name: "mate-oauth-callback-mocks",
      enforce: "pre",
      resolveId(source, importer) {
        if (source === "./session/auth-session-provider" && importer?.endsWith("/features/auth/oauth-callback-client.tsx")) {
          return "\0callback:@/features/auth/session/auth-session-provider";
        }
        const prefix = "virtual:callback:";
        return source.startsWith(prefix) ? `\0callback:${source.slice(prefix.length)}` : null;
      },
      load(id) {
        const prefix = "\0callback:";
        return id.startsWith(prefix) ? virtualModules[id.slice(prefix.length)] : null;
      },
    }],
  });
  ({ OAuthCallbackClient } = await vite.ssrLoadModule("/src/features/auth/oauth-callback-client.tsx"));
});

after(async () => {
  await vite?.close();
  dom?.window.close();
});


const FLOW_A = "00000000-0000-4000-8000-000000000123";
const FLOW_B = "00000000-0000-4000-8000-000000000456";

function setup() {
  document.body.innerHTML = "<div id='root'></div>";
  const routes = [];
  const accepted = [];
  globalThis.__MATE_CALLBACK_ROUTER__ = { replace: (route) => routes.push(route) };
  globalThis.__MATE_CALLBACK_ACCEPT__ = (result) => accepted.push(result);
  globalThis.__MATE_CALLBACK_FLOWS__ = [];
  return { root: createRoot(document.getElementById("root")), routes, accepted };
}

async function render(root, flowId, returnTo = "/bids") {
  await act(async () => {
    flushSync(() => root.render(React.createElement(React.StrictMode, {},
      React.createElement(OAuthCallbackClient, { flowId, returnTo }))));
  });
}

test("Strict Mode completes each flow once and ignores a late response from an older flow", async () => {
  const { root, routes, accepted } = setup();
  const resolvers = new Map();
  globalThis.__MATE_CALLBACK_COMPLETE__ = (flowId) => new Promise((resolve) => resolvers.set(flowId, resolve));
  try {
    await render(root, FLOW_A);
    assert.deepEqual(globalThis.__MATE_CALLBACK_FLOWS__, [FLOW_A]);
    await render(root, FLOW_B);
    assert.deepEqual(globalThis.__MATE_CALLBACK_FLOWS__, [FLOW_A, FLOW_B]);
    await act(async () => resolvers.get(FLOW_A)({ account: { id: 1 } }));
    assert.deepEqual(accepted, []);
    await act(async () => resolvers.get(FLOW_B)({ account: { id: 2 } }));
    assert.deepEqual(accepted, [{ account: { id: 2 } }]);
    assert.deepEqual(routes, ["/bids"]);
  } finally { await act(async () => root.unmount()); }
});

test("missing flow does not call the completion API", async () => {
  const { root, routes } = setup();
  globalThis.__MATE_CALLBACK_COMPLETE__ = () => Promise.resolve({});
  try {
    await render(root, undefined);
    assert.deepEqual(globalThis.__MATE_CALLBACK_FLOWS__, []);
    assert.deepEqual(routes, []);
    assert.match(document.body.textContent, /로그인 시도를 확인할 수 없어요/);
    assert.equal(document.querySelector('a[href="/auth?returnTo=%2Fbids"]').textContent, "Google 로그인 다시 시작");
  } finally { await act(async () => root.unmount()); }
});

test("a failed one-use completion offers a new Google login instead of resubmitting", async () => {
  const { root, routes, accepted } = setup();
  globalThis.__MATE_CALLBACK_COMPLETE__ = () => Promise.reject(new Error("response lost"));
  try {
    await render(root, FLOW_A);
    assert.deepEqual(globalThis.__MATE_CALLBACK_FLOWS__, [FLOW_A]);
    assert.deepEqual(routes, []);
    assert.deepEqual(accepted, []);
    assert.equal(document.querySelector('a[href="/auth?returnTo=%2Fbids"]').textContent, "Google 로그인 다시 시작");
    assert.equal(document.body.textContent.includes("다시 확인하기"), false);
  } finally { await act(async () => root.unmount()); }
});

test("callback recovery preserves the invitation handoff and sanitizes external destinations", async () => {
  const { root } = setup();
  try {
    await render(root, undefined, "/auth/company/invitations");
    assert.ok(document.querySelector('a[href="/auth?returnTo=%2Fauth%2Fcompany%2Finvitations"]'));
    await render(root, undefined, "//other.example/path");
    assert.ok(document.querySelector('a[href="/auth?returnTo=%2Fbids"]'));
  } finally { await act(async () => root.unmount()); }
});
