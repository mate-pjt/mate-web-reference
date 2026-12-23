import assert from "node:assert/strict";
import path from "node:path";
import { tmpdir } from "node:os";
import test, { after, before } from "node:test";
import { fileURLToPath } from "node:url";

import { JSDOM } from "jsdom";
import React, { act } from "react";
let createRoot;
import { createServer } from "vite";

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

let dom;
let vite;
let CaseClient;
let CurrentCase;
let routes;
let toasts;

before(async () => {
  dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", {
    url: "http://localhost/auth/company/register/document",
  });
  Object.defineProperties(globalThis, {
    window: { configurable: true, value: dom.window },
    document: { configurable: true, value: dom.window.document },
    HTMLElement: { configurable: true, value: dom.window.HTMLElement },
    MouseEvent: { configurable: true, value: dom.window.MouseEvent },
    IS_REACT_ACT_ENVIRONMENT: { configurable: true, value: true, writable: true },
  });
  ({ createRoot } = await import("react-dom/client"));
  vite = await createServer({
    root: PROJECT_ROOT,
    cacheDir: path.join(tmpdir(), "mate-merge-tests", "company-merge-case-react.test.mjs"),
    appType: "custom",
    logLevel: "silent",
    resolve: {
      alias: [
        { find: "@/components/ui/fixture-link", replacement: "virtual:mate-test:link" },
        { find: "next/image", replacement: "virtual:mate-test:image" },
        { find: "@/components/ui/figma-image", replacement: "virtual:mate-test:image" },
        { find: "./company-merge-access", replacement: "virtual:mate-test:access" },
        { find: "@/lib/fixture-aware-router", replacement: "virtual:mate-test:router" },
        { find: "@/components/ui/toast", replacement: "virtual:mate-test:toast" },
        { find: "@/components/ui/button", replacement: "virtual:mate-test:button" },
        { find: "@", replacement: path.join(PROJECT_ROOT, "src") },
      ],
    },
    server: { middlewareMode: true },
    plugins: [{
      name: "mate-correction-step-mocks",
      enforce: "pre",
      resolveId(source) {
        if (source === "virtual:mate-test:link") return "\0mate-test:link";
        if (source === "virtual:mate-test:router") return "\0mate-test:router";
        if (source === "virtual:mate-test:toast") return "\0mate-test:toast";
        if (source === "virtual:mate-test:image") return "\0mate-test:image";
        return source === "virtual:mate-test:button" ? "\0mate-test:button" : source === "virtual:mate-test:access" ? "\0mate-test:access" : null;
      },
      load(id) {
        if (id === "\0mate-test:link") return 'export default "a";';
        if (id === "\0mate-test:image") return `import React from "react"; export default function Image({ unoptimized, priority, ...props }) { return React.createElement("img", props); }`;
        if (id === "\0mate-test:router") return "export const routes = []; const router = { replace(path) { routes.push(path); }, push(path) { routes.push(path); } }; export function useRouter() { return router; }";
        if (id === "\0mate-test:toast") return "export const toasts = []; export function showToast(message) { toasts.push(message); }";
        if (id === "\0mate-test:access") return "export function CompanyMergeAccess({children}) { return children({ accountId: 1, currentCompanyId: 20, accessToken: 'test' }); }";
        if (id !== "\0mate-test:button") return null;
        return `
          import React from "react";
          export const ButtonLink = "a";
          export function Button({ children, onClick, type = "button", ...props }) {
            return React.createElement("button", { onClick, type, ...props }, children);
          }
        `;
      },
    }],
  });
  ({ CompanyMergeCaseClient: CaseClient } = await vite.ssrLoadModule("/src/features/company-merge/company-merge-case-client.tsx"));
  ({ CurrentCompanyMergeCaseAccess: CurrentCase } = await vite.ssrLoadModule("/src/features/company-merge/current-company-merge-case.tsx"));
  ({ routes } = await vite.ssrLoadModule("virtual:mate-test:router"));
  ({ toasts } = await vite.ssrLoadModule("virtual:mate-test:toast"));
});

after(async () => {
  await vite?.close();
  dom?.window.close();
});


const closed = {
  caseId: 3, revision: 4, type: "CROSS_COMPANY", status: "REVIEW_PENDING", sourceCompanyId: 10, verifiedCompanyId: 20,
  sourceCompanyName: "기존 회사", verifiedCompanyName: "인증 회사", reviewRequested: false, reviewOpening: null,
  proposal: { message: "제안합니다", proposedAt: "2026-09-01T00:00:00Z", responseDueAt: "2026-09-08T00:00:00Z" },
  members: [], manualSettings: null, manualSettingsDecision: "NOT_APPLICABLE",
  actions: { canRequest: null, canReview: false, canPropose: false, canRespondToProposal: null, canReject: false, canFinalize: false },
};
const opened = { ...closed, revision: 5, reviewOpening: { origin: "TARGET_PROPOSAL_TIMEOUT", openedAt: "2026-09-08T00:00:01Z" }, actions: { ...closed.actions, canReview: true } };
function success(data) { return { ok: true, status: 200, json: async () => ({ isSuccess: true, data }) }; }
function failure(status, code) { return { ok: false, status, json: async () => ({ isSuccess: false, code }) }; }
function button(text) { return [...document.querySelectorAll("button")].find((node) => node.textContent === text); }
async function click(node) { await act(async () => node.click()); }
async function mount(fetcher, companyId, run) {
  routes.length = 0;
  toasts.length = 0;
  const original = globalThis.fetch;
  globalThis.fetch = fetcher;
  document.getElementById("root").replaceChildren();
  const root = createRoot(document.getElementById("root"));
  try {
    await act(async () => root.render(React.createElement(CaseClient, { accessToken: "test-token", accountId: 1, companyId, caseId: 3 })));
    await run(root);
  } finally { await act(async () => root.unmount()); globalThis.fetch = original; }
}

test("pre-open target does not fetch review dependencies; refreshed timeout loads them for the first time", async () => {
  let state = closed;
  const paths = [];
  await mount(async (url) => {
    const path = new URL(url).pathname; paths.push(path);
    if (path.endsWith("/merge-cases/3")) return success(state);
    if (path.endsWith("/positions")) return success([]);
    return success({ catalogVersion: "v1", categories: [], presets: [] });
  }, 20, async () => {
    assert.equal(paths.length, 1);
    assert.match(document.body.textContent, /구성원 상세와 수동 설정을 확인할 수 없습니다/);
    state = opened;
    await click(button("최신 상태 새로고침"));
    assert.equal(paths.length, 4);
    assert.equal(paths.filter((path) => path.endsWith("/positions")).length, 1);
    assert.match(document.body.textContent, /무응답으로 검토만 자동 시작/);
    assert.match(document.body.textContent, /수락한 것은 아닙니다/);
    assert.ok(button("최신 상태 새로고침"));
  });
});

test("기존 회사가 신청한 검토 화면에는 시작 안내와 새로고침을 두지 않는다", async () => {
  const state = { ...opened, reviewOpening: { ...opened.reviewOpening, origin: "SOURCE_REQUEST" } };
  await mount(async (url) => {
    const path = new URL(url).pathname;
    if (path.endsWith("/merge-cases/3")) return success(state);
    if (path.endsWith("/positions")) return success([]);
    return success({ catalogVersion: "v1", categories: [], presets: [] });
  }, 20, async () => {
    assert.match(document.body.textContent, /들어온 통합 요청을 검토해 주세요/);
    assert.doesNotMatch(document.body.textContent, /검토가 시작됐습니다/);
    assert.equal(button("최신 상태 새로고침"), undefined);
  });
});

test("duplicate source response is sent once and stale revision refresh closes expired response actions", async () => {
  const source = { ...closed, actions: { ...closed.actions, canRequest: false, canReview: null, canRespondToProposal: true, canAppeal: null, canSubmitInquiry: null } };
  let state = source, finish;
  const posts = [];
  await mount(async (url, init) => {
    if (init?.method === "POST") {
      posts.push(JSON.parse(init.body));
      return new Promise((resolve) => { finish = resolve; });
    }
    return success(state);
  }, 10, async () => {
    const accept = button("제안 수락 · 검토 시작");
    await act(async () => { accept.click(); accept.click(); });
    assert.equal(posts.length, 1);
    assert.deepEqual(posts[0], { expectedRevision: 4, decision: "ACCEPT", reason: null });
    state = { ...source, ...opened, actions: { ...source.actions, canRespondToProposal: false } };
    await act(async () => finish(failure(409, "COMPANY_MERGE_REVISION_CONFLICT")));
    assert.equal(button("제안 수락 · 검토 시작"), undefined);
    assert.match(document.body.textContent, /최신 상태를 확인한 뒤/);
    assert.match(document.body.textContent, /무응답으로 검토만 자동 시작/);
  });
});

test("source request keeps its message after failure and only shows review after the request API succeeds", async () => {
  const source = {
    ...closed, proposal: null, requestMessage: null,
    actions: { ...closed.actions, canRequest: true, canReview: null, canAppeal: null, canSubmitInquiry: null },
  };
  const posts = [];
  await mount(async (url, init) => {
    const pathname = new URL(url).pathname;
    if (init?.method !== "POST") {
      assert.ok(pathname.endsWith("/companies/10/merge-cases/3"));
      return success(source);
    }
    const body = JSON.parse(init.body);
    posts.push({ pathname, body });
    if (posts.length === 1) return failure(503, "SERVICE_UNAVAILABLE");
    return success({
      ...source, revision: 5, reviewRequested: true, requestMessage: body.message,
      reviewOpening: { origin: "SOURCE_REQUEST", openedAt: "2026-09-08T00:00:00Z" },
      actions: { ...source.actions, canRequest: false },
    });
  }, 10, async () => {
    const message = document.querySelector("#company-merge-request-message");
    await act(async () => {
      Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype, "value").set.call(message, "기존 실적을 확인해 주세요.");
      message.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
    });
    await click(button("통합 요청하기"));
    assert.match(document.body.textContent, /작업을 처리하지 못했습니다/);
    assert.equal(message.value, "기존 실적을 확인해 주세요.");
    assert.doesNotMatch(document.querySelector("h1").textContent, /확인을 기다리고/);
    assert.deepEqual(toasts, []);
    await click(button("통합 요청하기"));
    assert.equal(posts.length, 2);
    assert.ok(posts[0].pathname.endsWith("/companies/10/merge-cases/3/request"));
    assert.deepEqual(posts[0].body, { expectedRevision: 4, message: "기존 실적을 확인해 주세요." });
    assert.deepEqual(posts[1], posts[0]);
    assert.match(document.querySelector("h1").textContent, /확인을 기다리고/);
    assert.deepEqual(toasts, ["관리자에게 통합 요청을 보냈어요!"]);
    assert.equal(button("통합 요청하기"), undefined);
    assert.equal(button("요청 취소하기"), undefined);
  });
});

test("revoked membership hides stale actions after failed authorization refresh and allows retry", async () => {
  const source = { ...closed, actions: { ...closed.actions, canRequest: false, canReview: null, canRespondToProposal: true, canAppeal: null, canSubmitInquiry: null } };
  let revoked = false;
  await mount(async (_url, init) => {
    if (init?.method === "POST") { revoked = true; return failure(403, "FORBIDDEN"); }
    return revoked ? failure(403, "FORBIDDEN") : success(source);
  }, 10, async () => {
    await click(button("제안 수락 · 검토 시작"));
    assert.match(document.body.textContent, /볼 권한이 없습니다/);
    assert.equal(button("제안 수락 · 검토 시작"), undefined);
    assert.ok(button("다시 불러오기"));
    revoked = false;
    await click(button("다시 불러오기"));
    assert.ok(button("제안 수락 · 검토 시작"));
  });
});

async function fillAppeal(value) {
  const node = document.querySelector('textarea[placeholder="다시 확인해야 할 사유를 입력해 주세요."]');
  await act(async () => {
    Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype, "value").set.call(node, value);
    node.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
  });
}

test("lost appeal retry preserves key; replay of an old rejection cannot claim protection and a new rejection gets a fresh key", async () => {
  const firstRejected = {
    ...closed, status: "REJECTED", revision: 6, rejectedAt: "2026-09-08T01:00:00Z", appealDueAt: "2026-09-11T01:00:00Z",
    rejectionOrigin: "SOURCE_PROPOSAL_DECLINED",
    actions: { ...closed.actions, canRequest: false, canReview: null, canRespondToProposal: false, canAppeal: true, canSubmitInquiry: null },
  };
  const laterRejected = { ...firstRejected, revision: 12, rejectedAt: "2026-09-09T02:00:00Z", appealDueAt: "2026-09-12T02:00:00Z", rejectionOrigin: "TARGET_REVIEW_REJECTED" };
  const posts = [];
  await mount(async (_url, init) => {
    if (init?.method !== "POST") return success(firstRejected);
    posts.push(JSON.parse(init.body));
    if (posts.length === 1) throw new TypeError("lost response");
    if (posts.length === 2) return success(laterRejected);
    return success({ ...laterRejected, revision: 13, status: "APPEAL_SUBMITTED", appealSubmittedAt: "2026-09-09T03:00:00Z", actions: { ...laterRejected.actions, canAppeal: false } });
  }, 10, async () => {
    await fillAppeal("거절을 다시 확인해 주세요");
    await click(button("이의제기 접수"));
    assert.match(document.body.textContent, /작업을 처리하지 못했습니다/);
    assert.doesNotMatch(document.body.textContent, /이의제기가 접수됐습니다/);
    await click(button("이의제기 접수"));
    assert.equal(posts[1].idempotencyKey, posts[0].idempotencyKey);
    assert.equal(posts[1].expectedRevision, 6);
    assert.match(document.body.textContent, /현재 거절에 대한 이의제기는 접수되지 않았습니다/);
    assert.doesNotMatch(document.body.textContent, /이의제기가 접수됐습니다|이의제기가 접수됐어요|확인이 끝날 때까지 기존 회사는 정리되지 않습니다/);
    assert.equal(document.querySelector('textarea[placeholder="다시 확인해야 할 사유를 입력해 주세요."]').value, "");
    await fillAppeal("거절을 다시 확인해 주세요");
    await click(button("이의제기 접수"));
    assert.notEqual(posts[2].idempotencyKey, posts[0].idempotencyKey);
    assert.equal(posts[2].expectedRevision, 12);
    assert.match(document.body.textContent, /이의제기가 접수됐어요/);
    assert.match(document.body.textContent, /확인이 끝날 때까지 기존 회사는 정리되지 않습니다/);
    assert.equal(button("이의제기 접수"), undefined);
  });
});

const reviewMember = {
  sourceMembershipId: 7, sourceAccountId: 42, displayName: "김대표",
  sourcePositionId: 1, sourcePositionType: "REPRESENTATIVE", sourcePositionName: "대표자",
  sourcePermissions: [], decision: "PENDING", targetRepresentative: null,
  targetPositionId: null, targetPositionName: null, permissionPreset: null, extraPermissions: [],
};
const reviewCase = {
  ...opened, requestMessage: null, members: [reviewMember],
  manualSettingsDecision: "PENDING",
  manualSettings: { userConfirmedIndustryCount: 2, manualCapabilityCount: 2, manualCertificationCount: 1, hasBidNoticePreference: true },
  actions: { ...opened.actions, canEditPosition: true, canManagePermissions: true, canAssignRepresentative: true,
    canDecideManualSettings: true, canApproveRepresentatives: true, canReject: true, canFinalize: false, representativeApprovalState: "NOT_REQUIRED" },
};
const definitions = { catalogVersion: "v1", categories: [], presets: [
  { role: "VIEWER", permissionCodes: [] }, { role: "AGENT", permissionCodes: ["EDIT"] }, { role: "ADMIN", permissionCodes: ["EDIT", "MANAGE"] },
] };
const positions = [{ id: 2, name: "사원", type: "CUSTOM", system: false }];
function reviewResponse(url, state) {
  const pathname = new URL(url).pathname;
  return success(pathname.endsWith("/positions") ? positions : pathname.endsWith("/merge-cases/3") ? state : definitions);
}
function tab(label) { return [...document.querySelectorAll("nav button")].find(node => node.textContent.startsWith(label)); }

test("팀원 목록은 연락처 이메일, 검토창은 해당 팀원의 Google 확인 이메일만 표시한다", async () => {
  const members = [
    { ...reviewMember, email: "lead@example.invalid", googleVerifiedEmail: "verified@example.invalid" },
    { ...reviewMember, sourceMembershipId: 8, displayName: "박사원", sourcePositionType: "CUSTOM", sourcePositionName: "사원",
      email: "staff@example.invalid", googleVerifiedEmail: null },
  ];
  let state = { ...reviewCase, members };
  await mount(async (url, init) => {
    if (init?.method !== "POST") return reviewResponse(url, state);
    assert.deepEqual(JSON.parse(init.body), { expectedRevision: 5, decision: "REJECT", draft: null });
    state = { ...state, revision: 6, members: [{ ...members[0], decision: "REJECTED" }, members[1]] };
    return success(state);
  }, 20, async () => {
    const emails = () => [...document.querySelectorAll("tbody tr td:nth-child(3)")].map(node => node.textContent);
    assert.deepEqual(emails(), ["lead@example.invalid", "staff@example.invalid"]);
    assert.doesNotMatch(document.body.textContent, /verified@/);
    await click(document.querySelector('button[aria-label="김대표 검토"]'));
    const dialog = () => document.querySelector('[role="dialog"]').textContent;
    assert.match(dialog(), /Google확인 이메일verified@example.invalid/);
    assert.doesNotMatch(dialog(), /lead@|staff@/);
    await click(button("팀원"));
    assert.match(dialog(), /Google확인 이메일verified@example.invalid/);
    assert.equal(button("승인하기").disabled, true);
    assert.equal(button("거절하기").disabled, true);
    await click(button("대표자"));
    await click(button("거절하기"));
    assert.deepEqual(emails(), ["lead@example.invalid", "staff@example.invalid"]);
    await click(document.querySelector('button[aria-label="박사원 검토"]'));
    assert.match(dialog(), /Google확인 이메일제공되지 않음/);
    assert.doesNotMatch(dialog(), /@/);
  });
});

test("연락처가 비어 있으면 확인 이메일로 대체하지 않고 검토 권한이 없는 화면에는 이메일을 표시하지 않는다", async () => {
  const member = { ...reviewMember, email: null, googleVerifiedEmail: "verified@example.invalid" };
  const state = { ...reviewCase, members: [member] };
  await mount(async (url) => reviewResponse(url, state), 20, async () => {
    assert.equal(document.querySelector("tbody td:nth-child(3)").textContent, "제공되지 않음");
    await click(document.querySelector('button[aria-label="김대표 검토"]'));
    assert.match(document.querySelector('[role="dialog"]').textContent, /verified@example.invalid/);
  });
  for (const actions of [{ canRequest: null, canReview: false }, { canRequest: false, canReview: null }]) {
    const restricted = { ...state, actions, members: [{ ...member, email: "lead@example.invalid" }] };
    await mount(async (url) => reviewResponse(url, restricted), actions.canRequest === null ? 20 : 10, async () => {
      assert.doesNotMatch(document.body.textContent, /@example\.invalid/);
    });
  }
});

test("member review keeps explicit representative choice and sends the canonical ADMIN draft once", async () => {
  let state = reviewCase;
  const posts = [];
  await mount(async (url, init) => {
    if (init?.method !== "POST") return reviewResponse(url, state);
    posts.push({ path: new URL(url).pathname, body: JSON.parse(init.body) });
    state = { ...state, revision: 6, members: [{ ...reviewMember, decision: "APPROVED", targetRepresentative: true, permissionPreset: "ADMIN" }] };
    return success(state);
  }, 20, async () => {
    assert.deepEqual([...document.querySelectorAll("th")].map(node => node.textContent), ["상태", "이름", "이메일", "기존 직급", "부여할 권한", "작업"]);
    assert.match(document.body.textContent, /제공되지 않음/);
    await click(document.querySelector('button[aria-label="김대표 검토"]'));
    assert.match(document.querySelector('[role="dialog"]').textContent, /김대표 님의/);
    assert.equal(button("승인하기").disabled, true);
    await click(button("대표자"));
    assert.equal(button("관리자").getAttribute("aria-pressed"), "true");
    assert.equal(button("관리자").disabled, true);
    await click(button("승인하기"));
    assert.equal(posts.length, 1);
    assert.equal(posts[0].path, "/api/v1/companies/20/merge-cases/3/members/7/decision");
    assert.deepEqual(posts[0].body, { expectedRevision: 5, decision: "APPROVE", draft: {
      representative: true, targetPositionId: null, targetPositionName: null, permissionPreset: "ADMIN", extraPermissionCodes: [],
    } });
    assert.equal(document.querySelector('[role="dialog"]'), null);
    assert.match(document.body.textContent, /대표자 · 관리자/);
  });
});

async function fillInput(node, value) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, "value").set.call(node, value);
    node.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
  });
}

test("member approval keeps the editor and draft during a pending request and after a failed response", async () => {
  let state = reviewCase;
  let finish;
  const posts = [];
  await mount(async (url, init) => {
    if (init?.method !== "POST") return reviewResponse(url, state);
    const body = JSON.parse(init.body);
    posts.push(body);
    if (posts.length === 1) return new Promise(resolve => { finish = resolve; });
    state = { ...state, revision: 6, members: [{
      ...reviewMember, decision: "APPROVED", targetRepresentative: false,
      targetPositionName: body.draft.targetPositionName, permissionPreset: body.draft.permissionPreset,
    }] };
    return success(state);
  }, 20, async () => {
    await click(document.querySelector('button[aria-label="김대표 검토"]'));
    await click(button("팀원"));
    assert.equal(button("승인하기").disabled, true);
    const position = document.querySelector('select[aria-label="통합 팀원 직급"]');
    assert.equal(position.value, "");
    assert.equal(position.selectedOptions[0].textContent, "함께할 팀원의 직급을 선택해 주세요.");
    assert.equal(document.querySelector('input[aria-label="새 직급 이름"]'), null);
    await act(async () => {
      position.value = "new";
      position.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
    });
    assert.equal(button("승인하기").disabled, true);
    assert.equal(position.selectedOptions[0].textContent, "+ 직접 추가하기");
    await fillInput(document.querySelector('input[aria-label="새 직급 이름"]'), "검토전용");
    assert.equal(position.closest("fieldset").querySelector('button[aria-label="입력값 지우기"]'), null);
    assert.equal(button("승인하기").disabled, false);
    await click(button("대리인"));
    await click(button("승인하기"));
    assert.ok(document.querySelector('[role="dialog"]'));
    assert.equal(button("승인 중...").disabled, true);
    await click(document.querySelector('[role="dialog"] button[aria-label="닫기"]'));
    assert.ok(document.querySelector('[role="dialog"]'));
    await act(async () => finish(failure(503, "SERVICE_UNAVAILABLE")));
    assert.match(document.querySelector('[role="dialog"] [role="alert"]').textContent, /다시 시도/);
    assert.equal(document.querySelector('input[aria-label="새 직급 이름"]').value, "검토전용");
    assert.equal(button("대리인").getAttribute("aria-pressed"), "true");
    await click(button("승인하기"));
    assert.deepEqual(posts, [posts[0], posts[0]]);
    assert.deepEqual(posts[0], { expectedRevision: 5, decision: "APPROVE", draft: {
      representative: false, targetPositionId: null, targetPositionName: "검토전용",
      permissionPreset: "AGENT", extraPermissionCodes: [],
    } });
    assert.equal(document.querySelector('[role="dialog"]'), null);
    assert.match(document.body.textContent, /검토전용 · 대리인/);
  });
});

test("member rejection only closes after success and submits a null approval draft", async () => {
  let state = reviewCase;
  const posts = [];
  await mount(async (url, init) => {
    if (init?.method !== "POST") return reviewResponse(url, state);
    posts.push(JSON.parse(init.body));
    if (posts.length === 1) return failure(503, "SERVICE_UNAVAILABLE");
    state = { ...state, revision: 6, members: [{ ...reviewMember, decision: "REJECTED" }] };
    return success(state);
  }, 20, async () => {
    await click(document.querySelector('button[aria-label="김대표 검토"]'));
    await click(button("거절하기"));
    assert.ok(document.querySelector('[role="dialog"] [role="alert"]'));
    await click(button("거절하기"));
    assert.deepEqual(posts, [
      { expectedRevision: 5, decision: "REJECT", draft: null },
      { expectedRevision: 5, decision: "REJECT", draft: null },
    ]);
    assert.equal(document.querySelector('[role="dialog"]'), null);
    assert.equal(document.querySelector("tbody tr td").textContent, "거절");
  });
});

test("member revision conflict refreshes editor data and revoked review permission does not trap the dialog", async () => {
  let state = reviewCase;
  await mount(async (url, init) => {
    if (init?.method !== "POST") return reviewResponse(url, state);
    state = {
      ...state, revision: 6,
      members: [{ ...reviewMember, displayName: "최신 팀원", sourcePositionType: "CUSTOM", sourcePositionName: "대리" }],
      actions: { ...state.actions, canReview: false, canEditPosition: false, canManagePermissions: false },
    };
    return failure(409, "COMPANY_MERGE_REVISION_CONFLICT");
  }, 20, async () => {
    await click(document.querySelector('button[aria-label="김대표 검토"]'));
    await click(button("대표자"));
    await click(button("승인하기"));
    const dialog = document.querySelector('[role="dialog"]');
    assert.match(dialog.textContent, /최신 팀원 님의/);
    assert.match(dialog.querySelector('[role="alert"]').textContent, /다른 사용자가 먼저 변경/);
    const position = dialog.querySelector('select[aria-label="통합 팀원 직급"]');
    assert.equal(position.disabled, true);
    assert.equal(position.selectedOptions[0].textContent, "새 직급 이름으로 적용");
    assert.equal(document.querySelector('input[aria-label="새 직급 이름"]').value, "대리");
    assert.equal(button("승인하기").disabled, true);
    await click(dialog.querySelector('button[aria-label="닫기"]'));
    assert.equal(document.querySelector('[role="dialog"]'), null);
  });
});

test("position bulk approval also retains its editor after failure and sends the position selector on retry", async () => {
  const sourceMembers = [7, 8].map((id) => ({
    ...reviewMember, sourceMembershipId: id, displayName: `팀원${id}`,
    sourcePositionId: 2, sourcePositionType: "CUSTOM", sourcePositionName: "사원",
  }));
  let state = { ...reviewCase, members: sourceMembers };
  const posts = [];
  await mount(async (url, init) => {
    if (init?.method !== "POST") return reviewResponse(url, state);
    const body = JSON.parse(init.body);
    posts.push({ path: new URL(url).pathname, body });
    if (posts.length === 1) return failure(503, "SERVICE_UNAVAILABLE");
    state = { ...state, revision: 6, members: sourceMembers.map(member => ({
      ...member, decision: "APPROVED", targetRepresentative: false, targetPositionId: 2,
      targetPositionName: null, permissionPreset: "AGENT",
    })) };
    return success(state);
  }, 20, async () => {
    await click([...document.querySelectorAll("summary")].find(node => node.textContent.startsWith("팀원 일괄 검토")));
    const select = document.querySelector('select[aria-label="기존 회사 직급"]');
    await act(async () => {
      select.value = "2";
      select.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
    });
    await click(button("편집 후 승인"));
    await click(button("대리인"));
    await click(button("승인하기"));
    assert.ok(document.querySelector('[role="dialog"] [role="alert"]'));
    assert.equal(button("대리인").getAttribute("aria-pressed"), "true");
    await click(button("승인하기"));
    assert.deepEqual(posts, [posts[0], posts[0]]);
    assert.equal(posts[0].path, "/api/v1/companies/20/merge-cases/3/members/decision");
    assert.deepEqual(posts[0].body, {
      expectedRevision: 5, sourcePositionId: 2, sourceMembershipIds: [], decision: "APPROVE",
      draft: { representative: false, targetPositionId: 2, targetPositionName: null, permissionPreset: "AGENT", extraPermissionCodes: [] },
    });
    assert.equal(document.querySelector('[role="dialog"]'), null);
    assert.equal(document.querySelectorAll("tbody tr").length, 2);
    assert.ok([...document.querySelectorAll("tbody tr")].every(row => row.textContent.includes("사원 · 대리인")));
  });
});

test("company information decisions retain the selected tab and finalization still requires server capability", async () => {
  let state = { ...reviewCase, members: [{ ...reviewMember, decision: "REJECTED" }] };
  const posts = [];
  await mount(async (url, init) => {
    if (init?.method !== "POST") return reviewResponse(url, state);
    posts.push(JSON.parse(init.body));
    state = { ...state, revision: state.revision + 1, manualSettingsDecision: "SKIP" };
    return success(state);
  }, 20, async () => {
    await click(tab("회사 정보"));
    await click(button("가져오지 않기"));
    assert.equal(tab("회사 정보").getAttribute("aria-current"), "step");
    assert.ok(button("결정 변경하기"));
    assert.match(document.body.textContent, /마지막 단계로 이동하여 통합을 최종 마무리해 주세요\./);
    assert.deepEqual(posts[0], { expectedRevision: 5, decision: "SKIP" });
    assert.equal(tab("회사 통합").textContent, "회사 통합");
    await click(tab("회사 통합"));
    assert.equal(tab("회사 통합").textContent, "회사 통합");
    assert.match(document.body.textContent, /함께할 팀원 없음/);
    assert.match(document.body.textContent, /가져올 회사정보 없음/);
    assert.equal(button("검토 결과대로 통합하기").disabled, true);
    assert.equal(posts.length, 1);
  });
});

const transferred = "업종2개, 시공능력 2건, 공공인증 1건, 공고선호 있음";
for (const [lead, worker, settings, names, summary] of [
  ["APPROVED", "APPROVED", "TRANSFER", "김대표(대표), 이팀원(사원)", transferred],
  ["APPROVED", "REJECTED", "SKIP", "김대표(대표)", "가져올 회사정보 없음"],
  ["APPROVED", "REJECTED", "TRANSFER", "김대표(대표)", transferred],
  ["REJECTED", "REJECTED", "TRANSFER", "함께할 팀원 없음", transferred],
]) {
  test(`최종 요약에 승인된 팀원과 회사 정보 결정을 함께 표시한다 (${lead}, ${worker}, ${settings})`, async () => {
    const state = {
      ...reviewCase, manualSettingsDecision: settings, actions: { ...reviewCase.actions, canFinalize: true },
      members: [
        { ...reviewMember, decision: lead, targetRepresentative: true },
        { ...reviewMember, sourceMembershipId: 8, sourceAccountId: 43, displayName: "이팀원",
          sourcePositionType: "CUSTOM", sourcePositionName: "대리", sourcePositionId: 3,
          decision: worker, targetRepresentative: false, targetPositionId: 2 },
      ],
    };
    await mount(async url => reviewResponse(url, state), 20, async () => {
      const completed = () => document.querySelector('nav[aria-label="회사 통합 검토 단계"]').textContent.match(/검토완료/g)?.length;
      assert.equal(completed(), 2);
      assert.equal(tab("회사 통합").textContent, "회사 통합");
      await click(tab("회사 통합"));
      assert.equal(completed(), 3);
      assert.equal(tab("회사 통합").textContent, "회사 통합검토완료");
      const section = button("검토 결과대로 통합하기").closest("section");
      assert.deepEqual([...section.querySelectorAll("dd")].map(item => item.textContent), ["인증 회사", names, summary]);
    });
  });
}

async function preview(frameId, run) {
  const { FigmaMerge } = await vite.ssrLoadModule("/src/features/reference-preview/figma-merge.tsx");
  const root = createRoot(document.getElementById("root"));
  try {
    await act(async () => root.render(React.createElement(FigmaMerge, { frameId })));
    await run();
  } finally { await act(async () => root.unmount()); }
}

for (const [frameId, target, showHelp] of [
  ["3046:53262", "미인증 회사", false],
  ["3043:58978", "새 인증 회사", true],
]) {
  test(`검토 중인 시안을 바로 열어 취소하면 ${target} 대상의 신청 화면으로 돌아간다`, async () => {
    await preview(frameId, async () => {
      const checkCompanies = expected => {
        const badges = [...document.querySelectorAll("span")].filter(el => /^(미인증 회사|새 인증 회사)$/.test(el.textContent));
        assert.deepEqual(badges.map(el => el.textContent), ["미인증 회사", expected]);
        assert.ok(badges[1].classList.contains(expected === "새 인증 회사" ? "text-primary-400" : "text-grayscale-700"));
        assert.equal(document.querySelector('a[href="/preview/qna"]').closest(".invisible") === null, showHelp);
      };
      checkCompanies("미인증 회사");
      await click(button("요청 취소하기"));
      checkCompanies(target);
      await click(button("통합 요청하기"));
      checkCompanies("미인증 회사");
    });
  });
}

test("시안 미리보기에서 요청 취소 후에 발송 알림이 남지 않고 거절 시 회사 찾기로 연결한다", async () => {
  await preview("3043:58792", async () => {
    assert.match(document.body.textContent, /궁금한점이 있나요\?/);
    await click(button("통합 요청하기"));
    assert.match(document.body.textContent, /관리자에게 통합 요청을 보냈어요!/);
    await click(button("요청 취소하기"));
    assert.doesNotMatch(document.body.textContent, /관리자에게 통합 요청을 보냈어요!/);
    assert.ok(button("통합 요청하기"));
  });
  await preview("3298:52565", async () => {
    assert.equal(document.querySelector('a[href="/preview/frames/3162-52186"]').textContent, "다른 회사 찾기");
  });
});

test("네 명을 승인한 미리보기에서 개인별 직급과 역할을 보존하고 실제 선택을 최종 요약에 표시한다", async () => {
  await preview("3068:61189", async () => {
    const rows = () => [...document.querySelectorAll("tbody tr")];
    const edit = index => click(rows()[index].querySelector("button"));
    const position = () => document.querySelector('select[aria-label="통합 팀원 직급"]');
    const close = () => click(document.querySelector('[role="dialog"] button[aria-label="닫기"]'));
    const names = ["김용찬", "김인중", "이혜원", "홍지훈"];
    assert.deepEqual(rows().map(row => row.cells[1].textContent), names);

    await edit(1);
    await act(async () => {
      position().value = "부장";
      position().dispatchEvent(new dom.window.Event("change", { bubbles: true }));
    });
    await click(button("대리인"));
    await click(button("승인하기"));
    assert.equal(rows()[1].cells[4].textContent, "부장 · 대리인");
    await edit(2);
    assert.equal(position().value, "사원");
    assert.equal(button("뷰어").getAttribute("aria-pressed"), "true");
    assert.match(document.querySelector('[role="dialog"]').textContent, /이혜원/);
    await click(button("대표자"));
    await click(button("승인하기"));
    await edit(2);
    assert.equal(position(), null);
    assert.equal(button("관리자").getAttribute("aria-pressed"), "true");
    await close();
    await edit(1);
    assert.equal(position().value, "부장");
    assert.equal(button("대리인").getAttribute("aria-pressed"), "true");
    await click(button("대표자"));
    await close();
    await click(button("다음으로 이동하기"));
    await click(button("인증 회사로 가져오기"));
    await click(button("마지막 단계로 이동하기"));
    assert.equal(document.querySelectorAll("dl dd")[1].textContent,
      "김용찬(대표), 김인중(부장), 이혜원(대표), 홍지훈(사원)");
  });
});

test("미리보기에서 거절 뒤 다시 검토하면 기존 사원의 직급과 뷰어 기본값으로 돌아간다", async () => {
  await preview("3068:61189", async () => {
    const edit = () => click(document.querySelectorAll("tbody tr")[1].querySelector("button"));
    const position = () => document.querySelector('select[aria-label="통합 팀원 직급"]');
    await edit();
    await act(async () => {
      position().value = "부장";
      position().dispatchEvent(new dom.window.Event("change", { bubbles: true }));
    });
    await click(button("대리인"));
    await click(button("승인하기"));
    await edit();
    await click(button("대표자"));
    await click(button("거절하기"));
    assert.equal(document.querySelectorAll("tbody tr")[1].cells[4].textContent, "권한 미부여");
    await edit();
    assert.equal(position()?.value, "사원");
    assert.equal(button("뷰어").getAttribute("aria-pressed"), "true");
    await click(button("승인하기"));
    await click(button("다음으로 이동하기"));
    await click(button("인증 회사로 가져오기"));
    await click(button("마지막 단계로 이동하기"));
    assert.equal(document.querySelectorAll("dl dd")[1].textContent,
      "김용찬(대표), 김인중(사원), 이혜원(사원), 홍지훈(사원)");
  });
});

test("통합 검토 시안에서 팀원은 직급을 선택하고 대표자에게만 관리자 권한 자동 적용 안내를 표시한다", async () => {
  await preview("3072:57004", async () => {
    const notice = /대표자는 대표자 직급과 관리자 전체 권한이 자동으로 적용돼요/;
    const position = () => document.querySelector('select[aria-label="통합 팀원 직급"]');
    const checkTeamMember = () => {
      assert.equal(button("팀원").getAttribute("aria-pressed"), "true");
      assert.doesNotMatch(document.querySelector('[role="dialog"]').textContent, notice);
      assert.equal(position().value, "");
      assert.equal(position().selectedOptions[0].textContent, "함께할 팀원의 직급을 선택해 주세요.");
      assert.equal(button("뷰어").getAttribute("aria-pressed"), "true");
      assert.equal(button("승인하기").disabled, true);
      assert.equal(button("거절하기").disabled, true);
    };
    checkTeamMember();
    await click(button("대표자"));
    assert.match(document.querySelector('[role="dialog"]').textContent, notice);
    assert.equal(position(), null);
    assert.equal(button("관리자").getAttribute("aria-pressed"), "true");
    assert.equal(button("승인하기").disabled, false);
    await click(button("팀원"));
    checkTeamMember();
  });
});

test("기존 대표자는 검토 전과 거절 후 모두 명시적으로 소속 형태를 선택해야 승인할 수 있다", async () => {
  await preview("3052:55919", async () => {
    const edit = () => click(document.querySelector("tbody tr button"));
    const unselected = () => {
      assert.equal(button("팀원").getAttribute("aria-pressed"), "false");
      assert.equal(button("대표자").getAttribute("aria-pressed"), "false");
      assert.equal(button("승인하기").disabled, true);
      assert.equal(button("거절하기").disabled, false);
      assert.equal(button("관리자").getAttribute("aria-pressed"), "false");
      assert.equal(button("대리인").disabled, true);
      assert.match(document.querySelector('[role="dialog"]').textContent, /기존 대표자의 최종 소속 형태를 선택해 주세요/);
    };
    await edit();
    unselected();
    await click(button("팀원"));
    assert.equal(button("승인하기").disabled, true);
    const position = document.querySelector('select[aria-label="통합 팀원 직급"]');
    await act(async () => {
      position.value = "부장";
      position.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
    });
    await click(button("거절하기"));
    await edit();
    unselected();
    await click(button("대표자"));
    assert.equal(button("관리자").getAttribute("aria-pressed"), "true");
    assert.equal(button("승인하기").disabled, false);
    await click(button("승인하기"));
    await edit();
    assert.equal(button("대표자").getAttribute("aria-pressed"), "true");
    assert.equal(button("관리자").getAttribute("aria-pressed"), "true");
  });
});

test("공개 거절 완료 시안은 빈 목록과 완료 안내를 한 번만 보여 준다", async () => {
  const { findFigmaFrame, implementedFrames } = await vite.ssrLoadModule("/src/data/reference-preview/figma-coverage.ts");
  const frameId = "4085:68709";
  assert.equal(findFigmaFrame(frameId)?.category, "07");
  assert.ok(implementedFrames.has(frameId));
  assert.equal(implementedFrames.has("3077:129182"), false);
  await preview(frameId, async () => {
    assert.equal(document.querySelector("h1").textContent, "아직 들어온 통합 요청이 없어요!");
    assert.deepEqual([...document.querySelectorAll('[role="status"]')].map(el => el.textContent), ["통합 요청을 거절했어요!"]);
  });
});

test("미리보기에서 현재 단계까지 검토 완료를 표시하고, 거절 사유를 지우면 제출할 수 없다", async () => {
  await preview("3070:62541", async () => {
    const count = () => document.body.textContent.match(/검토완료/g)?.length;
    assert.equal(count(), 1);
    await click(button("인증 회사로 가져오기"));
    assert.equal(count(), 2);
    await click(button("마지막 단계로 이동하기"));
    assert.equal(count(), 3);
    await click(button("통합 요청 거절하기"));
    const dialog = document.querySelector('[role="dialog"]');
    assert.match(dialog.textContent, /잠시만요! 거절 사유를 알려주세요\./);
    await fillRejectionReason("확인");
    assert.match(dialog.textContent, /2\/150/);
    await click(dialog.querySelector('[aria-label="거절 사유 지우기"]'));
    assert.equal(button("거절하기").disabled, true);
    await fillRejectionReason("다른 업체의 신청입니다.");
    await click(button("거절하기"));
    assert.equal(document.querySelector('[role="dialog"]'), null);
    assert.deepEqual([...document.querySelectorAll('[role="status"]')].map(el => el.textContent), ["통합 요청을 거절했어요!"]);
  });
});

const reviewerRejected = {
  ...reviewCase, status: "REJECTED", revision: 6, rejectionOrigin: "TARGET_REVIEW_REJECTED",
  actions: { ...reviewCase.actions, canReview: false, canReject: false },
};

test("인증 회사가 요청을 거절하면 완료를 한 번 알리고, 재조회에서 거절된 요청은 빈 목록으로 표시한다", async () => {
  const posts = [];
  const pending = Promise.withResolvers();
  const queries = [];
  await mount(async (url, init) => {
    const path = new URL(url).pathname;
    if (init?.method === "POST") {
      posts.push([path, JSON.parse(init.body)]);
      return pending.promise;
    }
    if (path.endsWith("/current")) {
      queries.push(path);
      return success(reviewerRejected);
    }
    return reviewResponse(url, reviewCase);
  }, 20, async (root) => {
    await click(tab("회사 통합"));
    await click(button("통합 요청 거절하기"));
    await fillRejectionReason("  다른 회사입니다.  ");
    await click(button("거절하기"));
    assert.deepEqual(posts, [["/api/v1/companies/20/merge-cases/3/rejection", { expectedRevision: 5, reason: "다른 회사입니다." }]]);
    assert.deepEqual(routes, []);
    assert.deepEqual(toasts, []);
    await act(async () => pending.resolve(success(reviewerRejected)));
    assert.deepEqual(routes, ["/my/company-merge"]);
    assert.deepEqual(toasts, ["통합 요청을 거절했어요!"]);
    for (let key = 0; key < 2; key++) {
      await act(async () => root.render(React.createElement(CurrentCase, { key })));
      assert.equal(document.querySelector("h1")?.textContent, "아직 들어온 통합 요청이 없어요!");
      assert.equal(document.querySelector('[role="dialog"]'), null);
    }
    assert.deepEqual(queries, Array(2).fill("/api/v1/companies/20/merge-cases/current"));
    assert.deepEqual(routes, ["/my/company-merge"]);
    assert.deepEqual(toasts, ["통합 요청을 거절했어요!"]);
  });
});

test("신청 회사의 이의제기와 상대 회사의 제안 거절, 새 요청은 상세를 열어 확인할 수 있다", async () => {
  for (const state of [
    { ...reviewerRejected, sourceCompanyId: 20, verifiedCompanyId: 10, actions: { canRequest: false, canAppeal: true, canReview: null } },
    { ...reviewerRejected, rejectionOrigin: "SOURCE_PROPOSAL_DECLINED" },
    { ...reviewCase, caseId: 9 },
  ]) {
    await mount(async (url) => new URL(url).pathname.endsWith("/current") ? success(state) : reviewResponse(url, reviewCase), 20, async (root) => {
      await act(async () => root.render(React.createElement(CurrentCase)));
      assert.deepEqual(routes, ["/my/company-merge/" + state.caseId + "?companyId=20"]);
      assert.deepEqual(toasts, []);
    });
  }
});

async function fillRejectionReason(value) {
  const reason = document.querySelector('textarea[aria-label="통합 거절 사유"]');
  await act(async () => {
    Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype, "value").set.call(reason, value);
    reason.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
  });
}

test("reject dialog requires a reason and keeps conflict error visible without inventing success", async () => {
  let state = reviewCase;
  const posts = [];
  await mount(async (url, init) => {
    if (init?.method !== "POST") return reviewResponse(url, state);
    posts.push(JSON.parse(init.body));
    state = { ...state, revision: 6, actions: { ...state.actions, canReject: false } };
    return failure(409, "COMPANY_MERGE_REVISION_CONFLICT");
  }, 20, async () => {
    await click(tab("회사 통합"));
    await click(button("통합 요청 거절하기"));
    assert.equal(button("거절하기").disabled, true);
    const reason = document.querySelector('textarea[aria-label="통합 거절 사유"]');
    assert.equal(reason.maxLength, 150);
    const dialog = reason.closest('[role="dialog"]');
    assert.match(dialog.textContent, /잠시만요! 거절 사유를 알려주세요\./);
    assert.doesNotMatch(dialog.textContent, /검토한 내용이 지워지고/);
    await fillRejectionReason("입력");
    assert.match(dialog.textContent, /2\/150/);
    await click(dialog.querySelector('[aria-label="거절 사유 지우기"]'));
    assert.match(dialog.textContent, /0\/150/);
    assert.equal(button("거절하기").disabled, true);
    await fillRejectionReason("다른 회사의 통합 요청입니다.");
    await click(button("거절하기"));
    assert.deepEqual(posts, [{ expectedRevision: 5, reason: "다른 회사의 통합 요청입니다." }]);
    assert.ok(document.querySelector('[role="dialog"] [role="alert"]'));
    assert.equal(button("거절하기").disabled, true);
    assert.equal(reason.value, "다른 회사의 통합 요청입니다.");
    assert.deepEqual(routes, []);
    assert.deepEqual(toasts, []);
  });
});

const sourceRequest = {
  ...closed, proposal: null, reviewRequested: true, revision: 5, requestMessage: "확인해 주세요.",
  reviewOpening: { origin: "SOURCE_REQUEST", openedAt: "2026-09-08T00:00:00Z" },
  requestRound: { roundId: 81, status: "ACTIVE", sentAt: "2026-09-08T00:00:00Z", message: "확인해 주세요." },
  actions: { canRequest: false, canReview: null, canWithdrawRequest: true, canResendRequest: false, canSubmitInquiry: true },
};
const withdrawn = {
  ...sourceRequest, revision: 6, reviewOpening: null, reviewRequested: false, requestMessage: null,
  requestRound: { ...sourceRequest.requestRound, status: "WITHDRAWN" },
  actions: { ...sourceRequest.actions, canWithdrawRequest: false, canResendRequest: true },
};
const roundPath = "/api/v1/companies/10/merge-cases/3/request-rounds/81";

async function editRequest(value) {
  const message = document.querySelector("#company-merge-request-message");
  await act(async () => {
    Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype, "value").set.call(message, value);
    message.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
  });
}

test("이전 요청을 철회한 뒤 받은 제안은 응답 권한과 무관하게 요청 양식 대신 표시한다", async () => {
  for (const [status, canRespondToProposal] of [["ACTIVE", true], ["ACTIVE", false], [null, true]]) {
    await mount(async () => success({
      ...withdrawn, proposal: closed.proposal,
      proposalRound: status && { ...withdrawn.requestRound, status },
      actions: { ...withdrawn.actions, canResendRequest: false, canRespondToProposal },
    }), 10, async () => {
      assert.equal(button("제안 수락 · 검토 시작").disabled, !canRespondToProposal);
      assert.ok(!button("통합 요청하기"));
      assert.equal(document.querySelector("h1").textContent, "우리 회사의 통합 요청을 확인해 주세요!");
    });
  }
});

test("대체되거나 철회된 제안은 숨기고 현재 신청 화면에는 새로고침을 두지 않는다", async () => {
  for (const [state, status, action] of [[sourceRequest, "SUPERSEDED", "요청 취소하기"], [withdrawn, "WITHDRAWN", "통합 요청하기"]]) {
    await mount(async () => success({
      ...state, proposal: closed.proposal, proposalRound: { ...state.requestRound, status },
    }), 10, async () => {
      assert.doesNotMatch(document.body.textContent, /제안합니다/);
      assert.equal(button(action).disabled, false);
      assert.equal(button("최신 상태 새로고침"), undefined);
    });
  }
});

test("제안에 답했거나 응답 기한이 지난 경우에는 이전 신청 대신 제안 검토 경위를 보여 준다", async () => {
  for (const [status, origin, notice] of [
    ["RESPONDED", "SOURCE_ACCEPTED", /제안을 수락하여 검토가 시작/],
    ["EXPIRED", "TARGET_PROPOSAL_TIMEOUT", /무응답으로 검토만 자동 시작/],
  ]) {
    await mount(async () => success({
      ...withdrawn, proposal: closed.proposal, proposalRound: { ...withdrawn.requestRound, status },
      reviewOpening: { ...opened.reviewOpening, origin },
    }), 10, async () => {
      assert.equal(document.querySelector("h1").textContent, "우리 회사의 통합 요청을 확인해 주세요!");
      assert.match(document.body.textContent, notice);
      assert.match(document.body.textContent, /제안합니다/);
      assert.ok(!button("제안 수락 · 검토 시작"));
      assert.ok(!button("통합 요청하기"));
    });
  }
});

test("신청을 한 번만 철회한 뒤 같은 회차에 재신청하고 서버가 확정한 내용만 표시한다", async () => {
  let state = sourceRequest;
  const posts = [];
  await mount(async (url, init) => {
    if (init?.method === "POST") {
      posts.push([new URL(url).pathname, JSON.parse(init.body)]);
      state = posts.length === 1 ? withdrawn : {
        ...sourceRequest, revision: 7, requestMessage: "새 요청",
        requestRound: { ...sourceRequest.requestRound, roundId: 82, message: "새 요청" },
      };
    }
    return success(state);
  }, 10, async () => {
    const cancel = button("요청 취소하기");
    assert.ok(cancel);
    await act(async () => { cancel.click(); cancel.click(); });
    assert.deepEqual(posts, [[roundPath + "/withdrawals", { expectedRevision: 5 }]]);
    assert.equal(button("요청 취소하기"), undefined);
    assert.deepEqual(toasts, []);
    await editRequest("  새 요청  ");
    await click(button("통합 요청하기"));
    const [path, { commandId, ...body }] = posts[1];
    assert.equal(path, roundPath + "/resends");
    assert.match(commandId, /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/);
    assert.deepEqual(body, { expectedRevision: 6, message: "새 요청" });
    assert.match(document.body.textContent, /전달메시지새 요청/);
    assert.ok(button("요청 취소하기"));
    assert.deepEqual(toasts, ["관리자에게 통합 요청을 보냈어요!"]);
  });
});

test("회차나 철회 권한이 없거나 검토가 진행되면 이전 회차를 취소할 수 없다", async () => {
  for (const state of [
    { ...sourceRequest, requestRound: null },
    { ...sourceRequest, requestRound: { ...sourceRequest.requestRound, status: "EXPIRED" } },
    { ...sourceRequest, actions: { ...sourceRequest.actions, canWithdrawRequest: false } },
  ]) {
    await mount(async () => success(state), 10, async () => {
      assert.equal(button("요청 취소하기"), undefined);
      assert.match(document.body.textContent, /검토 중/);
    });
  }
  let reads = 0;
  await mount(async (_url, init) => {
    if (init?.method === "POST") return failure(409, "COMPANY_MERGE_REVISION_CONFLICT");
    return success(++reads === 1 ? sourceRequest : { ...sourceRequest, actions: { ...sourceRequest.actions, canWithdrawRequest: false } });
  }, 10, async () => {
    await click(button("요청 취소하기"));
    assert.equal(button("요청 취소하기"), undefined);
    assert.match(document.body.textContent, /최신 상태를 확인한 뒤/);
    assert.deepEqual(toasts, []);
    await click(button("최신 상태 새로고침"));
    assert.doesNotMatch(document.body.textContent, /최신 상태를 확인한 뒤/);
  });
});

test("재신청 응답 유실 후 최신 상태를 먼저 읽고 같은 요청만 원래 번호로 재시도한다", async () => {
  const posts = [];
  let reads = 0;
  await mount(async (url, init) => {
    if (init?.method !== "POST") { reads++; return success(withdrawn); }
    posts.push([new URL(url).pathname, JSON.parse(init.body)]);
    if (posts.length === 1) throw new TypeError("응답 유실");
    if (posts.length === 2) return failure(503, "SERVICE_UNAVAILABLE");
    return success(sourceRequest);
  }, 10, async () => {
    await editRequest("첫 요청");
    await click(button("통합 요청하기"));
    assert.equal(reads, 2);
    assert.deepEqual(toasts, []);
    await click(button("통합 요청하기"));
    assert.equal(reads, 3);
    assert.deepEqual(posts[1], posts[0]);
    await editRequest("수정한 요청");
    await click(button("통합 요청하기"));
    assert.notEqual(posts[2][1].commandId, posts[0][1].commandId);
    assert.equal(posts[2][1].message, "수정한 요청");
  });
});

test("철회 응답을 받지 못해도 서버에서 이미 철회했다면 신청 화면으로 돌아간다", async () => {
  let posts = 0;
  await mount(async (_url, init) => {
    if (init?.method === "POST") { posts++; return failure(500, "SERVER_ERROR"); }
    return success(posts ? withdrawn : sourceRequest);
  }, 10, async () => {
    await click(button("요청 취소하기"));
    assert.equal(button("요청 취소하기"), undefined);
    assert.equal(button("통합 요청하기").disabled, false);
    assert.equal(posts, 1);
    assert.deepEqual(toasts, []);
  });
});

test("검토자가 거절한 통합의 사유와 이의제기 기한을 보며 다른 회사를 찾을 수 있다", async () => {
  await mount(async () => success({
    ...sourceRequest, status: "REJECTED", rejectionOrigin: "TARGET_REVIEW_REJECTED",
    rejectionReason: "사업자 정보를 확인해 주세요.", appealDueAt: "2026-09-11T00:00:00Z",
    actions: { ...sourceRequest.actions, canWithdrawRequest: false, canAppeal: true },
  }), 10, async () => {
    assert.equal(document.querySelector("h1").textContent, "관리자가 통합 요청을 거절했어요!");
    assert.match(document.body.textContent, /거절 사유사업자 정보를 확인해 주세요/);
    assert.match(document.body.textContent, /3일 내 접수하면 정리가 보류/);
    assert.ok(button("이의제기 접수"));
    assert.equal(button("요청 취소하기"), undefined);
    assert.equal(button("통합 요청하기"), undefined);
    await click(button("다른 회사 찾기"));
    assert.deepEqual(routes, ["/auth/company/find?entry=my"]);
  });
});

const unrequested = {
  ...withdrawn, requestRound: null,
  actions: { ...withdrawn.actions, canRequest: true, canResendRequest: false },
};

test("통합 신청·재신청·취소 전에 사건이 사라지면 상세 재시도 없이 목록으로 이동한다", async () => {
  for (const [initial, action, destination] of [
    [unrequested, "통합 요청하기", "/api/v1/companies/10/merge-cases/3/request"],
    [withdrawn, "통합 요청하기", roundPath + "/resends"],
    [sourceRequest, "요청 취소하기", roundPath + "/withdrawals"],
  ]) {
    const calls = [];
    await mount(async (url, init) => {
      calls.push([init?.method ?? "GET", new URL(url).pathname]);
      return init?.method === "POST" ? failure(404, "COMPANY_MERGE_CASE_NOT_FOUND") : success(initial);
    }, 10, async () => {
      await click(button(action));
      assert.deepEqual(calls, [["GET", "/api/v1/companies/10/merge-cases/3"], ["POST", destination]]);
      assert.deepEqual(routes, ["/my/company-merge"]);
      assert.deepEqual(toasts, []);
    });
  }
});

test("재신청 응답과 자동 재조회를 놓쳐도 다시 불러와 접수를 확인하면 이전 실패 안내를 지운다", async () => {
  let reads = 0;
  await mount(async (_url, init) => {
    if (init?.method === "POST" || ++reads === 2) throw new TypeError("연결 끊김");
    return success(reads === 1 ? withdrawn : { ...sourceRequest, revision: 7 });
  }, 10, async () => {
    await click(button("통합 요청하기"));
    await click(button("다시 불러오기"));
    assert.equal(document.querySelector("h1").textContent, "관리자가 확인을 기다리고 있어요!");
    assert.doesNotMatch(document.body.textContent, /작업을 처리하지 못했습니다/);
    assert.deepEqual(toasts, []);
  });
});

test("신청과 자동 재조회가 연달아 실패하면 같은 신청의 원문과 재신청 명령 번호를 유지한다", async () => {
  for (const initial of [unrequested, withdrawn]) {
    const posts = [];
    let reads = 0;
    await mount(async (url, init) => {
      if (init?.method !== "POST") {
        if (++reads === 2) throw new TypeError("상세 재조회 중 연결 끊김");
        return success(initial);
      }
      posts.push([new URL(url).pathname, JSON.parse(init.body)]);
      if (posts.length === 1) throw new TypeError("신청 중 연결 끊김");
      return success(sourceRequest);
    }, 10, async () => {
      const draft = "  새로 확인할 내용\n두 번째 줄  ";
      await editRequest(draft);
      await click(button("통합 요청하기"));
      assert.equal(reads, 2);
      assert.ok(button("다시 불러오기"));
      assert.deepEqual(toasts, []);
      await click(button("다시 불러오기"));
      assert.doesNotMatch(document.body.textContent, /작업을 처리하지 못했습니다/);
      assert.equal(document.querySelector("#company-merge-request-message").value, draft);
      await click(button("통합 요청하기"));
      assert.equal(posts.length, 2);
      assert.deepEqual(posts[1], posts[0]);
      if (initial.requestRound) assert.ok(posts[0][1].commandId);
      assert.deepEqual(toasts, ["관리자에게 통합 요청을 보냈어요!"]);
    });
  }
});

test("계정·회사·사건·회차·버전이 바뀌면 이전 메시지와 명령 번호를 재사용하지 않는다", async () => {
  for (const change of [{ accountId: 2 }, { companyId: 11 }, { caseId: 4 }, { roundId: 83 }, { revision: 7 }]) {
    let state = withdrawn;
    const posts = [];
    await mount(async (_url, init) => {
      if (init?.method !== "POST") return success(state);
      posts.push(JSON.parse(init.body));
      throw new TypeError("응답 유실");
    }, 10, async root => {
      await editRequest("기존 요청");
      await click(button("통합 요청하기"));
      const { accountId = 1, companyId = 10, caseId = 3, roundId = 81, revision = 6 } = change;
      state = { ...state, sourceCompanyId: companyId, caseId, revision, requestRound: { ...state.requestRound, roundId } };
      if (change.revision || change.roundId) await click(button("최신 상태 새로고침"));
      else await act(async () => root.render(React.createElement(CaseClient, { accessToken: "test-token", accountId, companyId, caseId })));
      assert.equal(document.querySelector("#company-merge-request-message").value, "");
      await editRequest("기존 요청");
      await click(button("통합 요청하기"));
      assert.notEqual(posts[1].commandId, posts[0].commandId);
    });
  }
});

test("검토 시작 정보가 명시적으로 비었으면 신청 이력이 있어도 검토 중으로 표시하지 않는다", async () => {
  await mount(async () => success({ ...withdrawn, reviewRequested: true }), 10, async () => {
    assert.doesNotMatch(document.body.textContent, /검토 중/);
    assert.equal(button("통합 요청하기").disabled, false);
    assert.equal(button("요청 취소하기"), undefined);
  });
  await mount(async () => success({ ...sourceRequest, reviewOpening: undefined }), 10, async () => {
    assert.match(document.body.textContent, /검토 중/);
    assert.ok(button("요청 취소하기"));
  });
});

test("제안을 거절한 화면에는 새로고침을 남기고 신청이 거절된 화면에서는 숨긴다", async () => {
  for (const [rejectionOrigin, reviewOpening, visible] of [
    ["SOURCE_PROPOSAL_DECLINED", null, true],
    ["TARGET_REVIEW_REJECTED", sourceRequest.reviewOpening, false],
  ]) {
    await mount(async () => success({ ...sourceRequest, status: "REJECTED", rejectionOrigin, reviewOpening }), 10, async () => {
      assert.equal(Boolean(button("최신 상태 새로고침")), visible);
    });
  }
});

test("거절된 통합 요청의 접힌 검토 상세를 열면 시작 경위와 시각을 확인할 수 있다", async () => {
  for (const reviewOpening of [sourceRequest.reviewOpening, null]) {
    await mount(async () => success({
      ...sourceRequest, status: "REJECTED", rejectionOrigin: "TARGET_REVIEW_REJECTED",
      rejectionReason: "다른 회사예요.", reviewOpening,
    }), 10, async () => {
      const details = document.querySelector("details");
      if (!reviewOpening) return assert.equal(details, null);
      assert.equal(details.open, false);
      await click(details.querySelector("summary"));
      assert.equal(details.open, true);
      assert.match(details.textContent, /기존 회사의 신청으로 검토가 시작됐습니다/);
      const openedAt = new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(reviewOpening.openedAt));
      assert.ok(details.textContent.includes(openedAt));
    });
  }
});
