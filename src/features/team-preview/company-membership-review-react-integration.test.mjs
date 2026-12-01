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
const NOW = "2026-08-26T10:00:00+09:00";

let dom;
let vite;
let RequestList;
let RequestReview;

const virtualModules = {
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
      resolveId(source, importer) {
        const prefix = "virtual:mate-review:";
        if (source.startsWith(prefix)) return `\0mate-review:${source.slice(prefix.length)}`;
        if (source === "./company-team-access" && importer?.includes("team-membership-request")) {
          return "\0mate-review:company-team-access";
        }
        return null;
      },
      load(id) {
        const prefix = "\0mate-review:";
        if (!id.startsWith(prefix)) return null;
        const key = id.slice(prefix.length);
        if (key === "company-team-access") {
          return `export function useCompanyTeamSession() { throw new Error("connected wrapper is not used in this test"); }`;
        }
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
