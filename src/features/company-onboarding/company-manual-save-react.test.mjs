import assert from "node:assert/strict";
import test, { before, after } from "node:test";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import React, { act } from "react";
import { createServer } from "vite";

let dom, vite, createRoot, Save, Entry, Summary, IndustrySelection;
before(async () => {
  dom = new JSDOM("<div id='root'></div>", { url: "http://localhost/auth/company/register" });
  Object.defineProperties(globalThis, { window: { configurable: true, value: dom.window }, document: { configurable: true, value: dom.window.document }, HTMLElement: { configurable: true, value: dom.window.HTMLElement }, IS_REACT_ACT_ENVIRONMENT: { configurable: true, writable: true, value: true } });
  ({ createRoot } = await import("react-dom/client"));
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
  const virtual = {
    "@/features/auth/session/auth-session-provider": 'export function useAuthSession() { return { authentication: { accessToken: "test-token" } }; }',
    "@/components/ui/figma-image": 'import React from "react"; export default function Image({ alt, src }) { return React.createElement("img", { alt, src }); }',
    "next/link": 'import React from "react"; export default function Link(p) { return React.createElement("a", p); }',
  };
  vite = await createServer({ root, appType: "custom", logLevel: "silent", resolve: { alias: [...Object.keys(virtual).map(key => ({ find: key, replacement: `virtual:manual-save:${key}` })), { find: "@", replacement: path.join(root, "src") }] }, server: { middlewareMode: true }, plugins: [{ name: "manual-save-test", enforce: "pre", resolveId(id) { return id.startsWith("virtual:manual-save:") ? `\0${id}` : null; }, load(id) { return id.startsWith("\0virtual:manual-save:") ? virtual[id.slice("\0virtual:manual-save:".length)] : null; } }] });
  Save = (await vite.ssrLoadModule("/src/features/company-onboarding/company-manual-performance.tsx")).RegistrationManualSave;
  Entry = (await vite.ssrLoadModule("/src/features/company-onboarding/company-manual-performance.tsx")).ManualPerformanceEntry;
  Summary = (await vite.ssrLoadModule("/src/features/company-onboarding/company-public-profile-confirmation.tsx")).CompanyPublicProfileConfirmation;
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

function button(label) {
  return [...document.querySelectorAll("button")].find(element => element.textContent === label);
}
const next = () => document.querySelector('button[type="submit"]');
const input = () => document.querySelector('[aria-label="시공능력평가액"]');
async function click(...steps) {
  for (const step of steps) {
    const target = typeof step === "string" ? button(step) : step();
    await act(async () => target.click());
  }
}
async function fillAmount(value) {
  const element = input();
  await act(async () => {
    Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, "value").set.call(element, value);
    element.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
  });
}
const emptyProfile = {
  primaryIndustry: null,
  capability: { amountKrw: null, assessmentYear: null, representativeLicenseStatus: "UNKNOWN" },
  certifications: { WOMEN_OWNED: { status: "UNKNOWN" }, DISABLED_OWNED: { status: "UNKNOWN" }, SOCIAL_ENTERPRISE: { status: "UNKNOWN" } },
};

test("빈칸과 00은 진행을 막고 모름은 표시용 0원과 구분해 면허와 인증만 전달한다", async () => {
  const root = createRoot(document.getElementById("root"));
  const submitted = [];
  try {
    await act(async () => root.render(React.createElement(Entry, { profile: emptyProfile, initial: null, onBack() {}, onConfirm: draft => submitted.push(draft) })));
    assert.equal(input().value, "");
    assert.equal(next().disabled, true);
    assert.match(document.body.textContent, /숫자만 입력하면 돼요/);
    await fillAmount("00");
    assert.equal(next().disabled, true);
    assert.match(document.body.textContent, /시공능력평가액을 입력해 주세요/);
    await click("잘 모르겠어요!");
    assert.equal(input().value, "0");
    assert.equal(input().disabled, true);
    assert.match(document.body.textContent, /나중에 입력할게요/);
    await click(next);
    assert.equal(next().disabled, true);
    await click("아니요, 없어요", next);
    assert.equal(next().disabled, true);
    await click("여성기업", next);
    assert.equal(submitted[0].amountKrw, "");
    assert.equal(submitted[0].representativeLicense, false);
    assert.equal(submitted[0].certifications.WOMEN_OWNED, true);
    assert.equal(submitted[0].certifications.DISABLED_OWNED, null);
  } finally { await act(async () => root.unmount()); }
});

test("빠른 입력을 누적하고 이전 단계 복귀와 기업 유형 다중 선택 및 해당 없음 전환을 유지한다", async () => {
  const root = createRoot(document.getElementById("root"));
  const submitted = [];
  try {
    await act(async () => root.render(React.createElement(Entry, { profile: emptyProfile, initial: null, onBack() {}, onConfirm: draft => submitted.push(draft) })));
    await fillAmount("2,360,000,000원");
    await click("+1천 만원", "+1억 원", "+10억 원");
    assert.equal(input().value, "3,470,000,000");
    assert.match(document.body.textContent, /34억 7천 만원/);
    await click("잘 모르겠어요!", "잘 모르겠어요!");
    assert.equal(input().value, "3,470,000,000");
    await click(next, "네, 있어요", next, "여성기업", "사회적기업", "뒤로가기");
    assert.equal(button("네, 있어요").getAttribute("aria-pressed"), "true");
    await click("뒤로가기");
    assert.equal(input().value, "3,470,000,000");
    await click(next, next);
    for (const label of ["여성기업", "사회적기업"]) assert.equal(button(label).getAttribute("aria-pressed"), "true");
    await click("해당 없어요");
    for (const label of ["여성기업", "사회적기업"]) assert.equal(button(label).getAttribute("aria-pressed"), "false");
    await click("장애인기업");
    assert.equal(button("해당 없어요").getAttribute("aria-pressed"), "false");
    assert.deepEqual(submitted, []);
    await click(next);
    assert.equal(submitted[0].amountKrw, "3470000000");
    assert.deepEqual(submitted[0].certifications, { WOMEN_OWNED: false, DISABLED_OWNED: true, SOCIAL_ENTERPRISE: false });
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
    await click(next, "아니요, 없어요", next, next);
    assert.equal(submitted[0].amountKrw, "0");
    assert.deepEqual(submitted[0].certifications, { WOMEN_OWNED: null, DISABLED_OWNED: false, SOCIAL_ENTERPRISE: true });
    assert.equal(submitted[0].representativeLicense, false);
  } finally { await act(async () => root.unmount()); }
});

test("report values initialize the manual draft without losing 20-digit precision", async () => {
  const container = document.getElementById("root"); const root = createRoot(container); const submitted = [];
  const profile = { primaryIndustry: { code: "4991", name: "지붕판금" }, capability: { amountKrw: "99999999999999999999", assessmentYear: 2025, representativeLicenseStatus: "YES" }, certifications: { WOMEN_OWNED: { status: "YES" }, DISABLED_OWNED: { status: "NO" }, SOCIAL_ENTERPRISE: { status: "UNKNOWN" } } };
  try {
    await act(async () => root.render(React.createElement(Entry, { profile, initial: null, onBack() {}, onConfirm: draft => submitted.push(draft) })));
    assert.equal(container.querySelector('[aria-label="시공능력평가액"]').value, "99,999,999,999,999,999,999");
    assert.equal(button("+1천 만원").disabled, true);
    await click(next, next, next);
    assert.deepEqual(submitted[0], { amountKrw: "99999999999999999999", assessmentYear: 2025, representativeLicense: true, primaryIndustryCode: "4991", certifications: { WOMEN_OWNED: true, DISABLED_OWNED: false, SOCIAL_ENTERPRISE: null } });
  } finally { await act(async () => root.unmount()); }
});

test("조회된 기업 유형이 모두 NO인 경우만 처음부터 해당 없음으로 진행할 수 있다", async () => {
  const root = createRoot(document.getElementById("root"));
  try {
    for (const status of ["NO", "UNKNOWN"]) {
      const certifications = { WOMEN_OWNED: { status: "NO" }, DISABLED_OWNED: { status: "NO" }, SOCIAL_ENTERPRISE: { status } };
      await act(async () => root.render(React.createElement(Entry, {
        key: status, profile: { ...emptyProfile, certifications }, initial: null, initialStep: "certifications", onBack() {}, onConfirm() {},
      })));
      assert.equal(button("해당 없어요").getAttribute("aria-pressed"), String(status === "NO"));
      assert.equal(next().disabled, status !== "NO");
    }
  } finally { await act(async () => root.unmount()); }
});

test("서류함 조회 실패 뒤 면허에서 돌아가면 직접 입력한 금액이 조회 금액으로 남지 않는다", async () => {
  const { FigmaPerformance } = await vite.ssrLoadModule("/src/features/reference-preview/figma-performance.tsx");
  const root = createRoot(document.getElementById("root"));
  const render = manual => root.render(React.createElement(FigmaPerformance, {
    frameId: "4052:69649", manual, draft: null, onBack: () => render(false), onEdit: () => render(true), onRetry() {},
  }));
  try {
    await act(async () => render(true));
    await click("뒤로가기");
    assert.equal(input().value, "3,470,000,000");
    await click("뒤로가기");
    assert.ok(button("다시 올리기"));
    assert.deepEqual([...document.querySelectorAll("dl")].map(card => card.querySelector("dd").textContent), ["-", "-", "-", "-", "-"]);
    await click("직접 입력하기");
    assert.equal(input().value, "");
  } finally { await act(async () => root.unmount()); }
});

test("직접 입력 요약은 면허와 인증을 표시하고 금액 모름을 0원으로 오인하지 않는다", async () => {
  const root = createRoot(document.getElementById("root"));
  const draft = {
    amountKrw: "", assessmentYear: 2025, representativeLicense: true, primaryIndustryCode: null,
    certifications: { WOMEN_OWNED: true, DISABLED_OWNED: false, SOCIAL_ENTERPRISE: null },
  };
  let edited = false;
  let confirmed = false;
  const show = (value, profile = emptyProfile) => act(async () => root.render(React.createElement(Summary, {
    profile, draft: value, onBack() {}, onEdit() { edited = true; }, onConfirm() { confirmed = true; },
  })));
  const values = () => [...document.querySelectorAll("dl > dd:first-of-type")].map(element => element.textContent);
  try {
    await show(draft);
    assert.deepEqual(values(), ["-", "보유", "해당", "해당 없음", "-"]);
    await show(draft, {
      ...emptyProfile, capability: { ...emptyProfile.capability, amountKrw: 3470000000, assessmentYear: 2024, source: "G2B_REPORT", sourceSnapshotDate: "2024-07-31" },
    });
    assert.deepEqual(values().slice(0, 2), ["34.7억 원", "보유"]);
    const amount = document.querySelector("dl dd");
    assert.deepEqual([...amount.childNodes].map(part => part.textContent), ["34.7", "억 원"]);
    assert.ok(amount.lastElementChild.classList.contains("ml-0.5"));
    assert.equal(document.querySelector("dl dt").textContent, "24년 시공능력평가액");
    assert.equal(document.querySelector("dl").title, "조달청 공개자료 · 2024-07-31");
    await click("직접 입력하기");
    assert.equal(edited, true);
    assert.equal(confirmed, false);
    await show({ ...draft, amountKrw: "3470000000", representativeLicense: false });
    assert.deepEqual(values().slice(0, 2), ["34.7억 원", "미보유"]);
    await click("다음");
    assert.equal(confirmed, true);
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
