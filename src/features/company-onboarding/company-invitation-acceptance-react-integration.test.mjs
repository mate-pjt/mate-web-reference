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
const invitationDetails = ["초대받은 회사", "초대 대상", "사원", "뷰어", "2026.08.26", "함께 일해요."];

let dom;
let vite;
let CompanyInvitationAcceptance;

const virtualModules = {
  "next/image": `import React from "react"; export default function Image({ unoptimized, priority, ...props }) { return React.createElement("img", props); }`,
  "next/link": `import React from "react"; export default function Link({ children, href, ...props }) { return React.createElement("a", { href, ...props }, children); }`,
  "next/navigation": `export function useRouter() { return { replace(href) { window.history.replaceState(null, "", href); }, push(href) { window.history.pushState(null, "", href); } }; }`,
  "@/features/auth/session/auth-session-provider": `
    export function useAuthSession() { return globalThis.__MATE_INVITATION_AUTH__; }
  `,
  "@/features/notifications/notification-realtime-provider": `
    export function useNotificationRealtime() { return { unreadCount: 0, resyncRevision: 0, requestResync() {} }; }
  `,
  "@/data/auth/client": `
    export function beginSocialAuthentication(provider, returnTo) { globalThis.__MATE_SOCIAL_LOGIN__ = { provider, returnTo }; }
  `,
};

before(async () => {
  dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", {
    url: "http://localhost/auth/company/invitations",
  });
  Object.defineProperties(globalThis, {
    window: { configurable: true, value: dom.window },
    document: { configurable: true, value: dom.window.document },
    HTMLElement: { configurable: true, value: dom.window.HTMLElement },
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
        ...Object.keys(virtualModules).map((source) => ({ find: source, replacement: `virtual:accept:${source}` })),
        { find: "@", replacement: path.join(PROJECT_ROOT, "src") },
      ],
    },
    server: { middlewareMode: true },
    plugins: [{
      name: "mate-invitation-acceptance-mocks",
      enforce: "pre",
      resolveId(source) {
        const prefix = "virtual:accept:";
        return source.startsWith(prefix) ? `\0accept:${source.slice(prefix.length)}` : null;
      },
      load(id) {
        const prefix = "\0accept:";
        return id.startsWith(prefix) ? virtualModules[id.slice(prefix.length)] : null;
      },
    }],
  });
  ({ CompanyInvitationAcceptance } = await vite.ssrLoadModule(
    "/src/features/company-onboarding/company-invitation-acceptance.tsx",
  ));
});

after(async () => {
  await vite?.close();
  dom?.window.close();
  delete globalThis.__MATE_INVITATION_AUTH__;
  delete globalThis.__MATE_SOCIAL_LOGIN__;
});

test("mail fragment is removed before authenticated resume and decisions never resend the raw token", async () => {
  resetDom("#token=raw-mail-secret");
  globalThis.__MATE_INVITATION_AUTH__ = authenticated();
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = invitationRecipientApi(calls);
  const root = createRoot(document.getElementById("root"));
  try {
    act(() => flushSync(() => root.render(React.createElement(CompanyInvitationAcceptance))));
    assert.equal(window.location.hash, "");
    await flushEffects();
    for (const detail of invitationDetails) assert.ok(document.body.textContent.includes(detail), detail);

    await click(button("초대 수락하기"));
    await flushEffects();
    const preview = calls.find(({ url }) => url.endsWith("/preview"));
    const resume = calls.find(({ url }) => url.endsWith("/resume"));
    const acceptance = calls.find(({ url }) => url.endsWith("/acceptance"));
    assert.deepEqual(JSON.parse(preview.init.body), { token: "raw-mail-secret" });
    assert.equal(preview.init.headers.Authorization, undefined);
    assert.equal(resume.init.body, undefined);
    assert.deepEqual(JSON.parse(acceptance.init.body), { expectedVersion: 4 });
    assert.equal(JSON.stringify([resume, acceptance]).includes("raw-mail-secret"), false);
    assert.equal(globalThis.__MATE_INVITATION_REFRESH_COUNT__, 1);
    assert.match(document.body.textContent, /초대받은 회사 팀에합류했어요!/);
    await click(button("팀원 화면으로 이동하기"));
    assert.equal(window.location.pathname, "/my/team");
  } finally {
    await act(async () => root.unmount());
    globalThis.fetch = originalFetch;
  }
});

const loginButtons = [["google", "Google로 로그인"], ["naver", "네이버 로그인"]];

for (const [provider, label] of loginButtons) {
  test(`로그인하지 않은 초대 대상은 ${label} 버튼으로 초대 화면에 돌아오는 로그인을 시작한다`, async () => {
    resetDom("#token=another-secret");
    globalThis.__MATE_INVITATION_AUTH__ = {
      status: "unauthenticated",
      authentication: null,
      acceptAuthentication() {},
      async logout() {},
    };
    delete globalThis.__MATE_SOCIAL_LOGIN__;
    const calls = [];
    const originalFetch = globalThis.fetch;
    globalThis.fetch = invitationRecipientApi(calls);
    const root = createRoot(document.getElementById("root"));
    try {
      act(() => flushSync(() => root.render(React.createElement(CompanyInvitationAcceptance))));
      await flushEffects();
      assert.match(document.body.textContent, /초대받은 이메일의 Google 또는 네이버 계정으로 로그인/);
      await click(button(label));
      assert.deepEqual(globalThis.__MATE_SOCIAL_LOGIN__, { provider, returnTo: "/auth/company/invitations" });
      assert.equal(window.location.hash, "");
      assert.equal(calls.some(({ url }) => url.endsWith("/resume")), false);
    } finally {
      await act(async () => root.unmount());
      globalThis.fetch = originalFetch;
    }
  });
}

for (const [forbidden, [provider, label]] of [[false, loginButtons[0]], [true, loginButtons[1]]]) {
  test(`초대 계정 불일치 ${forbidden ? "CI006 오류" : "응답"}에서 초대를 노출하지 않고 ${label} 버튼으로 계정을 전환한다`, async () => {
    resetDom(forbidden ? "#token=invitation-preview" : "");
    globalThis.__MATE_INVITATION_AUTH__ = authenticated();
    const originalFetch = globalThis.fetch;
    delete globalThis.__MATE_SOCIAL_LOGIN__;
    const calls = [];
    globalThis.fetch = async (url) => {
      calls.push(String(url).split("/").at(-1));
      const preview = String(url).endsWith("/preview");
      if (forbidden && !preview) return {
        ok: false,
        status: 403,
        json: async () => ({ isSuccess: false, code: "CI006", message: "초대받은 이메일의 Google 또는 네이버 계정으로 로그인해 주세요." }),
      };
      return {
        ok: true,
        status: 200,
        json: async () => ({
          isSuccess: true,
          data: { ...invitation(), emailMatched: preview ? null : false, canAccept: false },
        }),
      };
    };
    const root = createRoot(document.getElementById("root"));
    try {
      act(() => flushSync(() => root.render(React.createElement(CompanyInvitationAcceptance))));
      await flushEffects();
      assert.deepEqual(calls, forbidden ? ["preview", "resume"] : ["resume"]);
      assert.match(document.body.textContent, /초대받은 계정이 아니에요!/);
      for (const detail of invitationDetails) assert.equal(document.body.textContent.includes(detail), false, detail);
      assert.doesNotMatch(document.body.textContent, /member@example\.com/);
      assert.equal([...document.querySelectorAll("button")].some((element) => element.textContent.includes("수락")), false);
      await click(button(label));
      assert.equal(globalThis.__MATE_INVITATION_LOGOUT_COUNT__, 1);
      assert.deepEqual(globalThis.__MATE_SOCIAL_LOGIN__, { provider, returnTo: "/auth/company/invitations" });
    } finally {
      await act(async () => root.unmount());
      globalThis.fetch = originalFetch;
    }
  });
}

for (const forbidden of [false, true]) {
  test(`계정을 바꾸는 동안 로그아웃이 늦어도 두 로그인 버튼이 잠겨 인증을 한 번만 시작한다 · ${forbidden ? "CI006 오류" : "불일치 응답"}`, async (t) => {
    resetDom("");
    delete globalThis.__MATE_SOCIAL_LOGIN__;
    t.mock.method(globalThis, "fetch", async () => forbidden
      ? Response.json({ isSuccess: false, code: "CI006" }, { status: 403 })
      : Response.json({ isSuccess: true, data: { ...invitation(), emailMatched: false, canAccept: false } }));
    const root = createRoot(document.getElementById("root"));
    t.after(async () => { await act(async () => root.unmount()); });
    const render = () => act(async () => root.render(React.createElement(CompanyInvitationAcceptance)));
    const loginState = () => [...document.querySelectorAll("button")].map(({ textContent, disabled }) => [textContent, disabled]);
    let finishLogout;
    globalThis.__MATE_INVITATION_AUTH__ = {
      ...authenticated(),
      // 실제 로그아웃처럼 서버 응답을 기다리기 전에 화면을 먼저 비로그인 상태로 바꾼다.
      logout: () => {
        globalThis.__MATE_INVITATION_AUTH__ = { ...globalThis.__MATE_INVITATION_AUTH__, status: "unauthenticated", authentication: null };
        return new Promise((resolve) => { finishLogout = resolve; });
      },
    };
    await render();
    await flushEffects();
    await click(button("네이버 로그인"));
    await render();
    const locked = [["Google로 로그인", true], ["네이버로 이동 중...", true]];
    assert.deepEqual(loginState(), locked);
    assert.equal(globalThis.__MATE_SOCIAL_LOGIN__, undefined);
    await act(async () => finishLogout());
    assert.deepEqual(globalThis.__MATE_SOCIAL_LOGIN__, { provider: "naver", returnTo: "/auth/company/invitations" });
    assert.deepEqual(loginState(), locked);

    // 로그인 화면에서 뒤로 돌아오면 브라우저가 잠긴 화면을 그대로 되살리므로 다시 고를 수 있어야 한다.
    await act(async () => window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true })));
    assert.deepEqual(loginState(), [["Google로 로그인", false], ["네이버 로그인", false]]);
    await click(button("Google로 로그인"));
    assert.deepEqual(globalThis.__MATE_SOCIAL_LOGIN__, { provider: "google", returnTo: "/auth/company/invitations" });
  });
}

for (const forbidden of [false, true]) {
  test(`계정을 바꾸다 로그아웃에 실패하면 이유를 알리고 다시 누를 때 로그아웃부터 다시 한다 · ${forbidden ? "CI006 오류" : "불일치 응답"}`, async (t) => {
    resetDom("");
    delete globalThis.__MATE_SOCIAL_LOGIN__;
    t.mock.method(globalThis, "fetch", async () => forbidden
      ? Response.json({ isSuccess: false, code: "CI006" }, { status: 403 })
      : Response.json({ isSuccess: true, data: { ...invitation(), emailMatched: false, canAccept: false } }));
    const root = createRoot(document.getElementById("root"));
    t.after(async () => { await act(async () => root.unmount()); });
    const render = () => act(async () => root.render(React.createElement(CompanyInvitationAcceptance)));
    let logouts = 0;
    const logout = async () => {
      globalThis.__MATE_INVITATION_AUTH__ = { ...globalThis.__MATE_INVITATION_AUTH__, status: "unauthenticated", authentication: null };
      logouts += 1;
      if (logouts === 1) throw new Error("offline");
    };
    globalThis.__MATE_INVITATION_AUTH__ = { ...authenticated(), logout };
    await render();
    await flushEffects();
    await click(button("네이버 로그인"));
    await render();
    assert.match(document.querySelector('[role="alert"]').textContent, /로그아웃하지 못했습니다/);
    assert.equal(globalThis.__MATE_SOCIAL_LOGIN__, undefined);
    await click(button("네이버 로그인"));
    assert.equal(logouts, 2);
    assert.equal(globalThis.__MATE_SOCIAL_LOGIN__.provider, "naver");
  });
}

test("invalid invitation does not offer account switching", async () => {
  resetDom("");
  globalThis.__MATE_INVITATION_AUTH__ = authenticated();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: false,
    status: 410,
    json: async () => ({
      isSuccess: false,
      code: "CI005",
      message: "유효하지 않은 초대입니다.",
    }),
  });
  const root = createRoot(document.getElementById("root"));
  try {
    act(() => flushSync(() => root.render(React.createElement(CompanyInvitationAcceptance))));
    await flushEffects();
    assert.match(document.body.textContent, /유효하지 않거나 이미 처리된 링크/);
    assert.equal(
      [...document.querySelectorAll("button")].some((element) => element.textContent.includes("로그인")),
      false,
    );
  } finally {
    await act(async () => root.unmount());
    globalThis.fetch = originalFetch;
  }
});

test("로그인이 필요한 화면은 Google만 말하지 않고 로그인 선택 화면으로 보낸다", async () => {
  globalThis.__MATE_INVITATION_AUTH__ = { status: "unauthenticated", authentication: null };
  for (const [file, name, returnTo] of [
    ["features/company-onboarding/company-onboarding-access.tsx", "CompanyOnboardingAccess", "/auth/company"],
    ["features/team-preview/company-team-access.tsx", "CompanyTeamAccess", "/my"],
    ["features/team-preview/membership-change-requests.tsx", "MembershipChangeAccess", "/my/team/change-requests"],
    ["features/company-merge/company-merge-access.tsx", "CompanyMergeAccess", "/my/company-merge"],
    ["features/notification-settings/notification-email-settings.tsx", "NotificationEmailSettings", "/my/settings/notifications"],
    ["components/alarms/alarm-page-client.tsx", "AlarmPageClient", "/alarms"],
  ]) {
    resetDom("");
    const { [name]: Access } = await vite.ssrLoadModule(`/src/${file}`);
    const root = createRoot(document.getElementById("root"));
    try {
      await act(async () => root.render(React.createElement(Access, { returnTo }, () => null)));
      assert.doesNotMatch(document.body.textContent, /Google/, name);
      const link = [...document.querySelectorAll("a")].find((element) => element.textContent === "로그인");
      assert.equal(new URL(link.href, "http://localhost").searchParams.get("returnTo"), returnTo, name);
    } finally {
      await act(async () => root.unmount());
    }
  }
});

async function renderInvitationPreview(t, frameId) {
  resetDom("");
  t.mock.method(window, "scrollTo", () => {});
  Object.defineProperty(HTMLElement.prototype, "scrollTo", { configurable: true, value() {} });
  t.after(() => { delete HTMLElement.prototype.scrollTo; });
  const { FigmaOnboarding } = await vite.ssrLoadModule("/src/features/reference-preview/figma-onboarding.tsx");
  const { PreviewProvider } = await vite.ssrLoadModule("/src/features/reference-preview/preview-provider.tsx");
  const root = createRoot(document.getElementById("root"));
  t.after(async () => { await act(async () => root.unmount()); });
  await act(async () => root.render(React.createElement(PreviewProvider, { initialProfile: {}, initialAlerts: [] },
    React.createElement(FigmaOnboarding, { frameId }))));
}

for (const frameId of ["3141:56082", "3141:56085"]) {
  test(`초대 미리보기 ${frameId}에서 계정을 바꾸고 가입하면 원래 초대를 수락할 수 있다`, async t => {
    await renderInvitationPreview(t, frameId);
    assert.equal(document.querySelector("h1").textContent, "초대받은 계정이 아니에요!");
    await click(button("Google로 로그인"));
    await click(document.querySelector('[aria-label="필수 약관에 모두 동의"]'));
    await click(button("메이트 시작하기"));
    assert.equal(document.querySelector("h1").textContent, "(주)파인엠이에스에서보낸 초대가 도착했어요!");
    assert.deepEqual([...document.querySelectorAll("dd")].map(dd => dd.textContent), ["김인중", "사원", "뷰어", "2026.09.02"]);
    await click(button("초대 수락하기"));
    assert.equal(document.querySelector("h1").textContent, "(주)파인엠이에스 팀에합류했어요!");
    assert.equal(document.querySelector('a[href="/preview/my/team"]')?.textContent, "팀원 화면으로 이동하기");
  });
}

test("초대 미리보기에서 거절하면 거절 결과와 입찰공고 이동을 보여 준다", async t => {
  await renderInvitationPreview(t, "3141:56135");
  await click(button("뒤로가기"));
  await click(document.querySelector('[aria-label="필수 약관에 모두 동의"]'));
  await click(button("메이트 시작하기"));
  await click(button("초대 거절하기"));
  assert.match(document.body.textContent, /회사 초대를 거절했습니다/);
  assert.equal(document.querySelector('a[href="/preview/bids"]')?.textContent, "입찰공고 보러가기");
});

function invitationRecipientApi(calls) {
  return async (url, init = {}) => {
    calls.push({ url: String(url), init });
    return {
      ok: true,
      status: 200,
      json: async () => ({ isSuccess: true, data: invitation() }),
    };
  };
}

function invitation() {
  return {
    invitationId: 31,
    companyId: 7,
    companyName: "초대받은 회사",
    inviteeDisplayName: "초대 대상",
    representative: false,
    position: { positionId: 8, name: "사원" },
    role: "VIEWER",
    permissions: ["TEAM_VIEW"],
    message: "함께 일해요.",
    version: 4,
    expiresAt: NOW,
    emailMatched: true,
    canAccept: true,
  };
}

function authenticated() {
  globalThis.__MATE_INVITATION_REFRESH_COUNT__ = 0;
  globalThis.__MATE_INVITATION_LOGOUT_COUNT__ = 0;
  const authentication = {
    accessToken: "mate-access",
    account: { id: 5, email: "member@example.com", displayName: "초대 대상" },
    companyContext: null,
  };
  return {
    status: "authenticated",
    authentication,
    acceptAuthentication() {},
    async refreshAuthentication() {
      globalThis.__MATE_INVITATION_REFRESH_COUNT__ += 1;
      return { ...authentication, companyContext: { companyId: 7, companyName: "초대받은 회사" } };
    },
    async logout() {
      globalThis.__MATE_INVITATION_LOGOUT_COUNT__ += 1;
    },
  };
}

function resetDom(hash) {
  window.history.replaceState(null, "", `/auth/company/invitations${hash}`);
  document.body.innerHTML = "<div id='root'></div>";
}

function button(label) {
  const found = [...document.querySelectorAll("button")].find((element) => element.textContent.trim() === label && !element.disabled);
  assert.ok(found, `enabled button ${label}`);
  return found;
}

async function click(element) {
  await act(async () => {
    element.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
    await Promise.resolve();
  });
}

async function flushEffects(rounds = 8) {
  for (let index = 0; index < rounds; index += 1) {
    await act(async () => new Promise((resolve) => setImmediate(resolve)));
  }
}
