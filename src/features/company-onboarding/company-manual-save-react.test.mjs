import assert from "node:assert/strict";
import test, { before, after } from "node:test";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { createServer } from "vite";

let dom, vite, Save, Entry, IndustrySelection;
before(async () => {
  dom = new JSDOM("<div id='root'></div>", { url: "http://localhost/auth/company/register" });
  Object.defineProperties(globalThis, { window: { configurable: true, value: dom.window }, document: { configurable: true, value: dom.window.document }, HTMLElement: { configurable: true, value: dom.window.HTMLElement }, IS_REACT_ACT_ENVIRONMENT: { configurable: true, writable: true, value: true } });
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
  const virtual = {
    "@/features/auth/session/auth-session-provider": 'export function useAuthSession() { return { authentication: { accessToken: "test-token" } }; }',
    "@/components/ui/figma-image": 'import React from "react"; export default function Image({ alt, src }) { return React.createElement("img", { alt, src }); }',
    "next/link": 'import React from "react"; export default function Link(p) { return React.createElement("a", p); }',
  };
  vite = await createServer({ root, appType: "custom", logLevel: "silent", resolve: { alias: [...Object.keys(virtual).map(key => ({ find: key, replacement: `virtual:manual-save:${key}` })), { find: "@", replacement: path.join(root, "src") }] }, server: { middlewareMode: true }, plugins: [{ name: "manual-save-test", enforce: "pre", resolveId(id) { return id.startsWith("virtual:manual-save:") ? `\0${id}` : null; }, load(id) { return id.startsWith("\0virtual:manual-save:") ? virtual[id.slice("\0virtual:manual-save:".length)] : null; } }] });
  Save = (await vite.ssrLoadModule("/src/features/company-onboarding/company-manual-performance.tsx")).RegistrationManualSave;
  Entry = (await vite.ssrLoadModule("/src/features/company-onboarding/company-manual-performance.tsx")).ManualPerformanceEntry;
  IndustrySelection = (await vite.ssrLoadModule("/src/features/company-onboarding/company-primary-industry-selection.tsx")).CompanyPrimaryIndustrySelection;
});
after(async () => { await vite?.close(); dom?.window.close(); });

test("new capability cannot continue with an industry missing its backend ID", async () => {
  const container = document.getElementById("root"); const root = createRoot(container);
  try {
    await act(async () => root.render(React.createElement(IndustrySelection, { accessToken: "test", selected: { code: "4991", name: "지붕판금" }, requireIndustryId: true, onBack() {}, onConfirm() {} })));
    const next = [...container.querySelectorAll("button")].find(button => button.textContent === "다음");
    assert.equal(next.disabled, true); assert.match(container.textContent, /식별정보를 확인하지 못했어요/);
  } finally { await act(async () => root.unmount()); }
});

test("certification can be edited and submitted without a capability amount", async () => {
  const container = document.getElementById("root"); const root = createRoot(container); const submitted = [];
  const profile = { primaryIndustry: null, capability: { amountKrw: null, assessmentYear: null, representativeLicenseStatus: "UNKNOWN" }, certifications: { WOMEN_OWNED: { status: "UNKNOWN" }, DISABLED_OWNED: { status: "UNKNOWN" }, SOCIAL_ENTERPRISE: { status: "UNKNOWN" } } };
  try {
    await act(async () => root.render(React.createElement(Entry, { profile, initial: null, onBack() {}, onConfirm: draft => submitted.push(draft) })));
    const input = container.querySelector('[aria-label="시공능력평가액"]');
    assert.equal(input.value, ""); assert.equal(input.required, false); assert.equal(container.querySelector('button[type="submit"]').disabled, false);
    const field = [...container.querySelectorAll("fieldset")].find(item => item.querySelector("legend")?.textContent.includes("여성기업"));
    await act(async () => field.querySelector("button").click());
    await act(async () => container.querySelector("form").dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true })));
    assert.equal(submitted[0].amountKrw, ""); assert.equal(submitted[0].certifications.WOMEN_OWNED, true);
    assert.equal(submitted[0].certifications.DISABLED_OWNED, null);
  } finally { await act(async () => root.unmount()); }
});

test("manual input accepts zero without an existing capability and preserves unknown report facts", async () => {
  const container = document.getElementById("root");
  const root = createRoot(container);
  const submitted = [];
  const profile = { primaryIndustry: null, capability: { amountKrw: null, assessmentYear: null, representativeLicenseStatus: "UNKNOWN" }, certifications: { WOMEN_OWNED: { status: "UNKNOWN" }, DISABLED_OWNED: { status: "NO" }, SOCIAL_ENTERPRISE: { status: "YES" } } };
  try {
    await act(async () => root.render(React.createElement(Entry, { profile, initial: { amountKrw: "0", assessmentYear: null, representativeLicense: null, primaryIndustryCode: null, certifications: { WOMEN_OWNED: null, DISABLED_OWNED: false, SOCIAL_ENTERPRISE: true } }, onBack() {}, onConfirm: draft => submitted.push(draft) })));
    const input = container.querySelector('[aria-label="시공능력평가액"]');
    assert.equal(input.disabled, false); assert.equal(input.value, "0");
    assert.equal(container.querySelector('button[type="submit"]').disabled, false);
    await act(async () => container.querySelector("form").dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true })));
    assert.equal(submitted[0].amountKrw, "0");
    assert.deepEqual(submitted[0].certifications, { WOMEN_OWNED: null, DISABLED_OWNED: false, SOCIAL_ENTERPRISE: true });
    assert.equal(submitted[0].representativeLicense, null);
  } finally { await act(async () => root.unmount()); }
});

test("report values initialize the manual draft without losing 20-digit precision", async () => {
  const container = document.getElementById("root"); const root = createRoot(container); const submitted = [];
  const profile = { primaryIndustry: { code: "4991", name: "지붕판금" }, capability: { amountKrw: "99999999999999999999", assessmentYear: 2025, representativeLicenseStatus: "YES" }, certifications: { WOMEN_OWNED: { status: "YES" }, DISABLED_OWNED: { status: "NO" }, SOCIAL_ENTERPRISE: { status: "UNKNOWN" } } };
  try {
    await act(async () => root.render(React.createElement(Entry, { profile, initial: null, onBack() {}, onConfirm: draft => submitted.push(draft) })));
    assert.equal(container.querySelector('[aria-label="시공능력평가액"]').value, "99999999999999999999");
    await act(async () => container.querySelector("form").dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true })));
    assert.deepEqual(submitted[0], { amountKrw: "99999999999999999999", assessmentYear: 2025, representativeLicense: true, primaryIndustryCode: "4991", certifications: { WOMEN_OWNED: true, DISABLED_OWNED: false, SOCIAL_ENTERPRISE: null } });
  } finally { await act(async () => root.unmount()); }
});

test("completion navigation waits for manual edits and retry only resumes those edits", async t => {
  let resolveFirst;
  let attempts = 0;
  const paths = [];
  const ready = () => Response.json({ isSuccess: true, data: { representativeAssessmentId: "a", industries: [{ industryId: 1, industryCode: "4991", assessments: [{ assessmentId: "a", amountKrw: "100", assessmentYear: null, representativeLicense: false, version: 1 }] }] } });
  t.mock.method(globalThis, "fetch", async (url, init = {}) => {
    paths.push([new URL(url).pathname, init.method ?? "GET"]);
    if (String(url).endsWith("construction-capability-assessments")) { attempts++; if (attempts === 1) return new Promise(resolve => { resolveFirst = resolve; }); return ready(); }
    if (String(url).endsWith("/a")) return Response.json({ isSuccess: true, data: {} });
    if (String(url).endsWith("public-certifications")) return Response.json({ isSuccess: true, data: { items: [] } });
    throw new Error("Unexpected request");
  });
  const container = document.getElementById("root");
  const root = createRoot(container);
  const draft = { amountKrw: "200", assessmentYear: null, representativeLicense: false, primaryIndustryCode: "4991", certifications: {} };
  await act(async () => { root.render(React.createElement(React.StrictMode, null, React.createElement(Save, { companyId: 1, draft }, React.createElement("a", { href: "/bids", "data-completion": true }, "계속")))); });
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 20)); });
  assert.equal(container.querySelector("[data-completion]"), null);
  assert.equal(attempts, 1, "StrictMode effect probe must not start duplicate writes");
  await act(async () => { resolveFirst(Response.json({ isSuccess: false }, { status: 503 })); });
  assert.equal(container.querySelector("[data-completion]"), null);
  const retry = [...container.querySelectorAll("button")].find(b => b.textContent.includes("재시도"));
  assert.ok(retry);
  await act(async () => { retry.click(); });
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 20)); });
  assert.ok(container.querySelector("[data-completion]"));
  assert.match(container.textContent, /저장했어요/);
  assert.equal(paths.filter(([, method]) => method === "POST").length, 0);
  await act(async () => root.unmount());
});
