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
let CompanyInvitationAcceptance;

const virtualModules = {
  "next/image": `import React from "react"; export default function Image({ unoptimized, priority, ...props }) { return React.createElement("img", props); }`,
  "next/link": `import React from "react"; export default function Link({ children, href, ...props }) { return React.createElement("a", { href, ...props }, children); }`,
  "next/navigation": `export function useRouter() { return { replace(href) { window.history.replaceState(null, "", href); }, push(href) { window.history.pushState(null, "", href); } }; }`,
  "@/features/auth/session/auth-session-provider": `
    export function useAuthSession() { return globalThis.__MATE_INVITATION_AUTH__; }
  `,
  "@/data/auth/client": `
    export function beginGoogleAuthentication(returnTo) { globalThis.__MATE_GOOGLE_RETURN_TO__ = returnTo; }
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
  delete globalThis.__MATE_GOOGLE_RETURN_TO__;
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
    assert.match(document.body.textContent, /초대받은 회사/);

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
    assert.ok(button("팀원 화면으로 이동하기"));
  } finally {
    await act(async () => root.unmount());
    globalThis.fetch = originalFetch;
  }
});

test("unauthenticated recipient previews first and then starts Google with only the fixed return route", async () => {
  resetDom("#token=another-secret");
  globalThis.__MATE_INVITATION_AUTH__ = {
    status: "unauthenticated",
    authentication: null,
    acceptAuthentication() {},
    async logout() {},
  };
  delete globalThis.__MATE_GOOGLE_RETURN_TO__;
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = invitationRecipientApi(calls);
  const root = createRoot(document.getElementById("root"));
  try {
    act(() => flushSync(() => root.render(React.createElement(CompanyInvitationAcceptance))));
    await flushEffects();
    await click(button("Google로 로그인"));
    assert.equal(globalThis.__MATE_GOOGLE_RETURN_TO__, "/auth/company/invitations");
    assert.equal(window.location.hash, "");
    assert.equal(calls.some(({ url }) => url.endsWith("/resume")), false);
  } finally {
    await act(async () => root.unmount());
    globalThis.fetch = originalFetch;
  }
});

test("authenticated email mismatch can restart Google login without reusing the raw token", async () => {
  resetDom("");
  globalThis.__MATE_INVITATION_AUTH__ = authenticated();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      isSuccess: true,
      data: { ...invitation(), emailMatched: false, canAccept: false },
    }),
  });
  const root = createRoot(document.getElementById("root"));
  try {
    act(() => flushSync(() => root.render(React.createElement(CompanyInvitationAcceptance))));
    await flushEffects();
    assert.match(document.body.textContent, /초대받은 Google 계정이 아니에요!/);
    assert.doesNotMatch(document.body.textContent, /member@example.com/);
    assert.equal([...document.querySelectorAll("button")].some((element) => element.textContent.includes("수락")), false);
    await click(button("다른 Google 계정으로 로그인"));
    assert.equal(globalThis.__MATE_INVITATION_LOGOUT_COUNT__, 1);
    assert.equal(globalThis.__MATE_GOOGLE_RETURN_TO__, "/auth/company/invitations");
  } finally {
    await act(async () => root.unmount());
    globalThis.fetch = originalFetch;
  }
});

test("invalid invitation does not offer Google account switching", async () => {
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
      [...document.querySelectorAll("button")].some((element) => element.textContent.includes("다른 Google 계정")),
      false,
    );
  } finally {
    await act(async () => root.unmount());
    globalThis.fetch = originalFetch;
  }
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
