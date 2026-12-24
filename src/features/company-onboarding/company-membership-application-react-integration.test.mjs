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
  maskedRepresentativeName: "김*찬",
};

let dom;
let vite;
let ApplicationClient;
let CompanyTeamAccess;

const virtualModules = {
  "next/navigation": `export function useSearchParams() { return new URLSearchParams(window.location.search); }`,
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
    Element: { configurable: true, value: dom.window.Element },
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

  ({ CompanyTeamAccess } = await vite.ssrLoadModule("/src/features/team-preview/company-team-access.tsx"));
  ({ CompanyMembershipApplicationClient: ApplicationClient } = await vite.ssrLoadModule(
    "/src/features/company-onboarding/company-membership-application-client.tsx",
  ));
});

after(async () => {
  await vite?.close();
  dom?.window.close();
});

test("가입 시 회사 선택 후에만 신청 정보를 조회하고 최종 다음에서 한 번 신청한 뒤 응답 버전으로 취소한다", async () => {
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
        company: { ...COMPANY, primaryIndustryName: "건축공사업" },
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
    await submitSearch();
    assert.match(document.body.textContent, /파인엠이에스/);
    assert.equal(new URL(calls[1].url).searchParams.get("query"), "파인엠");

    assert.match(document.body.textContent, /305-81-\*{5}/);
    assert.doesNotMatch(document.body.textContent, /78663/);
    assert.match(document.body.textContent, /대표 김\*찬/);
    assert.equal(button("다음").disabled, true);
    await click(companyButton());
    assert.equal(calls.length, 2);
    await click(button("다음"));
    assert.match(document.body.textContent, /건축공사업/);
    assert.match(document.body.textContent, /305-81-78663/);
    assert.match(document.body.textContent, /로그인 이메일/);
    assert.match(document.body.textContent, /shoon@example.com/);

    assert.equal(document.querySelector("textarea"), null);
    await click(button("다음"));
    assert.equal(button("다음").disabled, true);
    await click(button("대표자예요"));
    assert.doesNotMatch(document.body.textContent, /직접 입력/);
    await click(button("다음"), 1);
    await click(button("다음"), 2);
    assert.equal(calls.some(({ init }) => init.method === "POST"), false);
    await click(button("승인부탁드립니다."));
    assert.equal(document.querySelector("textarea").value, "승인부탁드립니다.");
    assert.match(document.body.textContent, /9\/150/);
    await click(document.querySelector("button[aria-label='메시지 지우기']"));
    assert.equal(document.querySelector("textarea").value, "");
    await setTextArea(document.querySelector("textarea"), "공동 대표입니다.");
    await click(button("뒤로가기"));
    assert.equal(button("대표자예요").getAttribute("aria-pressed"), "true");
    await click(button("다음"));
    assert.equal(document.querySelector("textarea").value, "공동 대표입니다.");
    assert.equal(calls.some(({ init }) => init.method === "POST"), false);
    const submit = button("다음");
    await act(async () => { submit.click(); submit.click(); await tick(); });
    assert.equal(calls.filter(({ init }) => init.method === "POST").length, 1);
    assert.equal(calls.filter(({ url }) => url.endsWith("/membership-application-context")).length, 1);

    const post = calls.find(({ init }) => init.method === "POST");
    assert.deepEqual(JSON.parse(post.init.body), {
      companyId: 77,
      representative: true,
      message: "공동 대표입니다.",
    });
    assert.match(document.body.textContent, /관리자님이 승인하면 이메일로 바로 알려드릴게요/);
    assert.match(document.body.textContent, /박상훈\(shoon@example.com\)/);
    assert.equal(document.querySelector('a[href="/bids"]').textContent, "입찰공고 보러가기");
    assert.doesNotMatch(document.body.textContent, /통합 요청/);
    await click(button("소속 신청 취소하기"));
    const deleteCall = calls.find(({ init }) => init.method === "DELETE");
    assert.equal(new URL(deleteCall.url).searchParams.get("expectedVersion"), "4");
    assert.ok(document.querySelector("input[aria-label='회사명 또는 사업자등록번호']"));
  } finally {
    await act(async () => root.unmount());
    globalThis.fetch = originalFetch;
  }
});

for (const result of ["REJECTED", "APPROVED", "CANCELED"]) test(`마이페이지에서 대기 중 인증이 갱신되면 최신 신청 상태를 표시한다 (${result})`, async () => {
  resetDom();
  dom.reconfigure({ url: "http://localhost/auth/company/find?entry=my" });
  const originalFetch = globalThis.fetch;
  let status = "PENDING";
  globalThis.fetch = async url => url.endsWith("/me")
    ? success({ ...pendingRequest(), status })
    : success({ accountName: "신청자", googleVerifiedEmail: "test@example.com", company: COMPANY, positions: [], availability: "PENDING_REQUEST_EXISTS" });
  const root = createRoot(document.getElementById("root"));
  try {
    act(() => flushSync(() => root.render(
      React.createElement(ApplicationClient, { accessToken: "mate-token" }),
    )));
    await flushEffects();
    assert.match(document.body.textContent, /검토 중/);
    assert.equal(document.querySelector('a[href="/bids"]'), null);
    assert.equal(document.querySelector("input[aria-label='회사명 또는 사업자등록번호']"), null);
    assert.ok(button("소속 신청 취소하기"));
    status = result;
    await act(async () => root.render(React.createElement(ApplicationClient, { accessToken: "renewed" })));
    assert.doesNotMatch(document.body.textContent, /소속 신청 취소하기/);
    if (result === "CANCELED") assert.ok(document.querySelector("input"));
    else assert.match(document.body.textContent, result === "REJECTED" ? /거절했어요/ : /승인됐어요/);
  } finally {
    await act(async () => root.unmount());
    globalThis.fetch = originalFetch;
  }
});

for (const [result, next] of [
  ["다른 대기 신청", { requestId: 102 }],
  ["거절", { status: "REJECTED" }],
  ["승인", { status: "APPROVED" }],
  ["취소", { status: "CANCELED" }],
  ["신청 없음", null],
]) test(`취소 중 인증이 갱신돼도 같은 대기 신청에만 취소 오류를 표시한다 (${result})`, async () => {
  resetDom();
  dom.reconfigure({ url: "http://localhost/auth/company/find?entry=my" });
  const originalFetch = globalThis.fetch;
  const root = createRoot(document.getElementById("root"));
  const render = accessToken => act(async () => root.render(React.createElement(ApplicationClient, { accessToken })));
  let finishDeletion;
  let request = pendingRequest();
  let lookups = 0;
  globalThis.fetch = async (url, init) => {
    if (init.method === "DELETE") return new Promise(resolve => { finishDeletion = resolve; });
    if (url.endsWith("/me")) {
      lookups += 1;
      return request ? success(request) : failure(404, "CR001");
    }
    return success({ accountName: "신청자", googleVerifiedEmail: "test@example.com", company: COMPANY, positions: [], availability: "PENDING_REQUEST_EXISTS" });
  };
  try {
    await render("mate-token");
    await click(button("소속 신청 취소하기"));
    await render("renewed");
    assert.equal(lookups, 1);
    await act(async () => finishDeletion(failure(500, "SERVER_ERROR")));
    assert.equal(lookups, 2);
    assert.match(document.body.textContent, /검토 중/);
    assert.equal(document.querySelector('[role="alert"]')?.textContent, "SERVER_ERROR");

    request = next && { ...request, ...next };
    await render("renewed-again");
    assert.equal(document.querySelector('[role="alert"]'), null);
    if (!request || request.status === "CANCELED") assert.ok(document.querySelector("input"));
    else assert.ok(document.querySelector('[data-membership-screen="status"]'));
  } finally { await act(async () => root.unmount()); globalThis.fetch = originalFetch; }
});

for (const [availability, message] of [
  ["GOOGLE_VERIFIED_EMAIL_REQUIRED", "Google 또는 네이버 계정의 이메일이 필요해요. 다시 로그인해 주세요."],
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
    await submitSearch();
    await selectAndConfirm();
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
    await submitSearch();
    assert.match(document.body.textContent, /기존 회사/);
    assert.doesNotMatch(document.body.textContent, /미인증/);
  } finally {
    await act(async () => root.unmount());
    globalThis.fetch = originalFetch;
  }
});

test("직접 입력한 직급을 뒤로 가기 후 복구하고 기존 직급으로 바꾸면 선택한 ID만 전송한다", async () => {
  resetDom();
  const originalFetch = globalThis.fetch;
  let submitted;
  globalThis.fetch = async (url, init = {}) => {
    const pathname = new URL(url).pathname;
    if (pathname === "/api/v1/company-membership-requests/me") return failure(404, "CR001");
    if (pathname === "/api/v1/companies/search") return success({ content: [COMPANY], page: 0, size: 5, totalElements: 1, totalPages: 1 });
    if (pathname.endsWith("/membership-application-context")) return success({ accountName: "박상훈", googleVerifiedEmail: "shoon@example.com", company: COMPANY, positions: [{ positionId: 3, name: "과장" }, { positionId: 4, name: "팀장" }, { positionId: 5, name: "매니저" }, { positionId: 7, name: "대리" }, { positionId: 8, name: "사원" }], availability: "AVAILABLE" });
    if (init.method === "POST") { submitted = JSON.parse(init.body); return success({ ...pendingRequest(), requestedRepresentative: false, requestedPositionId: 8, requestedPositionName: "사원" }); }
    throw Error(`unexpected request ${pathname}`);
  };
  const root = createRoot(document.getElementById("root"));
  try {
    act(() => flushSync(() => root.render(React.createElement(ApplicationClient, { accessToken: "mate-token" }))));
    await flushEffects();
    assert.equal(button("다음").disabled, true);
    await setInput(document.querySelector("input[aria-label='회사명 또는 사업자등록번호']"), "파인엠");
    await submitSearch();
    await selectAndConfirm();
    await click(button("다음"));
    await click(button("팀원이에요"));
    assert.deepEqual([...document.querySelectorAll("fieldset button")].map(item => item.textContent),
      ["사원", "대리", "과장", "팀장", "매니저", "직접 입력"]);
    assert.equal(button("다음").disabled, true);
    await click(button("직접 입력"));
    assert.equal(button("다음").disabled, true);
    await setInput(document.querySelector("input[aria-label='새 직급 이름']"), "개발팀장");
    await act(async () => root.render(React.createElement(ApplicationClient, { accessToken: "renewed" })));
    assert.equal(document.querySelector("input[aria-label='새 직급 이름']").value, "개발팀장");
    await click(button("다음"));
    assert.equal(document.querySelector("textarea").maxLength, 150);
    await click(button("뒤로가기"));
    await click(button("뒤로가기"));
    await click(button("뒤로가기"));
    await act(async () => root.render(React.createElement(ApplicationClient, { accessToken: "renewed-again" })));
    assert.equal(document.querySelector("input").value, "파인엠");
    assert.equal(companyButton().getAttribute("aria-pressed"), "true");
    await click(button("다음"));
    await click(button("다음"));
    assert.equal(document.querySelector("input[aria-label='새 직급 이름']").value, "개발팀장");
    await click(button("사원"));
    assert.equal(document.querySelector("input[aria-label='새 직급 이름']"), null);
    await click(button("다음"));
    await click(button("다음"));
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

function companyButton() {
  return [...document.querySelectorAll("button")].find(button => button.textContent.includes(COMPANY.companyName));
}

async function selectAndConfirm() {
  await click(companyButton());
  await click(button("다음"));
}

async function submitSearch() {
  await act(async () => { document.querySelector("form").requestSubmit(); await tick(); });
}

function button(label) {
  const found = [...document.querySelectorAll("button")]
    .find((candidate) => candidate.textContent.trim() === label);
  assert.ok(found, `button not found: ${label}`);
  return found;
}

async function click(element, detail = 0) {
  await act(async () => {
    element.dispatchEvent(new window.MouseEvent("click", { bubbles: true, detail }));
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
  dom.reconfigure({ url: "http://localhost/auth/company/find" });
  globalThis.__membershipCancelToasts = [];
  document.getElementById("root").replaceChildren();
}


for (const [createdAt, expected] of [
  ["2026-08-26T14:59:59Z", "2026.08.26"],
  ["2026-08-26T15:00:00Z", "2026.08.27"],
]) test(`소속 신청일은 한국 자정을 기준으로 시안처럼 표시한다 (${expected})`, async t => {
  resetDom();
  const { CompanyMembershipRequestStatus } = await vite.ssrLoadModule(
    "/src/features/company-onboarding/company-membership-request-status.tsx",
  );
  const root = createRoot(document.getElementById("root"));
  t.after(async () => { await act(async () => root.unmount()); });
  await act(async () => root.render(React.createElement(CompanyMembershipRequestStatus, {
    account: null, cancelling: false, error: null, my: true,
    onCancel: () => {}, onStartAgain: () => {},
    request: { ...pendingRequest(), createdAt, updatedAt: createdAt },
  })));
  const label = [...document.querySelectorAll("dt")].find(node => node.textContent === "신청일");
  assert.equal(label.nextElementSibling.textContent, expected);
});

for (const allowed of [true, false]) test(`My-page cancellation ${allowed ? "returns to My after success" : "stays pending on conflict without success toast"}`, async () => {
  resetDom(); dom.reconfigure({ url: "http://localhost/auth/company/find?entry=my" });
  globalThis.__membershipCancelNavigation = []; globalThis.__membershipCancelToasts = [];
  const originalFetch = globalThis.fetch, calls = [];
  let finishDeletion;
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: new URL(url), init });
    if (init.method === "DELETE") return allowed ? new Promise(resolve => { finishDeletion = resolve; }) : failure(409, "CR004");
    if (String(url).includes("membership-application-context")) return success({ accountName: "박상훈", googleVerifiedEmail: "shoon@example.com", company: COMPANY, positions: [], availability: "PENDING_REQUEST_EXISTS" });
    return success(pendingRequest());
  };
  const root = createRoot(document.getElementById("root"));
  try {
    act(() => flushSync(() => root.render(React.createElement(ApplicationClient, { accessToken: "mate-token" }))));
    await flushEffects(); await click(button("소속 신청 취소하기"));
    if (allowed) {
      await act(async () => root.render(React.createElement(ApplicationClient, { accessToken: "renewed" })));
      await act(async () => finishDeletion(success({ ...pendingRequest(), status: "CANCELED", version: 5 })));
      await act(async () => root.render(React.createElement(ApplicationClient, { accessToken: "renewed-again" })));
      assert.equal(calls.filter(call => call.url.pathname.endsWith("/me")).length, 1);
      assert.ok(document.querySelector("input"));
    }
    const deletions = calls.filter(call => call.init.method === "DELETE");
    assert.equal(deletions.length, 1); assert.equal(deletions[0].url.searchParams.get("expectedVersion"), "4");
    assert.deepEqual(globalThis.__membershipCancelNavigation, allowed ? ["/my"] : []);
    assert.deepEqual(globalThis.__membershipCancelToasts, allowed ? ["성공적으로  소속 신청을 취소했어요!"] : []);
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
    assert.equal(button("다음").disabled, true);
    assert.deepEqual(calls, Array.from({ length: retry ? 2 : 1 }, () => ({ path: "/api/v1/company-membership-requests/me", method: "GET" })));
  } finally { await act(async () => root.unmount()); globalThis.fetch = originalFetch; }
});

test("잘못된 입력은 조회하지 않고 자동 검색이 끝나기 전에 지우면 늦은 결과를 버린다", async () => {
  resetDom();
  const originalFetch = globalThis.fetch;
  const queries = [];
  let finish;
  globalThis.fetch = async url => {
    if (url.endsWith("/me")) return failure(404, "CR001");
    queries.push(new URL(url).searchParams.get("query"));
    return new Promise(resolve => { finish = resolve; });
  };
  const root = createRoot(document.getElementById("root"));
  try {
    await act(async () => root.render(React.createElement(ApplicationClient, { accessToken: "mate-token" })));
    const input = document.querySelector("input");
    await setInput(input, "파");
    await submitSearch();
    assert.match(document.body.textContent, /두 글자 이상/);
    await setInput(input, "305 81");
    assert.match(document.body.textContent, /5\/10/);
    await setInput(input, "30581");
    await submitSearch();
    assert.match(document.body.textContent, /5\/10/);
    assert.equal(input.value, "305-81");
    assert.deepEqual(queries, []);
    await setInput(input, "3058178663");
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 350)); });
    assert.deepEqual(queries, ["3058178663"]);
    assert.match(document.body.textContent, /회사를 찾고 있어요/);
    await setInput(input, "");
    await act(async () => { finish(success({ content: [COMPANY], page: 0, size: 5, totalElements: 1, totalPages: 1 })); await tick(); });
    assert.match(document.body.textContent, /띄어쓰기 없이/);
    assert.equal(companyButton(), undefined);
    assert.equal(button("다음").disabled, true);
  } finally { await act(async () => root.unmount()); globalThis.fetch = originalFetch; }
});

test("마이페이지에서 회사와 페이지를 바꾸고 직접 입력한 직급으로 신청한다. 실패하면 입력을 유지한다", async () => {
  resetDom();
  dom.reconfigure({ url: "http://localhost/auth/company/find?entry=my" });
  const company = { ...COMPANY, companyId: 78, companyName: "두 번째 회사", maskedRepresentativeName: null, baseAddress: null };
  const originalFetch = globalThis.fetch;
  const contexts = [], submissions = [], pages = [];
  globalThis.fetch = async (url, init) => {
    const { pathname, searchParams } = new URL(url);
    if (pathname.endsWith("/me")) return failure(404, "CR001");
    if (pathname.endsWith("/search")) {
      const page = Number(searchParams.get("page"));
      pages.push(page);
      return success({ content: page ? [company] : [COMPANY], page, size: 5, totalElements: 6, totalPages: 2 });
    }
    if (pathname.endsWith("/membership-application-context")) {
      contexts.push(pathname);
      return success({ accountName: "신청자", googleVerifiedEmail: "test@example.com", company, positions: [], availability: "AVAILABLE" });
    }
    submissions.push(JSON.parse(init.body));
    if (submissions.length === 1) return failure(500, "SERVER_ERROR");
    return success({ ...pendingRequest(), company, requestedRepresentative: false, proposedPositionName: "개발팀장" }, 201);
  };
  const root = createRoot(document.getElementById("root"));
  try {
    await act(async () => root.render(React.createElement(ApplicationClient, { accessToken: "mate-token" })));
    await setInput(document.querySelector("input"), "회사");
    await submitSearch();
    assert.match(document.body.textContent, /305-81-78663/);
    await click(companyButton());
    await click(document.querySelector('button[aria-label="다음 페이지"]'));
    assert.equal(button("다음").disabled, true);
    assert.deepEqual(pages, [0, 1]);
    assert.match(document.body.textContent, /지역 미제공/);
    assert.doesNotMatch(document.body.textContent, /대표 김|undefined|null/);
    await click([...document.querySelectorAll("button")].find(item => item.textContent.includes("두 번째 회사")));
    assert.deepEqual(contexts, []);
    await click(button("다음"));
    assert.deepEqual(contexts, ["/api/v1/companies/78/membership-application-context"]);
    await click(button("다음"));
    await click(button("팀원이에요"));
    await click(button("직접 입력"));
    await setInput(document.querySelector("input"), " 개발팀장 ");
    await click(button("다음"));
    await click(button("소속 신청합니다."));
    await click(button("다음"), 1);
    assert.ok(document.querySelector('[role="alert"]'));
    assert.equal(document.querySelector("textarea").value, "소속 신청합니다.");
    assert.deepEqual(globalThis.__membershipCancelToasts, []);
    await click(button("다음"));
    const command = { companyId: 78, representative: false, proposedPositionName: "개발팀장", message: "소속 신청합니다." };
    assert.deepEqual(submissions, [command, command]);
    assert.deepEqual(globalThis.__membershipCancelToasts, ["관리자에게 소속 신청을 보냈어요!"]);
    assert.match(document.body.textContent, /검토 중/);
    assert.match(document.body.textContent, /개발팀장/);
  } finally { await act(async () => root.unmount()); globalThis.fetch = originalFetch; }
});

test("거절 사유를 확인한 뒤 다른 회사를 찾으면 선택이 비어 있다", async () => {
  resetDom();
  dom.reconfigure({ url: "http://localhost/auth/company/find?entry=my" });
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async url => url.endsWith("/me")
    ? success({ ...pendingRequest(), status: "REJECTED", rejectionReason: "회사를 확인해 주세요." })
    : success({ accountName: "신청자", googleVerifiedEmail: "test@example.com", company: COMPANY, positions: [], availability: "AVAILABLE" });
  const root = createRoot(document.getElementById("root"));
  try {
    await act(async () => root.render(React.createElement(ApplicationClient, { accessToken: "mate-token" })));
    assert.match(document.body.textContent, /소속 신청을 거절했어요!/);
    assert.match(document.body.textContent, /회사를 확인해 주세요/);
    assert.equal(document.querySelector('a[href="/qna"]').textContent, "메이트에 문의하기");
    await click(button("다른 회사 찾기"));
    assert.equal(document.querySelector("input").value, "");
    assert.equal(button("다음").disabled, true);
  } finally { await act(async () => root.unmount()); globalThis.fetch = originalFetch; }
});

test("숫자로 시작하는 회사명은 자동으로 표시한 구분자만 빼고 입력한 그대로 검색한다", async () => {
  resetDom();
  const originalFetch = globalThis.fetch;
  const queries = [];
  globalThis.fetch = async url => {
    if (url.endsWith("/me")) return failure(404, "CR001");
    queries.push(new URL(url).searchParams.get("query"));
    return success({ content: [], page: 0, size: 5, totalElements: 0, totalPages: 0 });
  };
  const root = createRoot(document.getElementById("root"));
  try {
    await act(async () => root.render(React.createElement(ApplicationClient, { accessToken: "mate-token" })));
    const input = document.querySelector("input");
    for (const name of ["2026건설", "202-6건설", "2026-건설"]) {
      await setInput(input, "");
      for (const char of name) await setInput(input, input.value + char);
      assert.equal(input.value, name);
      await submitSearch();
      assert.match(document.body.textContent, /검색한 회사를 찾지 못했어요/);
    }
    await setInput(input, "2026");
    assert.equal(input.value, "202-6");
    input.select();
    const paste = new window.Event("paste", { bubbles: true, cancelable: true });
    const pasted = "202-6건설";
    Object.defineProperty(paste, "clipboardData", { value: { getData: () => pasted } });
    await act(async () => {
      if (input.dispatchEvent(paste)) await setInput(input, pasted);
    });
    assert.equal(input.value, pasted);
    await submitSearch();
    assert.deepEqual(queries, ["2026건설", "202-6건설", "2026-건설", "202-6건설"]);
  } finally { await act(async () => root.unmount()); globalThis.fetch = originalFetch; }
});

for (const joined of [true, false]) test(`마이페이지에서 승인 이력이 있으면 세션을 한 번 갱신해 ${joined ? "가입한 회사" : "미소속 안내"}를 표시한다`, async () => {
  resetDom();
  dom.reconfigure({ url: "http://localhost/my" });
  const auth = globalThis.__MATE_TEST_AUTH__;
  const originalFetch = globalThis.fetch;
  const root = createRoot(document.getElementById("root"));
  const render = () => root.render(React.createElement(CompanyTeamAccess, { returnTo: "/my" }, "가입한 회사"));
  let refreshes = 0;
  globalThis.__MATE_TEST_AUTH__ = {
    ...auth,
    async refreshAuthentication() {
      assert.equal(++refreshes, 1);
      await Promise.resolve();
      const authentication = { ...auth.authentication, accessToken: "renewed", companyContext: joined ? { companyId: 77 } : null };
      globalThis.__MATE_TEST_AUTH__.authentication = authentication;
      flushSync(render);
      return authentication;
    },
  };
  const calls = [];
  globalThis.fetch = async url => {
    calls.push(new URL(url).pathname);
    return url.endsWith("/memberships/me") ? success({ permissionCodes: [] }) : success({ ...pendingRequest(), status: "APPROVED" });
  };
  try {
    await act(async () => render());
    assert.equal(refreshes, 1);
    assert.match(document.body.textContent, joined ? /가입한 회사/ : /우리 회사 찾기/);
    assert.deepEqual(calls, ["/api/v1/company-membership-requests/me", ...(joined ? ["/api/v1/companies/77/memberships/me"] : [])]);
  } finally {
    await act(async () => root.unmount());
    globalThis.__MATE_TEST_AUTH__ = auth;
    globalThis.fetch = originalFetch;
  }
});

for (const result of ["PENDING", "REJECTED", "CANCELED", 404, 500]) test(`소속 없는 회원이 마이페이지로 돌아오면 신청 상태에 맞게 이동한다 (${result})`, async () => {
  resetDom();
  dom.reconfigure({ url: "http://localhost/my" });
  globalThis.__membershipCancelNavigation = [];
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async url => {
    calls.push(new URL(url).pathname);
    return typeof result === "number" ? failure(result, "ERROR") : success({ ...pendingRequest(), status: result });
  };
  const root = createRoot(document.getElementById("root"));
  try {
    await act(async () => root.render(React.createElement(CompanyTeamAccess, { returnTo: "/my" })));
    assert.deepEqual(calls, ["/api/v1/company-membership-requests/me"]);
    const redirect = result === "PENDING" || result === "REJECTED";
    assert.deepEqual(globalThis.__membershipCancelNavigation, redirect ? ["/auth/company/find?entry=my"] : []);
    assert.equal(document.body.textContent.includes("우리 회사 찾기"), !redirect && result !== 500);
    if (result === 500) assert.ok(button("다시 확인"));
  } finally { await act(async () => root.unmount()); globalThis.fetch = originalFetch; }
});

test("가입과 마이페이지의 직급 직접 입력 시안을 새로 열면 해당 소속 신청 단계부터 시작한다", async () => {
  const { onboardingState } = await vite.ssrLoadModule("/src/data/reference-preview/figma-onboarding.ts");
  for (const [id, signup] of [["4050:68526", true], ["4056:78411", false]]) {
    const state = onboardingState(id);
    assert.equal(state.step, "membership");
    assert.equal(state.signup, signup);
    assert.equal(state.membership, "typed");
  }
});

test("미리보기에서 다른 회사 선택, 직급 직접 입력, 신청과 취소가 실제 서버와 분리된다", async () => {
  resetDom();
  const { FigmaMembership } = await vite.ssrLoadModule("/src/features/reference-preview/figma-membership.tsx");
  const originalFetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async url => { requests.push(url); throw new Error("미리보기에서 API 호출"); };
  const root = createRoot(document.getElementById("root"));
  try {
    for (const my of [false, true]) {
      const events = [];
      await act(async () => root.render(React.createElement(FigmaMembership, {
        key: String(my), frame: "empty", my,
        onSubmitted: () => events.push("submitted"), onCancel: () => events.push("cancelled"),
        onBack: () => events.push("start"), onRegister: () => events.push("register"),
      })));
      await click(button("뒤로가기"));
      await click(button("회사 등록하기"));
      assert.deepEqual(events, ["start", "register"]);
      await setInput(document.querySelector("input"), "파인");
      await submitSearch();
      const results = document.querySelectorAll('section[aria-label="회사 검색 결과"] button');
      assert.equal(results.length, my ? 2 : 3);
      await click(results[1]);
      await click(button("다음"));
      assert.match(document.body.textContent, /파인메이트/);
      await click(button("다음"));
      await click(button("팀원이에요"));
      await click(button("직접 입력"));
      assert.equal(button("다음").disabled, true);
      await setInput(document.querySelector('input[aria-label="새 직급 이름"]'), "본부장");
      await click(button("다음"));
      await setTextArea(document.querySelector("textarea"), "소속 확인 부탁드려요.");
      await click(button("다음"));
      assert.match(document.body.textContent, /파인메이트에\s*소속 신청/);
      assert.match(document.body.textContent, /본부장/);
      assert.match(document.body.textContent, /소속 확인 부탁드려요/);
      assert.ok([...document.querySelectorAll("a")].every(link => link.pathname.startsWith("/preview/")));
      await click(button("소속 신청 취소하기"));
      assert.deepEqual(events, ["start", "register", "submitted", "cancelled"]);
      assert.equal(document.querySelector("input").value, "");
    }
    assert.deepEqual(requests, []);
  } finally {
    await act(async () => root.unmount());
    globalThis.fetch = originalFetch;
  }
});

for (const [id, role, position] of [
  ["4050:68806", "팀원이에요", "매니저"],
  ["4050:69008", "팀원이에요", "매니저"],
  ["4051:92344", "대표자예요", "대표자"],
  ["4051:92698", "대표자예요", "대표자"],
]) test(`메시지 시안 ${id}에서 뒤로 갔다가 신청해도 직급 ${position}와 입력한 메시지를 유지한다`, async () => {
  resetDom();
  const { onboardingState } = await vite.ssrLoadModule("/src/data/reference-preview/figma-onboarding.ts");
  const { FigmaMembership } = await vite.ssrLoadModule("/src/features/reference-preview/figma-membership.tsx");
  const state = onboardingState(id);
  const root = createRoot(document.getElementById("root"));
  try {
    await act(async () => root.render(React.createElement(FigmaMembership, {
      frame: state.membership, my: !state.signup, onSubmitted: () => {},
    })));
    await setTextArea(document.querySelector("textarea"), "확인 부탁드립니다.");
    await click(button("뒤로가기"));
    assert.equal(button(role).getAttribute("aria-pressed"), "true");
    if (role === "팀원이에요") assert.equal(document.querySelector('input[aria-label="새 직급 이름"]').value, position);
    await click(button("다음"));
    assert.equal(document.querySelector("textarea").value, "확인 부탁드립니다.");
    await click(button("다음"));
    assert.ok(document.body.textContent.includes("신청직급" + position));
    assert.match(document.body.textContent, /확인 부탁드립니다\./);
  } finally {
    await act(async () => root.unmount());
  }
});

test("메시지 작성 예시의 첫 글자 수는 시안과 같고 추천 버튼을 누르거나 편집하면 즉시 다시 센다", async () => {
  resetDom();
  const { FigmaMembership } = await vite.ssrLoadModule("/src/features/reference-preview/figma-membership.tsx");
  const root = createRoot(document.getElementById("root"));
  try {
    for (const my of [false, true]) {
      await act(async () => root.render(React.createElement(FigmaMembership, {
        key: String(my), frame: "written", my,
      })));
      const textarea = document.querySelector("textarea");
      assert.equal(textarea.value, "승인부탁드립니다.");
      assert.match(document.body.textContent, /0\/150/);
      await click(button("승인부탁드립니다."));
      assert.match(document.body.textContent, /9\/150/);
      await setTextArea(textarea, "신청");
      assert.match(document.body.textContent, /2\/150/);
      await setTextArea(textarea, "승인부탁드립니다.");
      assert.match(document.body.textContent, /9\/150/);
    }
  } finally {
    await act(async () => root.unmount());
  }
});
