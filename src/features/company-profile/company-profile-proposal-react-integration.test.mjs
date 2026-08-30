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
const originalFetch = globalThis.fetch;

let dom;
let vite;
let CompanyProfileOverviewCards;

const virtualModules = {
  "@/features/team-preview/company-team-access": `
    export function useCompanyTeamSession() {
      return globalThis.__mateCompanyProfileSession;
    }
  `,
};

before(async () => {
  dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", {
    url: "http://localhost/my",
  });
  Object.defineProperties(globalThis, {
    window: { configurable: true, value: dom.window },
    document: { configurable: true, value: dom.window.document },
    HTMLElement: { configurable: true, value: dom.window.HTMLElement },
    Event: { configurable: true, value: dom.window.Event },
    KeyboardEvent: { configurable: true, value: dom.window.KeyboardEvent },
    MouseEvent: { configurable: true, value: dom.window.MouseEvent },
    IS_REACT_ACT_ENVIRONMENT: { configurable: true, value: true, writable: true },
  });

  vite = await createServer({
    root: PROJECT_ROOT,
    appType: "custom",
    logLevel: "silent",
    resolve: {
      alias: [
        ...Object.keys(virtualModules).map((source) => ({ find: source, replacement: `virtual:mate-profile-test:${source}` })),
        { find: "@", replacement: path.join(PROJECT_ROOT, "src") },
      ],
    },
    server: { middlewareMode: true },
    plugins: [{
      name: "mate-company-profile-react-integration-mocks",
      enforce: "pre",
      resolveId(source) {
        const prefix = "virtual:mate-profile-test:";
        return source.startsWith(prefix) ? `\0mate-profile-test:${source.slice(prefix.length)}` : null;
      },
      load(id) {
        const prefix = "\0mate-profile-test:";
        return id.startsWith(prefix) ? virtualModules[id.slice(prefix.length)] : null;
      },
    }],
  });

  ({ CompanyProfileOverviewCards } = await vite.ssrLoadModule(
    "/src/features/company-profile/company-profile-overview-cards.tsx",
  ));
});

after(async () => {
  globalThis.fetch = originalFetch;
  delete globalThis.__mateCompanyProfileSession;
  await vite?.close();
  dom?.window.close();
});

test("review permission omission prevents the proposal GET", async () => {
  resetDom();
  setSession([]);
  const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    return success(page());
  };
  const root = renderCards();
  try {
    await flushEffects();
    assert.deepEqual(calls, []);
    assert.doesNotMatch(document.body.textContent, /회사 정보 변경 제안/);
  } finally {
    await act(async () => root.unmount());
  }
});

test("selected basic information is accepted and every other pending item is rejected", async () => {
  resetDom();
  setSession(["COMPANY_INFORMATION_CHANGE_REVIEW"]);
  const initial = proposal();
  const latest = decidedProposal(initial, ["company-name"]);
  const calls = installProposalFetch(initial, latest);
  const root = renderCards();
  try {
    await flushEffects();
    await click(button("변경 내용 검토"));

    assert.match(document.body.textContent, /현재값/);
    assert.match(document.body.textContent, /기존건설/);
    assert.match(document.body.textContent, /새로운건설/);
    assert.match(document.body.textContent, /기존 대표/);
    assert.match(document.body.textContent, /새 대표/);
    assert.equal(button("업데이트 하기").disabled, true);

    await click(document.querySelector("button[aria-label='회사명 변경 반영']"));
    assert.equal(button("업데이트 하기").disabled, false);
    await click(button("업데이트 하기"));

    const request = JSON.parse(calls.find(({ init }) => init.method === "POST").init.body);
    assert.deepEqual(request, {
      items: [
        { itemId: "company-name", decision: "ACCEPT", expectedVersion: 2 },
        { itemId: "representative-name", decision: "REJECT", expectedVersion: 4 },
      ],
    });
    assert.match(document.body.textContent, /선택한 회사 정보를 업데이트했어요/);
    assert.match(document.body.textContent, /반영됨/);
    assert.match(document.body.textContent, /거절됨/);
    assert.match(document.body.textContent, /검토할 변경 제안이 없어요/);
  } finally {
    await act(async () => root.unmount());
  }
});

test("explicit whole rejection sends REJECT for every pending item", async () => {
  resetDom();
  setSession(["COMPANY_INFORMATION_CHANGE_REVIEW"]);
  const initial = proposal();
  const latest = decidedProposal(initial, []);
  const calls = installProposalFetch(initial, latest);
  const root = renderCards();
  try {
    await flushEffects();
    await click(button("변경 내용 검토"));
    await click(button("전체 거절"));

    const request = JSON.parse(calls.find(({ init }) => init.method === "POST").init.body);
    assert.deepEqual(request.items.map(({ decision }) => decision), ["REJECT", "REJECT"]);
    assert.match(document.body.textContent, /변경 제안을 전체 거절했어요/);
  } finally {
    await act(async () => root.unmount());
  }
});

test("409 replaces stale content with the Backend latest proposal", async () => {
  resetDom();
  setSession(["COMPANY_INFORMATION_CHANGE_REVIEW"]);
  const initial = proposal();
  const latest = {
    ...initial,
    status: "SUPERSEDED",
    version: 3,
    items: initial.items.map((item) => ({ ...item, status: "SUPERSEDED", version: item.version + 1 })),
  };
  globalThis.fetch = async (_url, init = {}) => {
    if ((init.method ?? "GET") === "GET") return success(page(initial));
    return {
      ok: false,
      status: 409,
      json: async () => ({
        isSuccess: false,
        code: "COMPANY_PROFILE_PROPOSAL_CONFLICT",
        data: { conflictReason: "ITEM_SUPERSEDED", proposal: latest },
      }),
    };
  };
  const root = renderCards();
  try {
    await flushEffects();
    await click(button("변경 내용 검토"));
    await click(document.querySelector("button[aria-label='회사명 변경 반영']"));
    await click(button("업데이트 하기"));

    assert.match(document.body.textContent, /더 최신 증명서가 확인되어/);
    assert.match(document.body.textContent, /새 증명서로 대체됨/);
    assert.equal(button("닫기").disabled, false);
  } finally {
    await act(async () => root.unmount());
  }
});

function renderCards() {
  const root = createRoot(document.getElementById("root"));
  act(() => flushSync(() => root.render(React.createElement(CompanyProfileOverviewCards))));
  return root;
}

function setSession(permissionCodes) {
  globalThis.__mateCompanyProfileSession = {
    accountId: 42,
    accessToken: "mate-token",
    companyId: 77,
    permissionCodes,
    hasPermission: (code) => permissionCodes.includes(code),
  };
}

function installProposalFetch(initial, latest) {
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    return (init.method ?? "GET") === "GET"
      ? success(page(initial))
      : success({ conflictReason: null, proposal: latest });
  };
  return calls;
}

function page(item = proposal()) {
  return { items: [item], page: 0, size: 2, totalElements: 1, totalPages: 1 };
}

function proposal() {
  return {
    proposalId: "proposal-1",
    status: "PENDING",
    version: 1,
    source: {
      type: "BUSINESS_REGISTRATION_CERTIFICATE",
      snapshotId: null,
      snapshotDate: null,
      runId: null,
      documentId: "document-1",
      documentVersionId: "version-1",
      versionNumber: 2,
      issueDate: "2026-08-20",
    },
    detectedAt: "2026-08-30T00:00:00Z",
    items: [
      basicItem("company-name", "COMPANY_NAME", "기존건설", "새로운건설", 2),
      basicItem("representative-name", "REPRESENTATIVE_NAME", "기존 대표", "새 대표", 4),
    ],
  };
}

function basicItem(itemId, basicField, before, afterValue, version) {
  return {
    itemId,
    version,
    fieldType: "BASIC_INFORMATION",
    industryItemType: null,
    action: "UPDATE",
    status: "PENDING",
    target: { basicField },
    beforeValue: { basicInformation: { value: before } },
    afterValue: { basicInformation: { value: afterValue } },
    currentTargetVersion: 0,
    currentValue: { basicInformation: { value: before } },
    decidedAt: null,
  };
}

function decidedProposal(initial, acceptedIds) {
  return {
    ...initial,
    status: "DECIDED",
    version: 2,
    items: initial.items.map((item) => ({
      ...item,
      status: acceptedIds.includes(item.itemId) ? "ACCEPTED" : "REJECTED",
      version: item.version + 1,
      decidedAt: "2026-08-30T01:00:00Z",
    })),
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
  assert.ok(element, "click target must exist");
  await act(async () => {
    element.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
    await tick();
    await tick();
  });
}

function resetDom() {
  document.getElementById("root").replaceChildren();
  globalThis.fetch = originalFetch;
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
