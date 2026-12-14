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
const NOW = "2026-08-25T12:00:00Z";

let dom;
let vite;
let PositionManagement;
let MemberPermissionPreview;

const virtualModules = {
  "next/link": `import React from "react"; export default function Link({children, ...props}) { return React.createElement("a", props, children); }`,
  "./company-team-access": `
    export function useCompanyTeamSession() {
      return { accountId: 42, accessToken: "mate-token", companyId: 77, refreshContext: async () => {} };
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
  "next/image": `
    import React from "react";
    export default function Image({ src, alt = "", ...props }) {
      return React.createElement("img", { src: typeof src === "string" ? src : "", alt, ...props });
    }
  `,
};

before(async () => {
  dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", {
    url: "http://localhost/my/team/positions",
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
        ...Object.keys(virtualModules).map((source) => ({
          find: source,
          replacement: `virtual:mate-test:${source}`,
        })),
        { find: "@", replacement: path.join(PROJECT_ROOT, "src") },
      ],
    },
    server: { middlewareMode: true },
    plugins: [{
      name: "mate-team-react-integration-mocks",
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

  ({ PositionManagementPreview: PositionManagement } = await vite.ssrLoadModule(
    "/src/features/team-preview/position-management-preview.tsx",
  ));
  ({ MemberPermissionPreviewConnected: MemberPermissionPreview } = await vite.ssrLoadModule(
    "/src/features/team-preview/member-permission-preview.tsx",
  ));
});

after(async () => {
  await vite?.close();
  dom?.window.close();
});

test("position screen loads and mutates real versioned endpoints while locking a system type", async () => {
  resetDom();
  const calls = [];
  const originalFetch = globalThis.fetch;
  const originalConfirm = window.confirm;
  window.confirm = () => { throw new Error("Native browser confirm must not be used"); };
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    const pathname = new URL(url).pathname;
    if ((init.method ?? "GET") === "GET") {
      return success([
        position(1, "대표자", "REPRESENTATIVE", false, 1),
        position(8, "사원", "CUSTOM", false, 1),
      ]);
    }
    if (init.method === "POST") return success(position(9, "이사", "CUSTOM", false, 1), 201);
    if (init.method === "PATCH") return success(position(9, "매니저", "CUSTOM", false, 2));
    if (init.method === "DELETE") {
      return success({ positionId: 9, version: 3, deletedAt: NOW });
    }
    throw new Error(`unexpected request ${pathname}`);
  };
  const root = createRoot(document.getElementById("root"));
  try {
    act(() => flushSync(() => root.render(
      React.createElement(PositionManagement, {
        accessToken: "mate-token",
        accountId: 42,
        companyId: 77,
      }),
    )));
    await flushEffects();
    assert.match(document.body.textContent, /대표자/);
    assert.equal(enabledButton("이름변경").disabled, false);
    assert.equal(buttonInRow("이름변경", "대표자").disabled, true);
    assert.equal(buttonInRow("삭제", "대표자").disabled, true);
    assert.match(document.body.textContent, /기본 설정/);
    assert.match(document.body.textContent, /사용자 지정/);
    assert.equal(button("직급 추가").disabled, true);

    const input = document.querySelector("input[placeholder='추가할 직급 이름을 입력해 주세요.']");
    assert.ok(input);
    await setInput(input, "이사");
    assert.equal(button("직급 추가").disabled, false);
    await click(button("직급 추가"));
    assert.match(document.body.textContent, /이사/);
    assert.match(document.body.textContent, /새로운 직급이 추가됐어요!/);
    assert.equal(input.value, "");
    assert.equal(button("직급 추가").disabled, true);
    const post = calls.find(({ init }) => init.method === "POST");
    assert.deepEqual(JSON.parse(post.init.body), { name: "이사" });

    await click(buttonInRow("이름변경", "이사"));
    const renameInput = [...document.querySelectorAll("input")].find((input) => input.value === "이사");
    await setInput(renameInput, "매니저");
    await click(button("저장"));
    assert.match(document.body.textContent, /매니저/);
    const patchCall = calls.find(({ init }) => init.method === "PATCH");
    assert.deepEqual(JSON.parse(patchCall.init.body), { name: "매니저", expectedVersion: 1 });

    await click(buttonInRow("삭제", "매니저"));
    assert.match(document.querySelector('[role="dialog"]').textContent, /매니저 직급을 삭제할까요/);
    assert.equal(calls.some(({ init }) => init.method === "DELETE"), false);
    await click(button("취소"));
    assert.equal(document.querySelector('[role="dialog"]'), null);
    assert.match(document.body.textContent, /매니저/);
    assert.equal(calls.some(({ init }) => init.method === "DELETE"), false);
    await click(buttonInRow("삭제", "매니저"));
    await click(dialogButton("삭제"));
    assert.equal(document.querySelector('[role="dialog"]'), null);
    assert.doesNotMatch(document.body.textContent, /매니저/);
    const deleteCall = calls.find(({ init }) => init.method === "DELETE");
    assert.equal(new URL(deleteCall.url).searchParams.get("expectedVersion"), "2");
  } finally {
    await act(async () => root.unmount());
    globalThis.fetch = originalFetch;
    window.confirm = originalConfirm;
  }
});

test("member editor renders Backend category, leaf, description and preset without a fake save", async () => {
  resetDom();
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    const pathname = new URL(url).pathname;
    if (pathname === "/api/v1/company-permission-definitions") {
      return success({
        catalogVersion: "v1",
        categories: [{
          code: "BACKEND_CATEGORY",
          name: "Backend 직원 관리",
          permissions: [
            { code: "VIEW", name: "Backend 조회", description: "Backend가 제공한 조회 설명" },
            { code: "INVITE", name: "Backend 전용 직원 초대", description: "Backend가 제공한 초대 설명" },
            { code: "MANAGE", name: "Backend 관리", description: "Backend가 제공한 관리 설명" },
          ],
        }],
        presets: [
          { role: "VIEWER", permissionCodes: ["VIEW"] },
          { role: "AGENT", permissionCodes: ["VIEW", "INVITE"] },
          { role: "ADMIN", permissionCodes: ["VIEW", "INVITE", "MANAGE"] },
        ],
      });
    }
    if (pathname === "/api/v1/companies/77/membership-change-requests") return success({content: [], page: 0, size: 20, totalPages: 0, totalElements: 0});
    if (pathname === "/api/v1/companies/77/members/2") {
      return success(member());
    }
    return success([
      position(1, "대표자", "REPRESENTATIVE", true, 1),
      position(8, "대리", "CUSTOM", false, 1),
    ]);
  };
  const root = createRoot(document.getElementById("root"));
  try {
    act(() => flushSync(() => root.render(
      React.createElement(MemberPermissionPreview, {
        memberId: 2,
      }),
    )));
    await flushEffects();

    assert.match(document.body.textContent, /Backend 직원 관리/);
    assert.match(document.body.textContent, /Backend 전용 직원 초대/);
    assert.match(document.body.textContent, /Backend가 제공한 초대 설명/);
    assert.equal(button("권한 저장").disabled, true);
    assert.deepEqual(
      calls.map(({ url }) => new URL(url).pathname).sort(),
      [
        "/api/v1/companies/77/members/2",
        "/api/v1/companies/77/membership-change-requests",
        "/api/v1/companies/77/positions",
        "/api/v1/company-permission-definitions",
      ].sort(),
    );

    await click(button("뷰어"));
    assert.match(document.querySelector("h1").textContent, /테스트 팀원님 뷰어/);

    await click(document.querySelector("button[aria-label='Backend 전용 직원 초대']"));
    assert.match(document.querySelector("h1").textContent, /테스트 팀원님 뷰어/);
    assert.doesNotMatch(document.querySelector("h1").textContent, /대리인/);
    assert.equal(button("대리인").getAttribute("aria-pressed"), "true");
    assert.equal(button("뷰어").getAttribute("aria-pressed"), "false");

    await click(document.querySelector("button[aria-label='Backend 관리']"));
    assert.match(document.querySelector("h1").textContent, /테스트 팀원님 뷰어/);
    assert.doesNotMatch(document.querySelector("h1").textContent, /관리자/);
    assert.equal(button("관리자").getAttribute("aria-pressed"), "true");
    assert.equal(button("대리인").getAttribute("aria-pressed"), "false");
    assert.equal(calls.some(({ init }) => ["POST", "PATCH", "DELETE"].includes(init.method)), false);

    await click(document.querySelector("button[aria-label='직급']"));
    assert.doesNotMatch(document.body.textContent, /대표자/);
    assert.match(document.body.textContent, /대리/);
  } finally {
    await act(async () => root.unmount());
    globalThis.fetch = originalFetch;
  }
});

test("stale rename shows the stable error and reloads the latest position version", async () => {
  resetDom();
  let getCount = 0;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (_url, init = {}) => {
    if ((init.method ?? "GET") === "GET") {
      getCount += 1;
      return success([
        position(8, getCount === 1 ? "사원" : "대리", "CUSTOM", false, getCount),
      ]);
    }
    if (init.method === "PATCH") {
      return {
        ok: false,
        status: 409,
        json: async () => ({
          isSuccess: false,
          code: "CP005",
          message: "회사 직급 정보가 이미 변경되었습니다.",
        }),
      };
    }
    throw new Error("unexpected request");
  };
  const root = createRoot(document.getElementById("root"));
  try {
    act(() => flushSync(() => root.render(
      React.createElement(PositionManagement, {
        accessToken: "mate-token",
        accountId: 42,
        companyId: 77,
      }),
    )));
    await flushEffects();
    await click(enabledButton("이름변경"));
    await setInput([...document.querySelectorAll("input")].find(input => input.value === "사원"), "매니저");
    await click(button("저장"));

    assert.match(document.body.textContent, /최신 목록을 다시 불러왔습니다/);
    assert.match(document.body.textContent, /대리/);
    assert.equal(getCount, 2);
  } finally {
    await act(async () => root.unmount());
    globalThis.fetch = originalFetch;
  }
});

test("position delete retains errors and rows, then requires fresh confirmation after a stale version", async () => {
  resetDom();
  let getCount = 0;
  let deleteCount = 0;
  const versions = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    if ((init.method ?? "GET") === "GET") {
      getCount += 1;
      return success([position(8, getCount === 1 ? "사원" : "대리", "CUSTOM", false, getCount)]);
    }
    if (init.method === "DELETE") {
      deleteCount += 1;
      versions.push(new URL(url).searchParams.get("expectedVersion"));
      if (deleteCount <= 2) return {
        ok: false, status: 409,
        json: async () => ({ isSuccess: false, code: deleteCount === 1 ? "CP004" : "CP005" }),
      };
      return success({ positionId: 8, version: 3, deletedAt: NOW });
    }
    throw new Error("unexpected request");
  };
  const root = createRoot(document.getElementById("root"));
  try {
    act(() => flushSync(() => root.render(React.createElement(PositionManagement, {
      accessToken: "mate-token", accountId: 42, companyId: 77,
    }))));
    await flushEffects();
    await click(buttonInRow("삭제", "사원"));
    await click(dialogButton("삭제"));
    assert.match(document.querySelector('[role="dialog"] [role="alert"]').textContent, /사용 중인 회사 직급/);
    assert.ok(buttonInRow("이름변경", "사원"));
    assert.equal(deleteCount, 1);
    await click(dialogButton("삭제"));
    assert.equal(document.querySelector('[role="dialog"]'), null);
    assert.match(document.querySelector('[role="alert"]').textContent, /최신 목록을 다시 불러왔습니다/);
    assert.ok(buttonInRow("이름변경", "대리"));
    assert.equal(deleteCount, 2);
    await click(buttonInRow("삭제", "대리"));
    await click(dialogButton("삭제"));
    assert.deepEqual(versions, ["1", "1", "2"]);
    assert.equal(document.querySelector('[role="dialog"]'), null);
    assert.match(document.body.textContent, /등록된 회사 직급이 없습니다/);
  } finally {
    await act(async () => root.unmount());
    globalThis.fetch = originalFetch;
  }
});

function dialogButton(label) {
  const target = [...document.querySelectorAll('[role="dialog"] button')].find(candidate => candidate.textContent.trim() === label);
  assert.ok(target, `dialog button not found: ${label}`);
  return target;
}

function position(id, name, type, system, version) {
  return { id, name, type, system, version, createdAt: NOW, updatedAt: NOW };
}

function member() {
  return {
    membershipId: 2,
    accountId: 41,
    displayName: "테스트 팀원",
    contactEmail: "member@example.com",
    profileImageUrl: null,
    positionId: 8,
    positionName: "대리",
    positionType: "CUSTOM",
    role: "VIEWER",
    permissions: ["VIEW"],
    joinedAt: NOW,
    lastLoginAt: null,
    version: 1,
    capabilities: {
      canChangePermissions: true,
      canChangePosition: true,
      canRemove: true,
      canSelfDemote: false,
      canLeave: false,
    },
  };
}

function success(data, status = 200) {
  return { ok: true, status, json: async () => ({ isSuccess: true, data }) };
}

function buttons(label) {
  return [...document.querySelectorAll("button")].filter((candidate) => (candidate.textContent.trim() === label || candidate.getAttribute("aria-label") === label));
}

function button(label) {
  const found = buttons(label)[0];
  assert.ok(found, `button not found: ${label}`);
  return found;
}

function enabledButton(label) {
  const found = buttons(label).find((candidate) => !candidate.disabled);
  assert.ok(found, `enabled button not found: ${label}`);
  return found;
}

function buttonInRow(label, rowText) {
  const found = buttons(label).find((candidate) =>
    candidate.parentElement?.parentElement?.textContent.includes(rowText),
  );
  assert.ok(found, `button not found in ${rowText} row: ${label}`);
  return found;
}

async function click(element) {
  assert.ok(element, "click target must exist");
  await act(async () => {
    element.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
    await tick();
  });
}

async function setInput(input, value) {
  assert.ok(input, "input target must exist");
  await act(async () => {
    const previous = input.value;
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
    setter.call(input, value);
    input._valueTracker?.setValue(previous);
    input.dispatchEvent(new window.Event("input", { bubbles: true }));
    input.dispatchEvent(new window.Event("change", { bubbles: true }));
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
