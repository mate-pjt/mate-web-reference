import assert from "node:assert/strict";
import path from "node:path";
import { createRequire } from "node:module";
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { JSDOM } from "jsdom";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { createServer } from "vite";

const port = process.env.MATE_NOTIFICATION_E2E_PORT;
// Opt-in only: this test uses the disposable server started by the Backend browser E2E test.
test("real provider receives PostgreSQL deletion signals through STOMP and resyncs actual REST and alarm component", { skip: !port, timeout: 60000 }, async () => {
  const project = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
  const originalBase = process.env.NEXT_PUBLIC_MATE_API_BASE_URL;
  process.env.NEXT_PUBLIC_MATE_API_BASE_URL = `http://localhost:${port}`;
  const dom = new JSDOM("<!doctype html><div id='root'></div>", { url: "https://local.mate-bid.com:3000/alarms" });
  const descriptors = new Map();
  let connected = 0, signals = 0;
  const require = createRequire(import.meta.url);
  const ActualWebSocket = createRequire(require.resolve("jsdom"))("ws");
  class TestBrowserWebSocket extends ActualWebSocket {
    constructor(url, protocols) {
      super(url, protocols, { origin: "https://local.mate-bid.com:3000" });
      this.addEventListener("message", event => {
        const frame = String(event.data);
        if (frame.startsWith("CONNECTED")) connected += 1;
        if (frame.startsWith("MESSAGE") && frame.includes("NOTIFICATION_CHANGED")) signals += 1;
      });
    }
  }
  const install = (key, value) => { descriptors.set(key, Object.getOwnPropertyDescriptor(globalThis, key)); Object.defineProperty(globalThis, key, { configurable: true, writable: true, value }); };
  install("window", dom.window); install("document", dom.window.document); install("HTMLElement", dom.window.HTMLElement);
  install("MouseEvent", dom.window.MouseEvent); install("WebSocket", TestBrowserWebSocket); install("IS_REACT_ACT_ENVIRONMENT", true);
  const authentication = { accessToken: "mat254-browser-e2e", account: { id: 42, email: "notification-e2e@example.invalid" } };
  install("__MATE_NOTIFICATION_LOCAL_AUTH__", { status: "authenticated", authentication, refreshAuthentication: async () => authentication });
  const virtual = {
    "next/navigation": `export function usePathname(){return "/alarms";} export function useRouter(){return {push(){}};}`,
    "@/features/auth/session/auth-session-provider": `export function useAuthSession(){return globalThis.__MATE_NOTIFICATION_LOCAL_AUTH__;}`,
    "next/image": `import React from "react"; export default function Image({src,alt="",priority,...props}){return React.createElement("img",{src,alt,...props});}`,
    "next/link": `import React from "react"; export default function Link({href,children,...props}){return React.createElement("a",{href,...props},children);}`,
  };
  const vite = await createServer({ root: project, appType: "custom", logLevel: "silent", resolve: { alias: [
    ...Object.keys(virtual).map(source => ({ find: source, replacement: `virtual:notification-local:${source}` })), { find: "@", replacement: path.join(project, "src") },
  ] }, server: { middlewareMode: true }, plugins: [{ name: "notification-local-auth", enforce: "pre", resolveId(source) { return source.startsWith("virtual:notification-local:") ? `\0notification-local:${source.slice("virtual:notification-local:".length)}` : null; }, load(id) { return id.startsWith("\0notification-local:") ? virtual[id.slice("\0notification-local:".length)] : null; } }] });
  // Keep mock identifiers simple and explicit; no production provider or transport is overridden.
  const root = createRoot(document.getElementById("root"));
  const nativeFetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (url, init) => {
    const parsed = new URL(url);
    assert.equal(parsed.origin, `http://localhost:${port}`);
    const response = await nativeFetch(url, init);
    requests.push({ method: init?.method ?? "GET", path: parsed.pathname + parsed.search, status: response.status });
    return response;
  };
  let complete = false;
  try {
    const { NotificationRealtimeProvider, useNotificationRealtime } = await vite.ssrLoadModule("/src/features/notifications/notification-realtime-provider.tsx");
    const { AlarmPageClient } = await vite.ssrLoadModule("/src/components/alarms/alarm-page-client.tsx");
    const { deleteMyNotifications } = await vite.ssrLoadModule("/src/data/notifications/client.ts");
    function Count() { const value = useNotificationRealtime(); return React.createElement("output", { id: "unread-proof" }, String(value.unreadCount)); }
    const unread = () => document.getElementById("unread-proof")?.textContent;
    const rows = () => document.querySelectorAll('ul[aria-label="받은 소식"] > li').length;
    async function waitFor(condition, label) {
      const deadline = Date.now() + 20000;
      while (!condition() && Date.now() < deadline) await act(async () => { await new Promise(resolve => setTimeout(resolve, 20)); });
      assert.ok(condition(), `${label}; connected=${connected}, signals=${signals}, unread=${unread()}, rows=${rows()}`);
    }
    await act(async () => { root.render(React.createElement(NotificationRealtimeProvider, null, React.createElement(Count), React.createElement(AlarmPageClient))); });
    await waitFor(() => connected > 0 && unread() === "30" && rows() === 20, "initial actual provider/REST/STOMP ready");
    const result = await deleteMyNotifications(authentication.accessToken, { scope: "SELECTED", notificationIds: [1,2] });
    assert.equal(result.deletedCount, 2); assert.equal(result.unreadCount, 28);
    // This deletion is external to the component. Only the real STOMP signal initiates its resync.
    await waitFor(() => signals >= 1 && unread() === "28" && rows() === 20 && /합성 알림 #3$/.test(document.querySelector('ul[aria-label="받은 소식"] > li')?.textContent ?? ""), "external deletion signal resync");
    assert.match(document.querySelector('ul[aria-label="받은 소식"] > li').textContent, /합성 알림 #3$/);
    async function click(text) { await act(async () => { [...document.querySelectorAll("button")].find(button => button.textContent === text).click(); }); }
    await click("편집"); await click("전체선택"); await click("삭제");
    await waitFor(() => signals >= 2 && unread() === "0" && rows() === 0 && document.body.textContent.includes("아직 소식이 오지 않았어요"), "ALL deletion real provider/REST/STOMP converges");
    assert.match(document.body.textContent, /아직 소식이 오지 않았어요/);
    await writeFile(path.join(project, "work/notification-deletion-2026-10-22/realtime-local-proof.json"), JSON.stringify({ realProvider: true, realStompClient: true, realWebSocket: true, realPostgres: true, authenticationPrincipal: "synthetic", connected, signals, unread: [30,28,0], selectedDeleted: 2, allRemaining: 43, requests }, null, 2));
    complete = true;
  } finally {
    await act(async () => root.unmount());
    globalThis.fetch = nativeFetch;
    await vite.close(); dom.window.close();
    if (originalBase === undefined) delete process.env.NEXT_PUBLIC_MATE_API_BASE_URL; else process.env.NEXT_PUBLIC_MATE_API_BASE_URL = originalBase;
    for (const [key, descriptor] of descriptors) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key]; }
    await writeFile("/private/tmp/mat254-notification-browser-done", complete ? "realtime-local-PASS" : "realtime-local-FAIL");
  }
});
