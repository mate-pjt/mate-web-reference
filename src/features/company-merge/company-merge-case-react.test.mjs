import assert from "node:assert/strict";
import path from "node:path";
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
    appType: "custom",
    logLevel: "silent",
    resolve: {
      alias: [
        { find: "./company-merge-access", replacement: "virtual:mate-test:access" },
        { find: "@/components/ui/button", replacement: "virtual:mate-test:button" },
        { find: "@", replacement: path.join(PROJECT_ROOT, "src") },
      ],
    },
    server: { middlewareMode: true },
    plugins: [{
      name: "mate-correction-step-mocks",
      enforce: "pre",
      resolveId(source) {
        return source === "virtual:mate-test:button" ? "\0mate-test:button" : source === "virtual:mate-test:access" ? "\0mate-test:access" : null;
      },
      load(id) {
        if (id === "\0mate-test:access") return "export function CompanyMergeAccess() { return null; }";
        if (id !== "\0mate-test:button") return null;
        return `
          import React from "react";
          export function Button({ children, onClick, type = "button", ...props }) {
            return React.createElement("button", { onClick, type, ...props }, children);
          }
        `;
      },
    }],
  });
  ({ CompanyMergeCaseClient: CaseClient } = await vite.ssrLoadModule("/src/features/company-merge/company-merge-case-client.tsx"));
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
