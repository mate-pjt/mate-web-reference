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
let Proposal, SourceStatusView, ChoiceStep, ReviewOpeningNotice, isReviewOpen;

function SourceStatus(props) {
  const [message, onMessage] = React.useState(props.mergeCase.requestMessage ?? "");
  return React.createElement(SourceStatusView, { ...props, message, onMessage });
}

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
    cacheDir: path.join(tmpdir(), "mate-merge-tests", "company-merge-proposal-react.test.mjs"),
    appType: "custom",
    logLevel: "silent",
    resolve: {
      alias: [
        { find: "@/components/ui/figma-image", replacement: "virtual:mate-test:image" },
        { find: "@/components/ui/button", replacement: "virtual:mate-test:button" },
        { find: "@", replacement: path.join(PROJECT_ROOT, "src") },
      ],
    },
    server: { middlewareMode: true },
    plugins: [{
      name: "mate-correction-step-mocks",
      enforce: "pre",
      resolveId(source) {
        if (source === "virtual:mate-test:image") return "\0mate-test:image";
        return source === "virtual:mate-test:button" ? "\0mate-test:button" : null;
      },
      load(id) {
        if (id === "\0mate-test:image") return `import React from "react"; export default function Image({ unoptimized, priority, ...props }) { return React.createElement("img", props); }`;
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
  ({ CompanyMergeProposal: Proposal, ReviewOpeningNotice, isCompanyMergeReviewOpen: isReviewOpen } = await vite.ssrLoadModule("/src/features/company-merge/company-merge-proposal.tsx"));
  ({ CompanyMergeSourceStatus: SourceStatusView } = await vite.ssrLoadModule("/src/features/company-merge/company-merge-source-status.tsx"));
  ({ CompanyRegistrationConflictChoiceStep: ChoiceStep } = await vite.ssrLoadModule("/src/features/company-onboarding/company-registration-conflict-choice.tsx"));
});

after(async () => {
  await vite?.close();
  dom?.window.close();
});


const pendingCase = {
  caseId: 3, revision: 4, type: "CROSS_COMPANY", status: "REVIEW_PENDING",
  sourceCompanyId: 10, verifiedCompanyId: 20, sourceCompanyName: "기존 회사", verifiedCompanyName: "인증 회사",
  reviewRequested: false, reviewOpening: null, members: [], requestMessage: null,
  proposal: { message: "함께 검토해 주세요", proposedAt: "2026-09-01T00:00:00Z", responseDueAt: "2026-09-08T00:00:00Z" },
  actions: { canRequest: false, canRespondToProposal: true, canAppeal: null, canSubmitInquiry: null },
};
async function mount(component, props, run) {
  document.getElementById("root").replaceChildren();
  const root = createRoot(document.getElementById("root"));
  try { await act(async () => root.render(React.createElement(component, props))); await run(root); }
  finally { await act(async () => root.unmount()); }
}
function button(text) { return [...document.querySelectorAll("button")].find((node) => node.textContent === text); }
async function click(node) { await act(async () => node.click()); }
async function input(value, node = document.querySelector("textarea")) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype, "value").set.call(node, value);
    node.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
    node.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
  });
}

test("source proposal requires server capability and decline reason; response only requests review", async () => {
  const calls = [];
  await mount(Proposal, { mergeCase: pendingCase, source: true, operation: null, onRespond: (...args) => calls.push(args) }, async () => {
    assert.match(document.body.textContent, /7일 동안 응답이 없으면 검토만/);
    assert.match(document.body.textContent, /3일 이내 이의제기/);
    assert.equal(button("제안 거절").disabled, true);
    await click(button("제안 수락 · 검토 시작"));
    assert.deepEqual(calls, [["ACCEPT", null]]);
    assert.equal(document.querySelector("textarea").maxLength, 500);
    await input("다른 회사입니다");
    await click(button("제안 거절"));
    assert.deepEqual(calls[1], ["DECLINE", "다른 회사입니다"]);
  });
  await mount(Proposal, { mergeCase: { ...pendingCase, actions: { canRespondToProposal: false } }, source: true, operation: null }, async () => {
    assert.equal(button("제안 수락 · 검토 시작").disabled, true);
    assert.equal(button("제안 거절").disabled, true);
  });
});

test("target proposal only appears for explicit capability and uses nullable optional message", async () => {
  const calls = [];
  await mount(Proposal, { mergeCase: { ...pendingCase, proposal: null, actions: { canPropose: true } }, source: false, operation: null, onPropose: (message) => calls.push(message) }, async () => {
    await click(button("회사 합치기 제안 보내기"));
    assert.deepEqual(calls, [null]);
    assert.equal(document.querySelector("textarea").maxLength, 1000);
  });
  await mount(Proposal, { mergeCase: { ...pendingCase, proposal: null, actions: {} }, source: false, operation: null }, async () => assert.equal(document.body.textContent, ""));
});

test("timeout is distinct from source consent and legacy reviewRequested remains supported", async () => {
  const opened = { ...pendingCase, reviewOpening: { origin: "TARGET_PROPOSAL_TIMEOUT", openedAt: "2026-09-08T00:00:01Z" } };
  assert.equal(isReviewOpen(opened), true);
  assert.equal(isReviewOpen({ reviewRequested: true }), true);
  assert.equal(isReviewOpen({ reviewRequested: true, reviewOpening: null }), false);
  await mount(SourceStatus, { mergeCase: opened, operation: null }, async () => {
    assert.match(document.body.textContent, /무응답/);
    assert.match(document.body.textContent, /수락한 것은 아닙니다/);
    assert.doesNotMatch(document.body.textContent, /검토 요청 완료/);
    assert.equal(button("제안 수락 · 검토 시작"), undefined);
  });
  for (const origin of ["SOURCE_REQUEST", "SOURCE_ACCEPTED", "IN_PLACE_REGISTRATION", "ADMIN_REVIEW_REQUIRED"]) {
    await mount(ReviewOpeningNotice, { mergeCase: { ...opened, reviewOpening: { ...opened.reviewOpening, origin } } }, async () => assert.ok(document.body.textContent.length > 10));
  }
});

test("source decline displays reason and appeal hold without claiming target rejection", async () => {
  const rejected = { ...pendingCase, status: "REJECTED", rejectionOrigin: "SOURCE_PROPOSAL_DECLINED", appealDueAt: "2026-09-11T00:00:00Z", proposalResponse: { decision: "DECLINE", reason: "다른 회사", respondedAt: "2026-09-08T00:00:00Z" }, actions: { canRequest: false, canAppeal: true, canSubmitInquiry: null } };
  await mount(SourceStatus, { mergeCase: rejected, operation: null }, async () => {
    assert.match(document.body.textContent, /제안을 거절했어요/);
    assert.match(document.body.textContent, /거절 사유: 다른 회사/);
    assert.match(document.body.textContent, /3일 내 접수하면 정리가 보류/);
  });
  await mount(SourceStatus, { mergeCase: { ...rejected, status: "APPEAL_SUBMITTED", actions: { canRequest: false, canAppeal: false, canSubmitInquiry: null } }, operation: null }, async () => {
    assert.match(document.body.textContent, /확인이 끝날 때까지 기존 회사는 정리되지 않습니다/);
    assert.match(document.body.textContent, /거절 사유: 다른 회사/);
    assert.equal(button("제안 수락 · 검토 시작"), undefined);
    assert.equal(button("제안 거절"), undefined);
  });
});

test("target reviewer rejection shows its reason to the source company only for TARGET_REVIEW_REJECTED", async () => {
  const rejected = { ...pendingCase, status: "REJECTED", rejectionOrigin: "TARGET_REVIEW_REJECTED", rejectionReason: "구성원 명단 확인 불가", appealDueAt: "2026-09-11T00:00:00Z", actions: { canRequest: false, canAppeal: true, canSubmitInquiry: null } };
  await mount(SourceStatus, { mergeCase: rejected, operation: null }, async () => {
    assert.match(document.body.textContent, /회사 합치기 요청이 거절됐어요/);
    assert.match(document.body.textContent, /거절 사유구성원 명단 확인 불가/);
  });
  await mount(SourceStatus, { mergeCase: { ...rejected, rejectionReason: null }, operation: null }, async () => {
    assert.doesNotMatch(document.body.textContent, /거절 사유/);
  });
  await mount(SourceStatus, { mergeCase: { ...rejected, rejectionOrigin: "SOURCE_PROPOSAL_DECLINED" }, operation: null }, async () => {
    assert.doesNotMatch(document.body.textContent, /구성원 명단 확인 불가/);
  });
});

test("explicit external reuse mode never promises existing company or member retention", async () => {
  for (const [reuseMode, expected] of [["PROPOSE_MERGE", /기존 회사에 합치기 제안/], ["VERIFY_CURRENT_COMPANY", /회사 ID와 기존 구성원을 유지/], [undefined, /기존 회사를 이어서 사용/]]) {
    await mount(ChoiceStep, { conflict: { reuseMode, existingCompanyName: "회사", allowedChoices: ["REUSE_EXISTING"] } }, async () => {
      assert.match(document.body.textContent, expected);
      if (reuseMode === "PROPOSE_MERGE") assert.doesNotMatch(document.body.textContent, /유지한 채/);
    });
  }
});


test("opening history remains visible but pending finalization guidance only appears during review", async () => {
  const openedAt = "2026-09-08T00:00:01Z";
  const formattedOpening = new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(openedAt));
  for (const status of ["REVIEW_PENDING", "FINALIZED", "REJECTED", "APPEAL_SUBMITTED", "CLEANUP_PENDING", "CLEANUP_COMPLETED"]) {
    await mount(ReviewOpeningNotice, { mergeCase: { ...pendingCase, status, reviewOpening: { origin: "SOURCE_ACCEPTED", openedAt } } }, async () => {
      assert.match(document.body.textContent, /기존 회사가 제안을 수락하여 검토가 시작됐습니다/);
      assert.ok(document.body.textContent.includes(formattedOpening));
      assert.equal(document.body.textContent.includes("구성원별 결정과 최종화가 필요합니다."), status === "REVIEW_PENDING");
    });
  }
});

test("source request accepts an optional message and changes to the server review state without a fake cancel", async () => {
  const requests = [];
  const mergeCase = { ...pendingCase, proposal: null, actions: { ...pendingCase.actions, canRequest: true } };
  const props = { mergeCase, operation: null, onRequest: (message) => requests.push(message) };
  await mount(SourceStatus, props, async (root) => {
    assert.match(document.querySelector("h1").textContent, /기존 팀원과 실적 정보 통합을 요청할까요/);
    const badges = [...document.querySelectorAll("span")];
    assert.equal(badges.find((badge) => badge.textContent === "미인증 회사")?.nextElementSibling?.textContent, mergeCase.sourceCompanyName);
    assert.equal(badges.find((badge) => badge.textContent === "새 인증 회사")?.nextElementSibling?.textContent, mergeCase.verifiedCompanyName);
    assert.equal(document.querySelector("textarea").maxLength, 1000);
    await click(button("통합 요청하기"));
    assert.deepEqual(requests, [null]);
    await input("  기존 실적도 확인해 주세요.  ");
    await click(button("통합 요청하기"));
    assert.deepEqual(requests, [null, "기존 실적도 확인해 주세요."]);

    await act(async () => root.render(React.createElement(SourceStatus, {
      ...props,
      mergeCase: {
        ...mergeCase, reviewRequested: true, requestMessage: requests[1],
        reviewOpening: { origin: "SOURCE_REQUEST", openedAt: "2026-09-08T00:00:00Z" },
        actions: { ...mergeCase.actions, canRequest: false },
      },
    })));
    assert.match(document.querySelector("h1").textContent, /확인을 기다리고 있어요/);
    assert.match(document.body.textContent, /기존 실적도 확인해 주세요/);
    assert.match(document.body.textContent, /새 인증 회사/);
    assert.equal(button("통합 요청하기"), undefined);
    assert.equal(button("요청 취소하기"), undefined);
    assert.equal(document.querySelector("#company-merge-request-message"), null);
  });
});

test("source request never enables submission without explicit capability or while another command is pending", async () => {
  for (const [canRequest, operation] of [[false, null], [null, null], [undefined, null], [true, "request"], [true, "inquiry"]]) {
    const requests = [];
    await mount(SourceStatus, {
      mergeCase: { ...pendingCase, proposal: null, actions: { ...pendingCase.actions, canRequest } },
      operation, onRequest: (...args) => requests.push(args),
    }, async () => {
      const submit = button(operation === "request" ? "요청 중..." : "통합 요청하기");
      assert.equal(submit.disabled, true);
      assert.equal(document.querySelector("#company-merge-request-message").disabled, true);
      await click(submit);
      assert.deepEqual(requests, []);
    });
  }
});

test("source inquiry opens from the design link and retains the attempt after a failed submission", async () => {
  const inquiries = [];
  const mergeCase = { ...pendingCase, proposal: null, actions: { ...pendingCase.actions, canRequest: true, canSubmitInquiry: true } };
  await mount(SourceStatus, {
    mergeCase, operation: null, onRequest() {},
    onInquiry: async (...args) => { inquiries.push(args); return inquiries.length > 1; },
  }, async () => {
    assert.equal(document.querySelector("#company-merge-inquiry"), null);
    await click(button("메이트에 문의하기"));
    const message = document.querySelector("#company-merge-inquiry textarea");
    assert.ok(message);
    await input("  기존 실적 확인 부탁드립니다.  ", message);
    await click(button("문의 접수"));
    assert.equal(message.value, "  기존 실적 확인 부탁드립니다.  ");
    assert.equal(inquiries[0][0], "기존 실적 확인 부탁드립니다.");
    assert.equal(typeof inquiries[0][1], "string");
    await click(button("문의 접수"));
    assert.deepEqual(inquiries[1], inquiries[0]);
    assert.equal(message.value, "");
    assert.match(document.body.textContent, /문의가 접수됐습니다/);
  });
  await mount(SourceStatus, {
    mergeCase: { ...mergeCase, actions: { ...mergeCase.actions, canSubmitInquiry: null } },
    operation: null,
  }, async () => assert.equal(button("메이트에 문의하기").disabled, true));
});
