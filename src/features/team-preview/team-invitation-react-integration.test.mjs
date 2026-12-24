import assert from "node:assert/strict";
import path from "node:path";
import test, { after, before } from "node:test";
import { fileURLToPath } from "node:url";

import { JSDOM } from "jsdom";
import React, { act } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { createServer } from "vite";

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const NOW = "2026-08-26T12:00:00Z";

let dom;
let vite;
let TeamInvitationManager;

const virtualModules = {
  "@/components/ui/input": `
    import React from "react";
    export function TextInput({ disabled, maxLength, onValueChange, placeholder, type, value }) {
      return React.createElement("input", {
        disabled,
        maxLength,
        onInput: (event) => onValueChange?.(event.currentTarget.value),
        placeholder,
        type,
        value,
      });
    }
  `,
  "@/features/team-preview/company-team-access": `
    export function useCompanyTeamSession() { throw new Error("not used in this test"); }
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
    url: "http://localhost/my/team",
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
        ...Object.keys(virtualModules).map((source) => ({ find: source, replacement: `virtual:invite:${source}` })),
        { find: "@", replacement: path.join(PROJECT_ROOT, "src") },
      ],
    },
    server: { middlewareMode: true },
    plugins: [{
      name: "mate-invitation-react-mocks",
      enforce: "pre",
      resolveId(source) {
        const prefix = "virtual:invite:";
        return source.startsWith(prefix) ? `\0invite:${source.slice(prefix.length)}` : null;
      },
      load(id) {
        const prefix = "\0invite:";
        return id.startsWith(prefix) ? virtualModules[id.slice(prefix.length)] : null;
      },
    }],
  });
  ({ TeamInvitationManager } = await vite.ssrLoadModule(
    "/src/features/team-preview/team-invitation-manager.tsx",
  ));
});

after(async () => {
  await vite?.close();
  dom?.window.close();
});

test("manager creates a normal invitation with actual position and permission request fields", async () => {
  resetDom();
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = createInvitationApi(calls);
  const root = createRoot(document.getElementById("root"));
  try {
    act(() => flushSync(() => root.render(React.createElement(TeamInvitationManager, {
      accessToken: "mate-access",
      accountId: 5,
      companyId: 7,
    }))));
    await flushEffects();
    assert.match(document.body.textContent, /초대한 팀원이 수락을 기다리고 있어요/);

    await click(lastButton("새 팀원 초대하기"));
    const dialog = document.querySelector("[role='dialog']");
    assert.match(dialog.textContent, /정보와 권한을 설정해 주세요!/);
    assert.doesNotMatch(dialog.textContent, /대표자는 모든 권한을/);
    assert.equal(dialog.querySelector("option[value='']").textContent, "초대할 팀원의 직급을 선택해 주세요.");
    assert.equal(dialog.querySelector("option[value=new]").textContent, "+ 직접 추가하기");
    await setInput(input("초대할 팀원명을 입력해 주세요."), "신규 팀원");
    await setInput(input("초대할 팀원의 이메일을 입력해 주세요."), "new@example.com");
    await selectPosition("8");
    await click(button("대리인"));
    await click(lastButton("팀원 초대하기"));
    await flushEffects();

    const create = calls.find(({ init, url }) => init.method === "POST" && url.endsWith("/membership-invitations"));
    assert.ok(create, document.body.textContent);
    assert.equal(create.init.headers.Authorization, "Bearer mate-access");
    assert.deepEqual(JSON.parse(create.init.body), {
      email: "new@example.com",
      inviteeDisplayName: "신규 팀원",
      representative: false,
      positionId: 8,
      preset: "AGENT",
      extraPermissionCodes: [],
    });
    assert.match(document.body.textContent, /팀원을 초대했어요!/);
  } finally {
    await act(async () => root.unmount());
    globalThis.fetch = originalFetch;
  }
});

test("editing keeps email immutable and resend/cancel use the current optimistic version", async () => {
  resetDom();
  const calls = [];
  const originalFetch = globalThis.fetch;
  const originalConfirm = window.confirm;
  window.confirm = () => true;
  globalThis.fetch = createInvitationApi(calls);
  const root = createRoot(document.getElementById("root"));
  try {
    act(() => flushSync(() => root.render(React.createElement(TeamInvitationManager, {
      accessToken: "mate-access",
      accountId: 5,
      companyId: 7,
    }))));
    await flushEffects();
    await click(button("fixed@example.com 초대 내용 편집"));
    await flushEffects();
    assert.equal(input("초대할 팀원의 이메일을 입력해 주세요.").disabled, true);
    await click(button("변경 저장"));
    await flushEffects();

    const edit = calls.find(({ init }) => init.method === "PATCH");
    const editBody = JSON.parse(edit.init.body);
    assert.equal("email" in editBody, false);
    assert.equal(editBody.expectedVersion, 3);

    await click(button("재발송"));
    await flushEffects();
    assert.equal(calls.some(({ url }) => url.endsWith("/resend")), false);
    await click(lastButton("재발송"));
    await flushEffects();
    const resend = calls.find(({ url }) => url.endsWith("/resend"));
    assert.deepEqual(JSON.parse(resend.init.body), { expectedVersion: 3 });

    await click(button("초대취소"));
    await click(button("초대 취소하기"));
    await flushEffects();
    const cancel = calls.find(({ init }) => init.method === "DELETE");
    assert.equal(new URL(cancel.url).searchParams.get("expectedVersion"), "3");
  } finally {
    await act(async () => root.unmount());
    globalThis.fetch = originalFetch;
    window.confirm = originalConfirm;
  }
});

test("representative selection shows read-only administrator permissions and omits manual position fields", async () => {
  resetDom();
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = createInvitationApi(calls);
  const root = createRoot(document.getElementById("root"));
  try {
    act(() => flushSync(() => root.render(React.createElement(TeamInvitationManager, {
      accessToken: "mate-access",
      accountId: 5,
      companyId: 7,
    }))));
    await flushEffects();
    await click(button("새 팀원 초대하기"));
    await setInput(input("초대할 팀원명을 입력해 주세요."), "공동 대표");
    await setInput(input("초대할 팀원의 이메일을 입력해 주세요."), "owner@example.com");
    assert.doesNotMatch(document.querySelector("[role='dialog']").textContent, /대표자는 모든 권한을 제한 없이/);
    await click(button("대표자"));
    const dialog = document.querySelector("[role='dialog']");
    assert.match(dialog.textContent, /대표자는 모든 권한을 제한 없이/);
    assert.equal(dialog.querySelector("select"), null);
    assert.equal(anyButton("관리자").disabled, true);
    assert.equal(anyButton("관리자").getAttribute("aria-pressed"), "true");
    await click(lastButton("팀원 초대하기"));
    await flushEffects();

    const create = calls.find(({ init, url }) => init.method === "POST" && url.endsWith("/membership-invitations"));
    assert.deepEqual(JSON.parse(create.init.body), {
      email: "owner@example.com",
      inviteeDisplayName: "공동 대표",
      representative: true,
      extraPermissionCodes: [],
    });
  } finally {
    await act(async () => root.unmount());
    globalThis.fetch = originalFetch;
  }
});

test("invite-only actor may choose an existing position but cannot propose or edit a position", async () => {
  resetDom();
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = createInvitationApi(calls, {
    capabilities: { canInvite: true, canEditPosition: false, canManagePermissions: false, canInviteRepresentative: false },
  });
  const root = createRoot(document.getElementById("root"));
  try {
    act(() => flushSync(() => root.render(React.createElement(TeamInvitationManager, {
      accessToken: "mate-access",
      accountId: 5,
      companyId: 7,
    }))));
    await flushEffects();
    await click(button("새 팀원 초대하기"));
    const representative = anyButton("대표자");
    assert.equal(representative.disabled, true);
    assert.equal(representative.title, "대표자가 없는 회사의 관리자만 대표자를 초대할 수 있어요.");
    const hint = document.getElementById(representative.getAttribute("aria-describedby"));
    assert.equal(hint.textContent, representative.title);
    assert.ok(hint.classList.contains("sr-only"));
    assert.equal(document.querySelector("option[value=new]").disabled, true);
    assert.equal(document.querySelector("select[aria-label='초대 직급']").disabled, false);
    await click(button("닫기"));

    await click(button("fixed@example.com 초대 내용 편집"));
    await flushEffects();
    assert.equal(document.querySelector("option[value=new]").disabled, true);
    assert.equal(document.querySelector("select[aria-label='초대 직급']").disabled, true);
  } finally {
    await act(async () => root.unmount());
    globalThis.fetch = originalFetch;
  }
});

test("만료된 초대는 추가 권한을 펼쳐 확인할 수 있고 변경 없이 재발송만 허용한다", async () => {
  resetDom();
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = createInvitationApi(calls, { status: "EXPIRED", permissions: ["TEAM_VIEW", "TEAM_INVITE"] });
  const root = createRoot(document.getElementById("root"));
  try {
    act(() => flushSync(() => root.render(React.createElement(TeamInvitationManager, {
      accessToken: "mate-access",
      accountId: 5,
      companyId: 7,
    }))));
    await flushEffects();
    assert.match(document.body.textContent, /만료됨/);
    assert.equal(anyButton("fixed@example.com 초대 내용 편집").disabled, true);
    assert.equal(anyButton("초대취소").disabled, true);
    assert.equal(anyButton("재발송").disabled, false);
    await click(button("재발송"));
    await flushEffects();
    assert.ok(input("초대할 팀원명을 입력해 주세요.").matches(":disabled"));
    assert.ok(document.querySelector("select[aria-label='초대 직급']").matches(":disabled"));
    const dialog = document.querySelector('[role="dialog"]');
    const group = dialog.querySelector("button[aria-expanded]");
    assert.equal(group.matches(":disabled"), false);
    await click(group);
    assert.equal(group.getAttribute("aria-expanded"), "true");
    const panel = document.getElementById(group.getAttribute("aria-controls"));
    assert.equal(panel.hidden, false);
    const extra = panel.querySelector('button[aria-label="초대"]');
    assert.equal(extra.getAttribute("aria-checked"), "true");
    assert.equal(extra.matches(":disabled"), true);
    assert.equal(anyButton("관리자").matches(":disabled"), true);
    assert.equal(dialog.querySelector("textarea").matches(":disabled"), true);
    await click(group);
    assert.equal(panel.hidden, true);
    assert.equal(calls.some(({ init }) => init.method === "PATCH"), false);
    assert.equal(calls.some(({ url }) => url.endsWith("/resend")), false);
    await click(lastButton("재발송"));
    await flushEffects();
    assert.equal(calls.some(({ init }) => init.method === "PATCH"), false);
    const resend = calls.find(({ url }) => url.endsWith("/resend"));
    assert.deepEqual(JSON.parse(resend.init.body), { expectedVersion: 3 });
  } finally {
    await act(async () => root.unmount());
    globalThis.fetch = originalFetch;
  }
});

test("한국 날짜가 넘어가면 남은 일수가 바뀌고 만료 시각부터 만료 상태를 표시한다", async t => {
  resetDom();
  const expires = Date.parse(NOW);
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: Date.parse("2026-08-21T23:59:59+09:00") });
  t.mock.method(globalThis, "fetch", createInvitationApi([], { expiresAt: NOW }));
  const root = createRoot(document.getElementById("root"));
  try {
    await act(async () => root.render(React.createElement(TeamInvitationManager, {
      accessToken: "mate-access", accountId: 5, companyId: 7,
    })));
    await flushEffects();
    const label = () => document.querySelector('span[title="2026-08-26 21:00"]').textContent;
    assert.equal(label(), "(5일 후 만료)");
    await act(async () => t.mock.timers.tick(1000));
    assert.equal(label(), "(4일 후 만료)");
    await act(async () => t.mock.timers.tick(expires - Date.now() - 1));
    assert.equal(label(), "(오늘 만료)");
    assert.equal(anyButton("초대취소").disabled, false);
    await click(button("초대취소"));
    await act(async () => t.mock.timers.tick(1));
    assert.equal(label(), "(만료됨)");
    assert.equal(anyButton("초대 취소하기").disabled, true);
    await click(button("돌아가기"));
    assert.equal(anyButton("fixed@example.com 초대 내용 편집").disabled, true);
    assert.equal(anyButton("초대취소").disabled, true);
    assert.equal(anyButton("재발송").disabled, false);
  } finally {
    await act(async () => root.unmount());
  }
});

test("재발송 화면을 수정하다가 초대가 만료되면 변경 요청과 재발송을 보내지 않는다", async t => {
  resetDom();
  const calls = [];
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: Date.parse(NOW) - 1000 });
  t.mock.method(globalThis, "fetch", createInvitationApi(calls, { expiresAt: NOW }));
  const root = createRoot(document.getElementById("root"));
  try {
    await act(async () => root.render(React.createElement(TeamInvitationManager, {
      accessToken: "mate-access", accountId: 5, companyId: 7,
    })));
    await flushEffects();
    await click(button("재발송"));
    await flushEffects();
    await setInput(input("초대할 팀원명을 입력해 주세요."), "변경한 이름");
    await act(async () => t.mock.timers.tick(1000));
    await click(lastButton("재발송"));
    assert.match(document.querySelector('[role="alert"]').textContent, /초대가 만료돼 변경한 내용을 보낼 수 없어요/);
    assert.equal(calls.some(({ url, init }) => init.method === "PATCH" || url.endsWith("/resend")), false);
  } finally {
    await act(async () => root.unmount());
  }
});

function createInvitationApi(calls, options = {}) {
  return async (url, init = {}) => {
    calls.push({ url: String(url), init });
    const parsed = new URL(url);
    const method = init.method ?? "GET";
    if (parsed.pathname === "/api/v1/company-permission-definitions") return success(definitions());
    if (parsed.pathname === "/api/v1/companies/7/positions") return success([position(8, "사원")]);
    if (parsed.pathname === "/api/v1/companies/7/membership-invitations/31" && method === "GET") {
      return success(invitation(options.status, options.expiresAt, options.permissions));
    }
    if (parsed.pathname === "/api/v1/companies/7/membership-invitations" && method === "GET") {
      return success(invitationPage(options));
    }
    if (parsed.pathname.startsWith("/api/v1/companies/7/membership-invitations") && method !== "GET") {
      return success(invitation(options.status), method === "POST" ? 201 : 200);
    }
    throw new Error(`unexpected ${method} ${parsed.pathname}`);
  };
}

function definitions() {
  return {
    catalogVersion: "v1",
    categories: [{
      code: "TEAM",
      name: "직원 관리",
      permissions: [
        { code: "TEAM_VIEW", name: "조회", description: "" },
        { code: "TEAM_INVITE", name: "초대", description: "" },
      ],
    }],
    presets: [
      { role: "VIEWER", permissionCodes: ["TEAM_VIEW"] },
      { role: "AGENT", permissionCodes: ["TEAM_VIEW", "TEAM_INVITE"] },
      { role: "ADMIN", permissionCodes: ["TEAM_VIEW", "TEAM_INVITE"] },
    ],
  };
}

function invitationPage(options = {}) {
  return {
    content: [invitation(options.status, options.expiresAt, options.permissions)],
    capabilities: options.capabilities ?? {
      canInvite: true,
      canEditPosition: true,
      canManagePermissions: true,
      canInviteRepresentative: true,
    },
    page: 0,
    size: 10,
    totalElements: 1,
    totalPages: 1,
  };
}

function invitation(status = "PENDING", expiresAt = "2099-08-26T12:00:00Z", permissions = ["TEAM_VIEW"]) {
  return {
    invitationId: 31,
    invitedEmail: "fixed@example.com",
    inviteeDisplayName: "기존 초대",
    registeredAccount: false,
    representative: false,
    position: { positionId: 8, name: "사원" },
    role: "VIEWER",
    permissions,
    message: null,
    status,
    version: 3,
    expiresAt,
    delivery: { version: 1, status: "SENT" },
    createdAt: NOW,
    updatedAt: NOW,
    completedAt: null,
  };
}

function position(id, name) {
  return { id, name, type: "CUSTOM", system: false, version: 1, createdAt: NOW, updatedAt: NOW };
}

function success(data, status = 200) {
  return { ok: true, status, json: async () => ({ isSuccess: true, data }) };
}

function resetDom() {
  document.body.innerHTML = "<div id='root'></div>";
}

function button(label) {
  const found = [...document.querySelectorAll("button")].find((element) => (element.textContent.trim() === label || element.getAttribute("aria-label") === label) && !element.disabled);
  assert.ok(found, `enabled button ${label}`);
  return found;
}

function anyButton(label) {
  const found = [...document.querySelectorAll("button")].find((element) => (element.textContent.trim() === label || element.getAttribute("aria-label") === label));
  assert.ok(found, `button ${label}`);
  return found;
}

function lastButton(label) {
  const found = [...document.querySelectorAll("button")]
    .filter((element) => (element.textContent.trim() === label || element.getAttribute("aria-label") === label) && !element.disabled)
    .at(-1);
  assert.ok(found, `enabled button ${label}`);
  return found;
}

function input(placeholder) {
  const found = document.querySelector(`input[placeholder='${placeholder}']`);
  assert.ok(found, `input ${placeholder}`);
  return found;
}

async function click(element) {
  await act(async () => {
    element.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
    await Promise.resolve();
  });
}

async function setInput(element, value) {
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
    setter.call(element, value);
    element.dispatchEvent(new window.Event("input", { bubbles: true }));
    element.dispatchEvent(new window.Event("change", { bubbles: true }));
    await Promise.resolve();
  });
}

async function flushEffects(rounds = 8) {
  for (let index = 0; index < rounds; index += 1) {
    await act(async () => new Promise((resolve) => setImmediate(resolve)));
  }
}

async function selectPosition(value) { await act(async () => { const select = document.querySelector("select[aria-label=\"초대 직급\"]"); select.value = value; select.dispatchEvent(new window.Event("change", { bubbles: true })); }); }
