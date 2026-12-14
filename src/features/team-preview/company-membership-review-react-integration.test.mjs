import assert from "node:assert/strict";
import path from "node:path";
import test, { after, before } from "node:test";
import { fileURLToPath } from "node:url";

import { JSDOM } from "jsdom";
import React, { act } from "react";
import { flushSync } from "react-dom";
import { createServer } from "vite";

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const NOW = "2026-08-26T10:00:00+09:00";

let dom;
let createRoot;
let vite;
let RequestList;
let RequestReview;

const virtualModules = {
  "@/features/auth/session/auth-session-provider": `
    export function useAuthSession() {
      return { status: "authenticated", authentication: { account: { id: 42 }, accessToken: "mate-token", companyContext: { companyId: 77 } } };
    }
  `,
  "next/image": `
    import React from "react";
    export default function Image({ unoptimized, priority, fill, src, alt = "", ...props }) {
      return React.createElement("img", { src: typeof src === "string" ? src : "", alt, ...props });
    }
  `,
  "@/components/ui/checkbox": `
    import React from "react";
    export function CheckboxSquare({ ariaLabel, checked, disabled, onCheckedChange }) {
      return React.createElement("button", {
        "aria-checked": checked,
        "aria-label": ariaLabel,
        disabled,
        onClick: () => onCheckedChange?.(!checked),
        role: "checkbox",
        type: "button",
      });
    }
  `,
  "@/components/ui/input": `
    import React from "react";
    export function TextInput({ disabled, maxLength, onValueChange, placeholder, value }) {
      return React.createElement("input", {
        disabled,
        maxLength,
        onInput: (event) => onValueChange?.(event.currentTarget.value),
        placeholder,
        value,
      });
    }
  `,
  "@/components/ui/pagination": `
    import React from "react";
    export function Pagination({ page, totalPages }) {
      return React.createElement("nav", { "aria-label": "페이지네이션" }, page + "/" + totalPages);
    }
  `,
  "next/link": `
    import React from "react";
    export default function Link({ children, href, ...props }) {
      return React.createElement("a", { href, ...props }, children);
    }
  `,
};

before(async () => {
  dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", {
    url: "http://localhost/my/team/requests/101",
  });
  Object.defineProperties(globalThis, {
    window: { configurable: true, value: dom.window },
    document: { configurable: true, value: dom.window.document },
    HTMLElement: { configurable: true, value: dom.window.HTMLElement },
    HTMLInputElement: { configurable: true, value: dom.window.HTMLInputElement },
    Event: { configurable: true, value: dom.window.Event },
    MouseEvent: { configurable: true, value: dom.window.MouseEvent },
    IS_REACT_ACT_ENVIRONMENT: { configurable: true, value: true, writable: true },
  });

  ({ createRoot } = await import("react-dom/client"));
  vite = await createServer({
    root: PROJECT_ROOT,
    appType: "custom",
    logLevel: "silent",
    resolve: {
      alias: [
        ...Object.keys(virtualModules).map((source) => ({ find: source, replacement: `virtual:mate-review:${source}` })),
        { find: "@", replacement: path.join(PROJECT_ROOT, "src") },
      ],
    },
    server: { middlewareMode: true },
    plugins: [{
      name: "mate-membership-review-react-mocks",
      enforce: "pre",
      resolveId(source) {
        const prefix = "virtual:mate-review:";
        if (source.startsWith(prefix)) return `\0mate-review:${source.slice(prefix.length)}`;
        return null;
      },
      load(id) {
        const prefix = "\0mate-review:";
        if (!id.startsWith(prefix)) return null;
        const key = id.slice(prefix.length);
        return virtualModules[key];
      },
    }],
  });

  ({ TeamMembershipRequestList: RequestList } = await vite.ssrLoadModule(
    "/src/features/team-preview/team-membership-request-list.tsx",
  ));
  ({ TeamMembershipRequestReview: RequestReview } = await vite.ssrLoadModule(
    "/src/features/team-preview/team-membership-request-review.tsx",
  ));
});

after(async () => {
  await vite?.close();
  dom?.window.close();
});

test("pending list uses Backend rows and distinguishes view-only capability", async () => {
  resetDom();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => success({
    content: [reviewRequest({ capabilities: capabilities({ canReview: false }) })],
    page: 0,
    size: 10,
    totalElements: 1,
    totalPages: 1,
  });
  const root = createRoot(document.getElementById("root"));
  try {
    act(() => flushSync(() => root.render(React.createElement(RequestList, {
      accessToken: "mate-token",
      accountId: 42,
      companyId: 77,
    }))));
    await flushEffects();
    assert.match(document.body.textContent, /홍길동/);
    assert.match(document.body.textContent, /hong@example.com/);
    assert.match(document.body.textContent, /보기/);
    assert.equal(document.querySelector("a[href='/my/team/requests/101']")?.textContent, "보기");
  } finally {
    await act(async () => root.unmount());
    globalThis.fetch = originalFetch;
  }
});

test("normal request loads three dependencies and submits the unchanged position with VIEWER preset", async () => {
  resetDom();
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    const pathname = new URL(url).pathname;
    if (pathname === "/api/v1/companies/77/membership-requests/101" && (init.method ?? "GET") === "GET") {
      return success(reviewRequest({
        requestedPositionId: 8,
        requestedPositionName: "사원",
        capabilities: capabilities({ canEditPosition: false, canManagePermissions: false }),
      }));
    }
    if (pathname === "/api/v1/company-permission-definitions") return success(definitions());
    if (pathname === "/api/v1/companies/77/positions") return success([position(8, "사원")]);
    if (pathname.endsWith("/approval") && init.method === "POST") {
      return success(reviewRequest({ status: "APPROVED", version: 4, completedAt: NOW }));
    }
    throw new Error(`unexpected request ${pathname}`);
  };
  const root = createRoot(document.getElementById("root"));
  try {
    act(() => flushSync(() => root.render(React.createElement(RequestReview, {
      accessToken: "mate-token",
      accountId: 42,
      companyId: 77,
      requestId: 101,
    }))));
    await flushEffects();
    assert.match(document.body.textContent, /일반 구성원 신청은 대표자로 변경할 수 없습니다/);
    assert.match(document.body.textContent, /Backend 직원 관리/);
    assert.equal(button("대리인").disabled, true);
    assert.equal(document.querySelector("select[aria-label='승인할 기존 직급']")?.disabled, true);
    await click(button("거절하기"));
    assert.equal(document.querySelector("textarea").maxLength, 300);
    assert.equal(button("신청 거절").disabled, true);
    await click(button("돌아가기"));
    assert.equal(document.querySelector("textarea"), null);
    await click(button("이 내용으로 승인"));
    assert.match(document.body.textContent, /소속 신청을 승인했습니다/);
    const approval = calls.find(({ url, init }) => new URL(url).pathname.endsWith("/approval") && init.method === "POST");
    assert.deepEqual(JSON.parse(approval.init.body), {
      expectedVersion: 3,
      representative: false,
      positionId: 8,
      preset: "VIEWER",
      extraPermissionCodes: [],
    });
  } finally {
    await act(async () => root.unmount());
    globalThis.fetch = originalFetch;
  }
});

test("representative application exposes the exact no-authority explanation and disables decisions", async () => {
  resetDom();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const pathname = new URL(url).pathname;
    if (pathname.includes("membership-requests/101")) {
      return success(reviewRequest({
        requestedRepresentative: true,
        capabilities: capabilities({ canApproveRepresentative: false }),
      }));
    }
    if (pathname === "/api/v1/company-permission-definitions") return success(definitions());
    if (pathname === "/api/v1/companies/77/positions") return success([position(8, "사원")]);
    throw new Error(`unexpected request ${pathname}`);
  };
  const root = createRoot(document.getElementById("root"));
  try {
    act(() => flushSync(() => root.render(React.createElement(RequestReview, {
      accessToken: "mate-token",
      accountId: 42,
      companyId: 77,
      requestId: 101,
    }))));
    await flushEffects();
    assert.match(document.body.textContent, /대표자 승인 권한이 없습니다/);
    assert.equal(button("대표자로 승인").disabled, true);
    assert.equal(button("일반 구성원으로 수정").disabled, true);
    assert.equal(button("이 내용으로 승인").disabled, true);
  } finally {
    await act(async () => root.unmount());
    globalThis.fetch = originalFetch;
  }
});

test("checking every AGENT minimum promotes the approval preset and removes those codes from extras", async () => {
  resetDom();
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    const pathname = new URL(url).pathname;
    if (pathname === "/api/v1/companies/77/membership-requests/101" && (init.method ?? "GET") === "GET") {
      return success(reviewRequest({ requestedPositionId: 8, requestedPositionName: "사원" }));
    }
    if (pathname === "/api/v1/company-permission-definitions") return success(definitions());
    if (pathname === "/api/v1/companies/77/positions") return success([position(8, "사원")]);
    if (pathname.endsWith("/approval") && init.method === "POST") {
      return success(reviewRequest({ status: "APPROVED", version: 4, completedAt: NOW }));
    }
    throw new Error(`unexpected request ${pathname}`);
  };
  const root = createRoot(document.getElementById("root"));
  try {
    act(() => flushSync(() => root.render(React.createElement(RequestReview, {
      accessToken: "mate-token",
      accountId: 42,
      companyId: 77,
      requestId: 101,
    }))));
    await flushEffects();

    await click(document.querySelector("button[aria-label='팀 검토']"));
    assert.equal(button("대리인").getAttribute("aria-pressed"), "true");
    await click(button("이 내용으로 승인"));

    const approval = calls.find(({ url, init }) => new URL(url).pathname.endsWith("/approval") && init.method === "POST");
    assert.deepEqual(JSON.parse(approval.init.body), {
      expectedVersion: 3,
      representative: false,
      positionId: 8,
      preset: "AGENT",
      extraPermissionCodes: [],
    });
  } finally {
    await act(async () => root.unmount());
    globalThis.fetch = originalFetch;
  }
});

function capabilities(overrides = {}) {
  return {
    canReview: true,
    canEditPosition: true,
    canManagePermissions: true,
    canApproveRepresentative: false,
    ...overrides,
  };
}

function definitions() {
  return {
    catalogVersion: "v1",
    categories: [{
      code: "TEAM",
      name: "Backend 직원 관리",
      permissions: [
        { code: "VIEW", name: "팀 조회", description: "팀을 조회합니다." },
        { code: "REVIEW", name: "팀 검토", description: "소속 신청을 검토합니다." },
        { code: "MANAGE", name: "팀 관리", description: "팀 권한을 관리합니다." },
      ],
    }],
    presets: [
      { role: "VIEWER", permissionCodes: ["VIEW"] },
      { role: "AGENT", permissionCodes: ["VIEW", "REVIEW"] },
      { role: "ADMIN", permissionCodes: ["VIEW", "REVIEW", "MANAGE"] },
    ],
  };
}

function position(id, name) {
  return { id, name, type: "CUSTOM", system: false, version: 1, createdAt: NOW, updatedAt: NOW };
}

function reviewRequest(overrides = {}) {
  return {
    requestId: 101,
    accountId: 91,
    accountName: "홍길동",
    googleVerifiedEmail: "hong@example.com",
    companyId: 77,
    requestedRepresentative: false,
    requestedPositionId: null,
    requestedPositionName: null,
    proposedPositionName: "사원",
    message: "함께 일하고 싶습니다.",
    status: "PENDING",
    version: 3,
    rejectionReason: null,
    appliedRepresentative: null,
    appliedPositionId: null,
    appliedPositionName: null,
    appliedMembershipId: null,
    appliedRole: null,
    appliedPermissions: [],
    capabilities: capabilities(),
    createdAt: NOW,
    updatedAt: NOW,
    completedAt: null,
    ...overrides,
  };
}

function success(data) {
  return { ok: true, status: 200, json: async () => ({ isSuccess: true, data }) };
}

function button(label) {
  const found = [...document.querySelectorAll("button")].find((candidate) => candidate.textContent.trim() === label);
  assert.ok(found, `button not found: ${label}`);
  return found;
}

async function click(element) {
  await act(async () => {
    element.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
    await tick();
  });
}

function resetDom() {
  document.getElementById("root").replaceChildren();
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

test("대표자 신청을 팀원으로 검토할 때만 직급을 편집하고 원래 신청으로 되돌리면 거절할 수 있다", async t => {
  resetDom();
  const submissions = [];
  const request = reviewRequest({
    requestedRepresentative: true, proposedPositionName: null,
    capabilities: capabilities({ canApproveRepresentative: true }),
  });
  t.mock.method(globalThis, "fetch", async (url, init = {}) => {
    const path = new URL(url).pathname;
    if (path === "/api/v1/companies/77/membership-requests/101") return success(request);
    if (path === "/api/v1/company-permission-definitions") return success(definitions());
    if (path === "/api/v1/companies/77/positions") return success([]);
    if (path.endsWith("/approval") && init.method === "POST") {
      submissions.push(JSON.parse(init.body));
      return success({ ...request, status: "APPROVED", version: 4, completedAt: NOW });
    }
    throw new Error("예상하지 않은 요청 " + path);
  });
  const root = createRoot(document.getElementById("root"));
  t.after(async () => { await act(async () => root.unmount()); });
  await act(async () => root.render(React.createElement(RequestReview, {
    accessToken: "mate-token", accountId: 42, companyId: 77, requestId: 101, presentation: "dialog",
  })));
  await flushEffects();
  assert.match(document.body.textContent, /관리자 전체 권한이 자동으로 적용돼요/);
  assert.equal(button("거절하기").disabled, true);
  const reason = document.querySelector("textarea");
  await act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(reason), "value").set.call(reason, "신청 내용 확인 필요");
    reason.dispatchEvent(new window.Event("input", { bubbles: true }));
  });
  assert.equal(button("거절하기").disabled, false);
  await click(button("팀원"));
  assert.equal(document.querySelector("textarea"), null);
  assert.doesNotMatch(document.body.textContent, /관리자 전체 권한이 자동으로 적용돼요/);
  assert.equal(document.querySelector("select").value, "new");
  assert.equal(button("뷰어").getAttribute("aria-pressed"), "true");
  assert.equal(button("거절하기").disabled, true);
  assert.equal(button("승인하기").disabled, true);
  const positionInput = document.querySelector("input");
  await act(async () => {
    positionInput.value = "사원";
    positionInput.dispatchEvent(new window.Event("input", { bubbles: true }));
  });
  assert.equal(button("승인하기").disabled, false);
  await click(button("대표자"));
  assert.equal(document.querySelector("select"), null);
  assert.equal(button("관리자").getAttribute("aria-pressed"), "true");
  assert.equal(button("거절하기").disabled, false);
  assert.equal(document.querySelector("textarea").value, "신청 내용 확인 필요");
  await click(button("팀원"));
  assert.equal(document.querySelector("input").value, "사원");
  assert.deepEqual(submissions, []);
  await click(button("승인하기"));
  assert.deepEqual(submissions, [
    { expectedVersion: 3, representative: false, positionName: "사원", preset: "VIEWER", extraPermissionCodes: [] },
  ]);
});

test("신청 처리 중에는 사유 수정과 결정을 막고 검토 권한이 없으면 사유 입력란을 숨긴다", async t => {
  resetDom();
  const { TeamMembershipRequestReviewForm } = await vite.ssrLoadModule("/src/features/team-preview/team-membership-request-review-form.tsx");
  const root = createRoot(document.getElementById("root"));
  t.after(async () => { await act(async () => root.unmount()); });
  const render = (canReview, operation) => act(async () => root.render(React.createElement(TeamMembershipRequestReviewForm, {
    definitions: definitions(), positions: [], presentation: "dialog", operation,
    request: reviewRequest({ capabilities: capabilities({ canReview }) }),
    onReject: () => assert.fail("거절할 수 없는 신청"), onApprove: () => assert.fail("승인할 수 없는 신청"),
  })));
  await render(true, "reject");
  assert.equal(document.querySelector("textarea").disabled, true);
  assert.equal(button("거절 중").disabled, true);
  assert.equal(button("승인하기").disabled, true);
  await render(false, null);
  assert.equal(document.querySelector("textarea"), null);
  assert.equal(button("거절하기").disabled, true);
  assert.equal(button("승인하기").disabled, true);
});

test("승인과 거절이 실패하면 입력한 사유를 유지하고 검토 내용의 스크롤 밖에서 오류를 알린다", async t => {
  resetDom();
  const { createCompanyFixtureHandler } = await vite.ssrLoadModule("/src/features/reference-preview/live-fixtures/company.ts");
  const handler = createCompanyFixtureHandler("team-mixed");
  t.mock.method(globalThis, "fetch", async (url, init = {}) => {
    const target = new URL(url);
    if (init.method !== "POST") return handler(target, init);
    const message = target.pathname.endsWith("/approval") ? "승인 실패" : "거절 실패";
    return Response.json({ isSuccess: false, code: "TEST_ERROR", message }, { status: 500 });
  });
  const root = createRoot(document.getElementById("root"));
  t.after(async () => { await act(async () => root.unmount()); });
  await act(async () => root.render(React.createElement(RequestReview, {
    accessToken: "mate-token", accountId: 42, companyId: 77, requestId: 6, presentation: "dialog",
  })));
  await flushEffects();
  const reason = document.querySelector("textarea");
  await act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(reason), "value").set.call(reason, "다시 신청해 주세요.");
    reason.dispatchEvent(new window.Event("input", { bubbles: true }));
  });
  for (const decision of ["거절", "승인"]) {
    await click(button(decision + "하기"));
    const alert = document.querySelector('[role="dialog"] [role="alert"]');
    assert.equal(alert.textContent, decision + " 실패");
    assert.equal(document.querySelector("textarea").value, "다시 신청해 주세요.");
    const review = document.querySelector('[role="region"][aria-label="신청 검토 내용"]');
    assert.ok(review?.contains(reason));
    assert.equal(review.contains(alert), false);
    assert.equal(button(decision + "하기").disabled, false);
  }
});

test("팀원 승인 직후 새로고침 없이 팀원 탭에 서버 인원수가 반영된다", async t => {
  resetDom();
  const { CompanyTeamAccess } = await vite.ssrLoadModule("/src/features/team-preview/company-team-access.tsx");
  const { TeamSectionTabs } = await vite.ssrLoadModule("/src/features/team-preview/team-section-tabs.tsx");
  const { TeamMembershipRequestReviewConnected } = await vite.ssrLoadModule("/src/features/team-preview/team-membership-request-review.tsx");
  const completed = [];
  const { createCompanyFixtureHandler } = await vite.ssrLoadModule("/src/features/reference-preview/live-fixtures/company.ts");
  const handler = createCompanyFixtureHandler("team-mixed");
  t.mock.method(globalThis, "fetch", async (url, init = {}) => {
    const response = await handler(new URL(url), init);
    assert.ok(response, "예상하지 않은 요청 " + new URL(url).pathname);
    return response;
  });
  const root = createRoot(document.getElementById("root"));
  t.after(async () => { await act(async () => root.unmount()); });
  const label = () => document.querySelector('a[href="/my/team"]')?.textContent;
  await act(async () => root.render(React.createElement(CompanyTeamAccess, null,
    React.createElement(TeamSectionTabs, { current: "requests" }),
    React.createElement(TeamMembershipRequestReviewConnected, { requestId: 6, presentation: "dialog", onProcessed: status => completed.push(status) }),
  )));
  await flushEffects();
  assert.equal(label(), "팀원 2");
  await click(button("승인하기"));
  await flushEffects();
  assert.deepEqual(completed, ["APPROVED"]);
  assert.equal(label(), "팀원 3");
  const response = await handler(new URL("http://localhost/api/v1/companies/77/members"), { method: "GET" });
  const { data } = await response.json();
  const member = data.content.find(item => item.accountId === 44);
  assert.equal(member.displayName, "이영희");
  assert.equal(member.positionName, "사원");
  assert.equal(member.role, "VIEWER");
});
