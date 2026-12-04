import assert from "node:assert/strict";
import test, { before, after } from "node:test";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { createServer } from "vite";

let dom, vite, Complete, Session;
before(async () => {
  dom = new JSDOM("<div id='root'></div>", { url: "http://localhost/auth/company/register/business-number" });
  Object.defineProperties(globalThis, {
    window: { configurable: true, value: dom.window }, document: { configurable: true, value: dom.window.document },
    HTMLElement: { configurable: true, value: dom.window.HTMLElement },
    IS_REACT_ACT_ENVIRONMENT: { configurable: true, writable: true, value: true },
  });
  const project = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
  const virtual = {
    "next/navigation": 'export function useSearchParams() { return new URLSearchParams(window.location.search); }',
    "@/lib/fixture-aware-router": 'const router = { replace: path => globalThis.__registrationNavigation.push(path) }; export function useRouter() { return router; }',
    "@/components/ui/toast": 'export function showToast(message, options) { globalThis.__registrationToasts.push({ message, options }); }',
    "@/components/ui/figma-image": 'import React from "react"; export default function Image({ unoptimized, ...props }) { return React.createElement("img", props); }',
    "next/link": 'import React from "react"; export default function Link(props) { return React.createElement("a", props); }',
    "@/features/auth/session/auth-session-provider": `
      import React, { createContext, useContext, useState } from "react";
      const Context = createContext(null);
      export function Session({ initial, refresh, children }) {
        const [authentication, setAuthentication] = useState(initial);
        return React.createElement(Context.Provider, { value: {
          authentication,
          refreshAuthentication: async () => { const next = await refresh(); setAuthentication(next); return next; },
        } }, children);
      }
      export function useAuthSession() { return useContext(Context); }
    `,
  };
  vite = await createServer({ root: project, appType: "custom", logLevel: "silent",
    resolve: { alias: [...Object.keys(virtual).map(key => ({ find: key, replacement: `virtual:registration-finish:${key}` })), { find: "@", replacement: path.join(project, "src") }] },
    server: { middlewareMode: true }, plugins: [{ name: "registration-finish-test", enforce: "pre",
      resolveId(id) { return id.startsWith("virtual:registration-finish:") ? `\0${id}` : null; },
      load(id) { return id.startsWith("\0virtual:registration-finish:") ? virtual[id.slice("\0virtual:registration-finish:".length)] : null; },
    }],
  });
  Complete = (await vite.ssrLoadModule("/src/features/company-onboarding/company-registration-complete.tsx")).CompanyRegistrationComplete;
  Session = (await vite.ssrLoadModule("virtual:registration-finish:@/features/auth/session/auth-session-provider")).Session;
});
after(async () => { await vite?.close(); dom?.window.close(); });

const authentication = { accessToken: "test-token", companyContext: { companyId: 77, role: "ADMIN" } };
const draft = { amountKrw: "200", assessmentYear: null, representativeLicense: false, primaryIndustryCode: "4991", certifications: {} };
const tick = () => new Promise(resolve => setTimeout(resolve, 20));
const ok = data => Response.json({ isSuccess: true, data });
function prepare(entry = "") {
  dom.reconfigure({ url: `http://localhost/auth/company/register/business-number${entry}` });
  globalThis.__registrationNavigation = []; globalThis.__registrationToasts = [];
  document.getElementById("root").replaceChildren();
  return createRoot(document.getElementById("root"));
}
function element(props, initial = authentication, refresh = async () => authentication) {
  return React.createElement(React.StrictMode, null, React.createElement(Session, { initial, refresh }, React.createElement(Complete, { companyId: 77, companyName: "테스트 회사", draft: null, ...props })));
}

test("signup navigation waits for all manual writes, stays on failure, and runs once after retry", async t => {
  const root = prepare(); const methods = []; let resolveRead; let reads = 0;
  t.mock.method(globalThis, "fetch", async (url, init = {}) => {
    methods.push(init.method ?? "GET");
    if (String(url).endsWith("construction-capability-assessments")) {
      reads++;
      if (reads === 1) return new Promise(resolve => { resolveRead = resolve; });
      return ok({ representativeAssessmentId: "a", industries: [{ industryId: 1, industryCode: "4991", assessments: [{ assessmentId: "a", amountKrw: "100", assessmentYear: null, representativeLicense: false, version: 1 }] }] });
    }
    if (String(url).endsWith("/a")) return ok({});
    if (String(url).endsWith("public-certifications")) return ok({ items: [] });
    throw Error("Unexpected request");
  });
  try {
    await act(async () => { root.render(element({ draft })); });
    await act(tick);
    assert.equal(reads, 1);
    assert.deepEqual(globalThis.__registrationNavigation, []);
    assert.deepEqual(globalThis.__registrationToasts, []);
    await act(async () => resolveRead(Response.json({ isSuccess: false }, { status: 503 })));
    assert.deepEqual(globalThis.__registrationNavigation, []);
    await act(async () => [...document.querySelectorAll("button")].find(b => b.textContent.includes("저장 재시도")).click());
    await act(tick);
    assert.deepEqual(globalThis.__registrationNavigation, ["/bids"]);
    assert.equal(globalThis.__registrationToasts.length, 1);
    assert.equal(globalThis.__registrationToasts[0].message, "반가워요! 꼭 필요한 맞춤공고만 모아서 준비했어요.");
    assert.equal(globalThis.__registrationToasts[0].options.bottomOffset, 44);
    assert.equal(methods.filter(method => method === "POST").length, 0);
    assert.equal(methods.filter(method => method === "PATCH").length, 1);
  } finally { await act(async () => root.unmount()); }
});

test("My registration keeps its completion button without redirecting to bids", async () => {
  const root = prepare("?entry=my");
  try {
    await act(async () => root.render(element({})));
    assert.match(document.body.textContent, /회사 등록을 성공적으로 완료했어요/);
    assert.equal(document.querySelector('a[href="/my"]').textContent, "마이페이지로 돌아가기");
    assert.deepEqual(globalThis.__registrationNavigation, []);
    assert.deepEqual(globalThis.__registrationToasts, []);
  } finally { await act(async () => root.unmount()); }
});

test("stale authentication blocks completion; failed refresh retains a retry without registering again", async t => {
  const root = prepare(); let calls = 0; let requests = 0;
  t.mock.method(globalThis, "fetch", async () => { requests++; throw Error("Unexpected request"); });
  const refresh = async () => { calls++; if (calls === 1) throw Error("offline"); return authentication; };
  try {
    await act(async () => root.render(element({}, { ...authentication, companyContext: null }, refresh)));
    assert.deepEqual(globalThis.__registrationNavigation, []);
    await act(async () => document.querySelector("button").click());
    assert.match(document.querySelector('[role="alert"]').textContent, /갱신하지 못했어요/);
    assert.deepEqual(globalThis.__registrationToasts, []);
    await act(async () => document.querySelector("button").click());
    assert.deepEqual(globalThis.__registrationNavigation, ["/bids"]);
    assert.equal(globalThis.__registrationToasts.length, 1);
    assert.equal(calls, 2); assert.equal(requests, 0);
  } finally { await act(async () => root.unmount()); }
});

test("the original registration refresh must finish before navigation", async () => {
  const root = prepare();
  try {
    await act(async () => root.render(element({ sessionRefreshing: true })));
    assert.deepEqual(globalThis.__registrationNavigation, []);
    assert.equal(document.querySelector("button"), null);
    await act(async () => root.render(element({ sessionRefreshing: false })));
    assert.deepEqual(globalThis.__registrationNavigation, ["/bids"]);
    assert.equal(globalThis.__registrationToasts.length, 1);
  } finally { await act(async () => root.unmount()); }
});
