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
const COMPANY = {
  companyId: 77,
  companyName: "파인엠이에스",
  businessNumber: "3058178663",
  baseAddress: "대전광역시 대덕구",
  verificationStatus: "VERIFIED",
};

let dom;
let vite;
let ApplicationClient;

const virtualModules = {
  "@/lib/fixture-aware-router": `export function useRouter() { return { replace: path => globalThis.__membershipCancelNavigation.push(path) }; }`,
  "@/components/ui/toast": `export function showToast(message) { globalThis.__membershipCancelToasts.push(message); }`,
  "@/components/ui/figma-page": `
    import React from "react";
    export function FigmaToast({ children }) { return React.createElement("div", { role: "status" }, children); }
  `,
  "@/components/ui/figma-image": `
    import React from "react";
    export default function Image({ unoptimized, loading, ...props }) { return React.createElement("img", props); }
  `,
  "@/components/ui/fixture-link": `
    import React from "react";
    export default function Link({ children, href, ...props }) { return React.createElement("a", { href, ...props }, children); }
  `,
  "next/link": `
    import React from "react";
    export default function Link({ children, href, ...props }) {
      return React.createElement("a", { href, ...props }, children);
    }
  `,
  "@/components/ui/button": `
    import React from "react";
    export function Button({ children, onClick, disabled, type = "button", ...props }) {
      return React.createElement("button", { onClick, disabled, type, ...props }, children);
    }
    export function ButtonLink({ children, href, ...props }) {
      return React.createElement("a", { href, ...props }, children);
    }
  `,
  "@/components/ui/input": `
    import React from "react";
    function Input({ onValueChange, value, clearable, ...props }) {
      return React.createElement("input", {
        ...props,
        value,
        onInput: (event) => onValueChange?.(event.currentTarget.value),
      });
    }
    export const SearchInput = Input;
    export const TextInput = Input;
  `,
  "@/components/ui/select": `
    import React from "react";
    export function Select({ ariaLabel, onValueChange, options, value }) {
      return React.createElement("select", {
        "aria-label": ariaLabel,
        value,
        onChange: (event) => onValueChange?.(event.currentTarget.value),
      }, [React.createElement("option", { key: "empty", value: "" }, "선택"), ...options.map((option) => React.createElement("option", { key: option.value, value: option.value }, option.label))]);
    }
  `,
  "@/components/ui/pagination": `
    import React from "react";
    export function Pagination() { return React.createElement("nav", null); }
  `,
  "@/features/auth/session/auth-session-provider": `
    export function useAuthSession() { return globalThis.__MATE_TEST_AUTH__; }
  `,
};

before(async () => {
  dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", {
    url: "http://localhost/auth/company/find",
  });
  Object.defineProperties(globalThis, {
    window: { configurable: true, value: dom.window },
    document: { configurable: true, value: dom.window.document },
    HTMLElement: { configurable: true, value: dom.window.HTMLElement },
    HTMLInputElement: { configurable: true, value: dom.window.HTMLInputElement },
    HTMLTextAreaElement: { configurable: true, value: dom.window.HTMLTextAreaElement },
    Event: { configurable: true, value: dom.window.Event },
    MouseEvent: { configurable: true, value: dom.window.MouseEvent },
    IS_REACT_ACT_ENVIRONMENT: { configurable: true, value: true, writable: true },
  });
  globalThis.__MATE_TEST_AUTH__ = {
    status: "authenticated",
    authentication: { accessToken: "mate-token", account: { id: 42 } },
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
      name: "mate-membership-application-mocks",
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

  ({ CompanyMembershipApplicationClient: ApplicationClient } = await vite.ssrLoadModule(
    "/src/features/company-onboarding/company-membership-application-client.tsx",
  ));
});

after(async () => {
  await vite?.close();
  dom?.window.close();
});

test("no current request flows through real search/context/create response and cancels with its version", async () => {
  resetDom();
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    const pathname = new URL(url).pathname;
    if (pathname === "/api/v1/company-membership-requests/me") {
      return failure(404, "COMPANY_MEMBERSHIP_REQUEST_NOT_FOUND");
    }
    if (pathname === "/api/v1/companies/search") {
      return success({ content: [COMPANY], page: 0, size: 5, totalElements: 1, totalPages: 1 });
    }
    if (pathname.endsWith("/membership-application-context")) {
      return success({
        accountName: "박상훈",
        googleVerifiedEmail: "shoon@example.com",
        company: COMPANY,
        positions: [{ positionId: 8, name: "사원" }],
        availability: "AVAILABLE",
      });
    }
    if (pathname === "/api/v1/company-membership-requests" && init.method === "POST") {
      return success(pendingRequest(), 201);
    }
    if (pathname === "/api/v1/company-membership-requests/101" && init.method === "DELETE") {
      return success({ ...pendingRequest(), status: "CANCELED", version: 5 });
    }
    throw new Error(`unexpected request ${pathname}`);
  };

  const root = createRoot(document.getElementById("root"));
  try {
    act(() => flushSync(() => root.render(
      React.createElement(ApplicationClient, { accessToken: "mate-token" }),
    )));
    await flushEffects();

    await setInput(document.querySelector("input[aria-label='회사명 또는 사업자등록번호']"), "파인엠");
    await click(button("조회하기"));
    assert.match(document.body.textContent, /파인엠이에스/);
    assert.equal(new URL(calls[1].url).searchParams.get("query"), "파인엠");

    await click(button("통합 요청"));
    assert.match(document.body.textContent, /Google확인 이메일/);
    assert.match(document.body.textContent, /shoon@example.com/);

    await click(button("대표자"));
    assert.doesNotMatch(document.body.textContent, /등록된 직급 선택/);
    await setTextArea(document.querySelector("textarea"), "공동 대표입니다.");
    await click(button("통합 요청하기"));

    const post = calls.find(({ init }) => init.method === "POST");
    assert.deepEqual(JSON.parse(post.init.body), {
      companyId: 77,
      representative: true,
      message: "공동 대표입니다.",
    });
    assert.match(document.body.textContent, /검토 중/);

    await click(button("통합 요청 취소하기"));
    const deleteCall = calls.find(({ init }) => init.method === "DELETE");
    assert.equal(new URL(deleteCall.url).searchParams.get("expectedVersion"), "4");
    assert.ok(document.querySelector("input[aria-label='회사명 또는 사업자등록번호']"));
  } finally {
    await act(async () => root.unmount());
    globalThis.fetch = originalFetch;
  }
});

test("current pending request is the initial source of truth and hides search", async () => {
  resetDom();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => success(pendingRequest());
  const root = createRoot(document.getElementById("root"));
  try {
    act(() => flushSync(() => root.render(
      React.createElement(ApplicationClient, { accessToken: "mate-token" }),
    )));
    await flushEffects();
    assert.match(document.body.textContent, /검토 중/);
    assert.equal(document.querySelector("input[aria-label='회사명 또는 사업자등록번호']"), null);
  } finally {
    await act(async () => root.unmount());
    globalThis.fetch = originalFetch;
  }
});

for (const [availability, message] of [
  ["ACTIVE_MEMBERSHIP_EXISTS", "이미 소속된 회사가 있어"],
  ["PENDING_INVITATION_EXISTS", "이 회사에서 보낸 초대가 있어요. 초대 이메일을 확인해 주세요."],
  ["UNKNOWN_FUTURE_STATUS", "현재는 소속 신청을 진행할 수 없어요."],
]) test(`Backend availability ${availability} blocks creation with an actionable explanation`, async () => {
  resetDom();
  const originalFetch = globalThis.fetch;
  let writes = 0;
  globalThis.fetch = async (url, init = {}) => {
    if (init.method && init.method !== "GET") writes += 1;
    const pathname = new URL(url).pathname;
    if (pathname === "/api/v1/company-membership-requests/me") {
      return failure(404, "CR001");
    }
    if (pathname === "/api/v1/companies/search") {
      return success({ content: [COMPANY], page: 0, size: 5, totalElements: 1, totalPages: 1 });
    }
    return success({
      accountName: "박상훈",
      googleVerifiedEmail: "shoon@example.com",
      company: COMPANY,
      positions: [],
      availability,
    });
  };
  const root = createRoot(document.getElementById("root"));
  try {
    act(() => flushSync(() => root.render(
      React.createElement(ApplicationClient, { accessToken: "mate-token" }),
    )));
    await flushEffects();
    await setInput(document.querySelector("input[aria-label='회사명 또는 사업자등록번호']"), "파인엠");
    await click(button("조회하기"));
    await click(button("통합 요청"));
    assert.ok(document.body.textContent.includes(message));
    assert.equal(writes, 0);
    assert.equal(document.querySelector("textarea"), null);
    await click(button("검색 결과로 돌아가기"));
    assert.ok(document.querySelector("input[aria-label='회사명 또는 사업자등록번호']"));
  } finally {
    await act(async () => root.unmount());
    globalThis.fetch = originalFetch;
  }
});

test("LEGACY company is distinguished from an unverified company in search results", async () => {
  resetDom();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const pathname = new URL(url).pathname;
    if (pathname === "/api/v1/company-membership-requests/me") {
      return failure(404, "CR001");
    }
    return success({
      content: [{ ...COMPANY, verificationStatus: "LEGACY" }],
      page: 0,
      size: 5,
      totalElements: 1,
      totalPages: 1,
    });
  };
  const root = createRoot(document.getElementById("root"));
  try {
    act(() => flushSync(() => root.render(
      React.createElement(ApplicationClient, { accessToken: "mate-token" }),
    )));
    await flushEffects();
    await setInput(document.querySelector("input[aria-label='회사명 또는 사업자등록번호']"), "파인엠");
    await click(button("조회하기"));
    assert.match(document.body.textContent, /기존 회사/);
    assert.doesNotMatch(document.body.textContent, /미인증/);
  } finally {
    await act(async () => root.unmount());
    globalThis.fetch = originalFetch;
  }
});

test("team application keeps new-position and existing-position commands separate", async () => {
  resetDom();
  const originalFetch = globalThis.fetch;
  let submitted;
  globalThis.fetch = async (url, init = {}) => {
    const pathname = new URL(url).pathname;
    if (pathname === "/api/v1/company-membership-requests/me") return failure(404, "CR001");
    if (pathname === "/api/v1/companies/search") return success({ content: [COMPANY], page: 0, size: 5, totalElements: 1, totalPages: 1 });
    if (pathname.endsWith("/membership-application-context")) return success({ accountName: "박상훈", googleVerifiedEmail: "shoon@example.com", company: COMPANY, positions: [{ positionId: 8, name: "사원" }], availability: "AVAILABLE" });
    if (init.method === "POST") { submitted = JSON.parse(init.body); return success({ ...pendingRequest(), requestedRepresentative: false, requestedPositionId: 8, requestedPositionName: "사원" }); }
    throw Error(`unexpected request ${pathname}`);
  };
  const root = createRoot(document.getElementById("root"));
  try {
    act(() => flushSync(() => root.render(React.createElement(ApplicationClient, { accessToken: "mate-token" }))));
    await flushEffects();
    assert.equal(button("조회하기").disabled, true);
    await setInput(document.querySelector("input[aria-label='회사명 또는 사업자등록번호']"), "파인엠");
    await click(button("조회하기"));
    await click(button("통합 요청"));
    assert.equal(button("통합 요청하기").disabled, true);
    await click(button("팀원"));
    assert.equal(button("통합 요청하기").disabled, true);
    await setInput(document.querySelector("input[aria-label='새 직급 이름']"), "개발팀장");
    assert.equal(button("통합 요청하기").disabled, false);
    const select = document.querySelector("select[aria-label='회사 직급']");
    await act(async () => { select.value = "8"; select.dispatchEvent(new dom.window.Event("change", { bubbles: true })); });
    assert.equal(document.querySelector("input[aria-label='새 직급 이름']"), null);
    assert.equal(document.querySelector("textarea").maxLength, 150);
    await click(button("통합 요청하기"));
    assert.deepEqual(submitted, { companyId: 77, representative: false, positionId: 8 });
  } finally { await act(async () => root.unmount()); globalThis.fetch = originalFetch; }
});

function pendingRequest() {
  return {
    requestId: 101,
    company: COMPANY,
    status: "PENDING",
    version: 4,
    requestedRepresentative: true,
    requestedPositionId: null,
    requestedPositionName: null,
    proposedPositionName: null,
    message: "공동 대표입니다.",
    rejectionReason: null,
    createdAt: "2026-08-26T12:00:00Z",
    updatedAt: "2026-08-26T12:00:00Z",
    completedAt: null,
  };
}

function success(data, status = 200) {
  return Response.json({ isSuccess: true, data }, { status });
}

function failure(status, code) {
  return Response.json({ isSuccess: false, code }, { status });
}

function button(label) {
  const found = [...document.querySelectorAll("button")]
    .find((candidate) => candidate.textContent.trim() === label);
  assert.ok(found, `button not found: ${label}`);
  return found;
}

async function click(element) {
  await act(async () => {
    element.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
    await tick();
  });
}

async function setInput(input, value) {
  assert.ok(input);
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
    setter.call(input, value);
    input.dispatchEvent(new window.Event("input", { bubbles: true }));
    await tick();
  });
}

async function setTextArea(input, value) {
  assert.ok(input);
  await act(async () => {
    const previous = input.value;
    const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value").set;
    setter.call(input, value);
    input._valueTracker?.setValue(previous);
    input.dispatchEvent(new window.Event("input", { bubbles: true }));
    input.dispatchEvent(new window.Event("change", { bubbles: true }));
    await tick();
  });
}

async function flushEffects() {
  await act(async () => {
    await tick();
    await tick();
  });
}

function tick() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function resetDom() {
  document.getElementById("root").replaceChildren();
}


for (const allowed of [true, false]) test(`My-page cancellation ${allowed ? "returns to My after success" : "stays pending on conflict without success toast"}`, async () => {
  resetDom(); dom.reconfigure({ url: "http://localhost/auth/company/find?entry=my" });
  globalThis.__membershipCancelNavigation = []; globalThis.__membershipCancelToasts = [];
  const originalFetch = globalThis.fetch, calls = [];
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: new URL(url), init });
    if (init.method === "DELETE") return allowed ? success({ ...pendingRequest(), status: "CANCELED", version: 5 }) : failure(409, "CR004");
    if (String(url).includes("membership-application-context")) return success({ accountName: "박상훈", googleVerifiedEmail: "shoon@example.com", company: COMPANY, positions: [], availability: "PENDING_REQUEST_EXISTS" });
    return success(pendingRequest());
  };
  const root = createRoot(document.getElementById("root"));
  try {
    act(() => flushSync(() => root.render(React.createElement(ApplicationClient, { accessToken: "mate-token" }))));
    await flushEffects(); await click(button("통합 요청 취소하기"));
    const deletions = calls.filter(call => call.init.method === "DELETE");
    assert.equal(deletions.length, 1); assert.equal(deletions[0].url.searchParams.get("expectedVersion"), "4");
    assert.deepEqual(globalThis.__membershipCancelNavigation, allowed ? ["/my"] : []);
    assert.deepEqual(globalThis.__membershipCancelToasts, allowed ? ["성공적으로 통합 요청을 취소했어요!"] : []);
    if (!allowed) { assert.match(document.body.textContent, /검토 중/); assert.ok(document.querySelector('[role="alert"]')); }
  } finally { await act(async () => root.unmount()); globalThis.fetch = originalFetch; dom.reconfigure({ url: "http://localhost/auth/company/find" }); }
});

for (const retry of [false, true]) test(`latest canceled request returns to company search${retry ? " after a failed initial lookup" : " on reentry"}`, async () => {
  resetDom();
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ path: new URL(url).pathname, method: init.method ?? "GET" });
    if (retry && calls.length === 1) return failure(500, "SERVER_ERROR");
    return success({ ...pendingRequest(), status: "CANCELED", version: 5 });
  };
  const root = createRoot(document.getElementById("root"));
  try {
    act(() => flushSync(() => root.render(React.createElement(ApplicationClient, { accessToken: "mate-token" }))));
    await flushEffects();
    if (retry) { await click(button("다시 확인")); await flushEffects(); }
    assert.ok(document.querySelector("input[aria-label='회사명 또는 사업자등록번호']"));
    assert.equal(document.querySelector('[data-membership-screen="status"]'), null);
    assert.equal(button("조회하기").disabled, true);
    assert.deepEqual(calls, Array.from({ length: retry ? 2 : 1 }, () => ({ path: "/api/v1/company-membership-requests/me", method: "GET" })));
  } finally { await act(async () => root.unmount()); globalThis.fetch = originalFetch; }
});
