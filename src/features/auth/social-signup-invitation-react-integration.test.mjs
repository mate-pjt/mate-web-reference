import assert from "node:assert/strict";
import path from "node:path";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import test, { after, before } from "node:test";
import { fileURLToPath } from "node:url";

import { JSDOM } from "jsdom";
import React, { act } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { createServer } from "vite";

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

let dom;
let vite;
let SocialSignupClient;
let GoogleAuthPanel;
let cacheDir;

const virtualModules = {
  "next/image": `
    import React from "react";
    export default function Image({ unoptimized, priority, ...props }) { return React.createElement("img", props); }
  `,
  "next/navigation": `
    export function useRouter() { return globalThis.__MATE_SIGNUP_ROUTER__; }
  `,
  "next/link": `
    import React from "react";
    export default function Link({ children, href, ...props }) {
      return React.createElement("a", { href, ...props }, children);
    }
  `,
  "@/components/ui/input": `
    import React from "react";
    export function TextInput({ onValueChange, placeholder, value }) {
      return React.createElement("input", { onInput: (event) => onValueChange?.(event.currentTarget.value), placeholder, value });
    }
  `,
  "@/components/ui/checkbox": `
    import React from "react";
    export function CheckboxSquare({ ariaLabel, checked, onCheckedChange }) {
      return React.createElement("button", { "aria-label": ariaLabel, onClick: () => onCheckedChange?.(!checked), type: "button" }, checked ? "선택됨" : "선택 안 됨");
    }
  `,
  "@/data/auth/client": `
    export class AuthApiError extends Error { constructor(status, code) { super(code); this.status=status; this.code=code; } }
    export function beginGoogleAuthentication(returnTo) { globalThis.__MATE_SIGNUP_RESTART__ = returnTo; }
    export function beginSocialAuthentication(provider, returnTo) { globalThis.__MATE_SIGNUP_RESTART__ = returnTo; globalThis.__MATE_SIGNUP_RESTART_PROVIDER__ = provider; }
    export function getCurrentSocialSignup(flowId) { globalThis.__MATE_SIGNUP_READ_FLOW__ = flowId; return Promise.resolve(globalThis.__MATE_SIGNUP_CONTEXT__); }
    export function completeSocialSignup(flowId, command) {
      globalThis.__MATE_SIGNUP_WRITE_COUNT__++;
      globalThis.__MATE_SIGNUP_WRITE_FLOW__ = flowId;
      globalThis.__MATE_SIGNUP_COMMAND__ = command;
      if (globalThis.__MATE_SIGNUP_COMPLETE_OVERRIDE__) return globalThis.__MATE_SIGNUP_COMPLETE_OVERRIDE__(flowId, command);
      if (globalThis.__MATE_SIGNUP_REJECTION__) { const failure = globalThis.__MATE_SIGNUP_REJECTION__; delete globalThis.__MATE_SIGNUP_REJECTION__; return Promise.reject(new AuthApiError(failure.status, failure.code)); }
      return Promise.resolve(globalThis.__MATE_SIGNUP_AUTHENTICATION__);
    }
  `,
  "@/features/auth/session/auth-session-provider": `
    export function useAuthSession() {
      return { acceptAuthentication: (authentication) => { globalThis.__MATE_ACCEPTED_AUTH__ = authentication; } };
    }
  `,
};

before(async () => {
  dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", {
    url: "http://localhost/auth/signup",
  });
  Object.defineProperties(globalThis, {
    window: { configurable: true, value: dom.window },
    document: { configurable: true, value: dom.window.document },
    HTMLElement: { configurable: true, value: dom.window.HTMLElement },
    Event: { configurable: true, value: dom.window.Event },
    MouseEvent: { configurable: true, value: dom.window.MouseEvent },
    IS_REACT_ACT_ENVIRONMENT: { configurable: true, value: true, writable: true },
  });
  cacheDir = await mkdtemp(path.join(tmpdir(), "mate-signup-test-"));
  vite = await createServer({
    cacheDir,
    root: PROJECT_ROOT,
    appType: "custom",
    logLevel: "silent",
    resolve: {
      alias: [
        ...Object.keys(virtualModules).map((source) => ({ find: source, replacement: `virtual:signup:${source}` })),
        { find: "@", replacement: path.join(PROJECT_ROOT, "src") },
      ],
    },
    server: { middlewareMode: true },
    plugins: [{
      name: "mate-social-signup-invitation-mocks",
      enforce: "pre",
      resolveId(source, importer) {
        if (source === "./session/auth-session-provider" && importer?.endsWith("/features/auth/social-signup-client.tsx")) {
          return "\0signup:@/features/auth/session/auth-session-provider";
        }
        const prefix = "virtual:signup:";
        return source.startsWith(prefix) ? `\0signup:${source.slice(prefix.length)}` : null;
      },
      load(id) {
        const prefix = "\0signup:";
        return id.startsWith(prefix) ? virtualModules[id.slice(prefix.length)] : null;
      },
    }],
  });
  ({ SocialSignupClient } = await vite.ssrLoadModule("/src/features/auth/social-signup-client.tsx"));
  ({ GoogleAuthPanel } = await vite.ssrLoadModule("/src/features/auth/google-auth-panel.tsx"));
});

after(async () => {
  await vite?.close();
  dom?.window.close();
  if (cacheDir) await rm(cacheDir, { recursive: true, force: true });
});

test("new Google account resumes the fixed invitation handoff immediately after signup", async () => {
  const routes = setupGlobals();
  const root = createRoot(document.getElementById("root"));
  try {
    act(() => flushSync(() => root.render(React.createElement(SocialSignupClient, {
      returnTo: "/auth/company/invitations",
      flowId: "00000000-0000-4000-8000-000000000123",
    }))));
    await flushEffects();
    await click(button("필수 약관에 모두 동의"));
    await click(button("메이트 시작하기"));
    await flushEffects();

    assert.deepEqual(routes, ["/auth/company/invitations"]);
    assert.equal(globalThis.__MATE_SIGNUP_READ_FLOW__, "00000000-0000-4000-8000-000000000123");
    assert.equal(globalThis.__MATE_SIGNUP_WRITE_FLOW__, globalThis.__MATE_SIGNUP_READ_FLOW__);
    assert.equal(globalThis.__MATE_ACCEPTED_AUTH__, globalThis.__MATE_SIGNUP_AUTHENTICATION__);
    assert.equal(document.body.textContent.includes("메이트를 어떻게 시작할까요"), false);
  } finally {
    await act(async () => root.unmount());
  }
});

test("explicit live fixture login never starts external Google OAuth", async () => {
  setupGlobals();
  window.history.replaceState(null, "", "/preview/live/auth");
  const root = createRoot(document.getElementById("root"));
  try {
    await act(async () => root.render(React.createElement(GoogleAuthPanel, { returnTo: "/bids" })));
    await click(button("Google로 로그인"));
    assert.equal(globalThis.__MATE_SIGNUP_RESTART__, undefined);
    assert.match(document.body.textContent, /Google 인증을 요청하지 않아요/);
    assert.ok(document.querySelector('a[href="/preview/live/auth/signup"]'));
  } finally {
    await act(async () => root.unmount());
    window.history.replaceState(null, "", "/auth/signup");
  }
});

test("ordinary signup replaces the consumed flow with the stable company choices and never resubmits on rerender", async () => {
  const routes = setupGlobals();
  const root = createRoot(document.getElementById("root"));
  try {
    act(() => flushSync(() => root.render(React.createElement(SocialSignupClient, {
      returnTo: "/bids",
      flowId: "00000000-0000-4000-8000-000000000123",
    }))));
    await flushEffects();
    await click(button("필수 약관에 모두 동의"));
    await click(button("메이트 시작하기"));
    await flushEffects();

    assert.deepEqual(routes, ["/auth/company"]);
    assert.match(document.body.textContent, /메이트를 어떻게 시작할까요/);
    assert.match(document.body.textContent, /기존 회사 찾기/);
    assert.match(document.body.textContent, /회사 등록/);
    assert.equal(document.querySelector('a[href="/auth/company/register"]')?.textContent.includes("우리 회사 등록하기"), true);
    assert.equal(document.querySelector('a[href="/bids"]')?.textContent.includes("메이트 시작하기"), true);
    assert.equal(document.querySelector('img[src="/icon/figma/original-company.png"]')?.getAttribute("width"), "64");
    await act(async()=>root.render(React.createElement(SocialSignupClient,{returnTo:"/bids",flowId:"00000000-0000-4000-8000-000000000123"})));
    await flushEffects();
    assert.equal(globalThis.__MATE_SIGNUP_WRITE_COUNT__,1);
    assert.equal(document.querySelector("form"),null);
    assert.deepEqual(routes,["/auth/company"]);
  } finally {
    await act(async () => root.unmount());
  }
});

function setupGlobals() {
  document.body.innerHTML = "<div id='root'></div>";
  const routes = [];
  globalThis.__MATE_SIGNUP_WRITE_COUNT__ = 0;
  globalThis.__MATE_SIGNUP_ROUTER__ = { replace: (path) => routes.push(path) };
  globalThis.__MATE_SIGNUP_CONTEXT__ = {
    verifiedEmail: "new@example.com",
    expiresAt: new Date(Date.now() + 600_000).toISOString(),
    suggestedName: "신규 사용자",
    requiredAgreements: [
      { code: "TERMS_OF_SERVICE", version: "v1", title: "서비스 이용약관", content: null },
      { code: "PRIVACY_POLICY", version: "v1", title: "개인정보 처리방침", content: null },
    ],
  };
  globalThis.__MATE_SIGNUP_AUTHENTICATION__ = {
    accessToken: "access",
    account: { id: 1, displayName: "신규 사용자", email: "new@example.com" },
    companyContext: null,
  };
  delete globalThis.__MATE_SIGNUP_COMPLETE_OVERRIDE__;
  delete globalThis.__MATE_SIGNUP_REJECTION__;
  delete globalThis.__MATE_SIGNUP_RESTART__;
  delete globalThis.__MATE_ACCEPTED_AUTH__;
  delete globalThis.__MATE_SIGNUP_COMMAND__;
  return routes;
}

function button(label) {
  const found = [...document.querySelectorAll("button")].find((element) => element.textContent.trim() === label || element.getAttribute("aria-label") === label);
  assert.ok(found, `button ${label}`);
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

for (const returnTo of ["/bids", "/auth/company/invitations"]) {
  test(`${returnTo} 가입에서 약관은 평문으로 읽고 동의한 코드와 버전만 제출한다`, async () => {
    setupGlobals();
    const content = "<b>제목</b>\n" + "긴 테스트 문구\n".repeat(180);
    globalThis.__MATE_SIGNUP_CONTEXT__.requiredAgreements[0].content = content;
    const root = createRoot(document.getElementById("root"));
    try {
      await act(async () => root.render(React.createElement(SocialSignupClient, {
        returnTo,
        flowId: "00000000-0000-4000-8000-000000000123",
      })));
      await flushEffects();
      await click(button("[필수] 개인정보처리방침 동의"));
      await click(button("[필수] 서비스 이용약관"));
      const region = document.querySelector('[role="region"][aria-label="서비스 이용약관 전문"]');
      assert.equal(region.textContent, content);
      assert.equal(region.childElementCount, 0);
      region.scrollTop = 100;
      await click(button("가입 화면으로 돌아가기"));
      assert.equal(button("[필수] 개인정보처리방침 동의").textContent, "선택됨");
      assert.equal(button("[필수] 서비스 이용약관 동의").textContent, "선택 안 됨");
      assert.equal(globalThis.__MATE_SIGNUP_WRITE_COUNT__, 0);
      await click(button("[필수] 서비스 이용약관 동의"));
      await click(button("메이트 시작하기"));
      await flushEffects();
      assert.deepEqual(globalThis.__MATE_SIGNUP_COMMAND__.agreementAcceptances, [
        { code: "TERMS_OF_SERVICE", version: "v1" },
        { code: "PRIVACY_POLICY", version: "v1" },
      ]);
    } finally {
      await act(async () => root.unmount());
    }
  });
}

test("약관별 제목과 버전을 확인하고 돌아와도 입력과 동의 상태가 유지된다", async () => {
  const routes = setupGlobals();
  const root = createRoot(document.getElementById("root"));
  try {
    await act(async () => root.render(React.createElement(SocialSignupClient, {
      returnTo: "/auth/company/invitations",
      flowId: "00000000-0000-4000-8000-000000000123",
    })));
    await flushEffects();
    const name = document.querySelector('input[placeholder="이름을 입력해 주세요"]');
    await act(async () => {
      name.value = "입력한 이름";
      name.dispatchEvent(new window.Event("input", { bubbles: true }));
    });
    await click(button("[필수] 개인정보처리방침 동의"));

    for (const [label, title] of [
      ["[필수] 서비스 이용약관", "서비스 이용약관"],
      ["[필수] 개인정보처리방침", "개인정보 처리방침"],
    ]) {
      const opener = button(label);
      opener.focus();
      await click(opener);
      const dialog = document.querySelector('[role="dialog"]');
      assert.equal(dialog.querySelector("h2").textContent, title);
      assert.match(dialog.textContent, /버전 v1/);
      assert.match(dialog.textContent, /전문은 아직 제공되지 않아요/);
      await click(button("가입 화면으로 돌아가기"));
      assert.equal(document.querySelector('[role="dialog"]'), null);
      assert.equal(document.activeElement, opener);
      assert.equal(document.querySelector('input[placeholder="이름을 입력해 주세요"]').value, "입력한 이름");
      assert.equal(button("[필수] 개인정보처리방침 동의").textContent, "선택됨");
      assert.equal(button("[필수] 서비스 이용약관 동의").textContent, "선택 안 됨");
      assert.equal(button("메이트 시작하기").disabled, true);
    }
    await click(button("[필수] 서비스 이용약관 동의"));
    assert.equal(button("메이트 시작하기").disabled, false);
    await click(button("[필수] 서비스 이용약관"));
    await click(button("닫기"));
    assert.equal(button("필수 약관에 모두 동의").textContent, "선택됨");
    assert.deepEqual(routes, []);
    assert.equal(globalThis.__MATE_SIGNUP_WRITE_COUNT__, 0);
  } finally {
    await act(async () => root.unmount());
  }
});

test("agreement mismatch reloads versions, preserves profile, and requires fresh consent", async () => {
  setupGlobals();
  const root = createRoot(document.getElementById("root"));
  try {
    await act(async () => root.render(React.createElement(SocialSignupClient, { returnTo: "/bids", flowId: "00000000-0000-4000-8000-000000000123" })));
    await flushEffects();
    await click(button("필수 약관에 모두 동의"));
    globalThis.__MATE_SIGNUP_CONTEXT__ = { ...globalThis.__MATE_SIGNUP_CONTEXT__, requiredAgreements: globalThis.__MATE_SIGNUP_CONTEXT__.requiredAgreements.map(agreement => ({ ...agreement, version: "v2", content: "변경된 문구" })) };
    globalThis.__MATE_SIGNUP_REJECTION__ = { status: 409, code: "SOCIAL_SIGNUP_AGREEMENT_MISMATCH" };
    await click(button("메이트 시작하기"));
    await flushEffects();
    assert.match(document.body.textContent, /최신 약관을 확인하고 다시 동의/);
    await click(button("[필수] 서비스 이용약관"));
    assert.match(document.querySelector('[role="dialog"]').textContent, /버전 v2/);
    assert.equal(document.querySelector('[role="region"]').textContent, "변경된 문구");
    await click(button("닫기"));
    assert.equal(button("필수 약관에 모두 동의").textContent, "선택 안 됨");
    assert.equal(document.querySelector('input[placeholder="이름을 입력해 주세요"]').value, "신규 사용자");
    await click(button("필수 약관에 모두 동의"));
    await click(button("메이트 시작하기"));
    assert.equal(globalThis.__MATE_SIGNUP_COMMAND__.agreementAcceptances[0].version, "v2");
    assert.match(document.body.textContent, /메이트를 어떻게 시작할까요/);
  } finally { await act(async () => root.unmount()); }
});

test("expired signup stops retries and restarts Google with the original invitation destination", async () => {
  setupGlobals();
  const root = createRoot(document.getElementById("root"));
  try {
    await act(async () => root.render(React.createElement(SocialSignupClient, { returnTo: "/auth/company/invitations", flowId: "00000000-0000-4000-8000-000000000123" })));
    await flushEffects();
    await click(button("필수 약관에 모두 동의"));
    globalThis.__MATE_SIGNUP_REJECTION__ = { status: 410, code: "SOCIAL_SIGNUP_EXPIRED" };
    await click(button("메이트 시작하기"));
    assert.match(document.body.textContent, /회원가입을 이어갈 수 없어요/);
    assert.equal([...document.querySelectorAll("button")].some(el => el.textContent === "메이트 시작하기"), false);
    await click(button("Google 로그인 다시 시작"));
    assert.equal(globalThis.__MATE_SIGNUP_RESTART__, "/auth/company/invitations");
  } finally { await act(async () => root.unmount()); }
});

test("네이버 가입 시도가 끝나면 네이버 로그인으로 다시 시작한다", async () => {
  setupGlobals();
  const root = createRoot(document.getElementById("root"));
  try {
    await act(async () => root.render(React.createElement(SocialSignupClient, { returnTo: "/bids", provider: "naver", errorCode: "SOCIAL_SIGNUP_EXPIRED" })));
    await flushEffects();
    assert.match(document.body.textContent, /회원가입을 이어갈 수 없어요/);
    await click(button("네이버 로그인 다시 시작"));
    assert.equal(globalThis.__MATE_SIGNUP_RESTART_PROVIDER__, "naver");
    assert.equal(globalThis.__MATE_SIGNUP_RESTART__, "/bids");
  } finally { await act(async () => root.unmount()); }
});

test("네이버 가입 제출이 이미 가입된 계정으로 거절되면 네이버 문구를 보여 준다", async () => {
  setupGlobals();
  const root = createRoot(document.getElementById("root"));
  try {
    await act(async () => root.render(React.createElement(SocialSignupClient, { returnTo: "/bids", provider: "naver", flowId: "00000000-0000-4000-8000-000000000123" })));
    await flushEffects();
    await click(button("필수 약관에 모두 동의"));
    globalThis.__MATE_SIGNUP_REJECTION__ = { status: 409, code: "SOCIAL_IDENTITY_ALREADY_REGISTERED" };
    await click(button("메이트 시작하기"));
    assert.match(document.body.textContent, /이미 가입된 네이버 계정이에요/);
    assert.doesNotMatch(document.body.textContent, /Google 계정/);
    assert.ok(button("네이버 로그인 다시 시작"));
  } finally { await act(async () => root.unmount()); }
});

test("a late signup completion cannot authenticate or navigate after its flow is replaced", async () => {
  const routes = setupGlobals();
  let finish;
  globalThis.__MATE_SIGNUP_COMPLETE_OVERRIDE__ = () => new Promise(resolve => { finish = resolve; });
  const root = createRoot(document.getElementById("root"));
  try {
    await act(async () => root.render(React.createElement(SocialSignupClient, { returnTo: "/auth/company/invitations", flowId: "00000000-0000-4000-8000-000000000123" })));
    await flushEffects();
    await click(button("필수 약관에 모두 동의"));
    await click(button("메이트 시작하기"));
    globalThis.__MATE_SIGNUP_CONTEXT__ = { ...globalThis.__MATE_SIGNUP_CONTEXT__, verifiedEmail: "next@example.com", suggestedName: "다음 사용자" };
    await act(async () => root.render(React.createElement(SocialSignupClient, { returnTo: "/bids", flowId: "00000000-0000-4000-8000-000000000456" })));
    await flushEffects();
    await act(async () => finish(globalThis.__MATE_SIGNUP_AUTHENTICATION__));
    assert.equal(globalThis.__MATE_ACCEPTED_AUTH__, undefined);
    assert.deepEqual(routes, []);
    assert.equal(document.querySelector('input[placeholder="이름을 입력해 주세요"]').value, "다음 사용자");
    assert.equal(button("필수 약관에 모두 동의").textContent, "선택 안 됨");
    assert.doesNotMatch(document.body.textContent, /메이트를 어떻게 시작할까요/);
  } finally { await act(async () => root.unmount()); }
});

test("a signup response arriving after unmount cannot accept authentication or navigate", async () => {
  const routes = setupGlobals();
  let finish;
  globalThis.__MATE_SIGNUP_COMPLETE_OVERRIDE__ = () => new Promise(resolve => { finish = resolve; });
  const root = createRoot(document.getElementById("root"));
  await act(async () => root.render(React.createElement(SocialSignupClient, { returnTo: "/auth/company/invitations", flowId: "00000000-0000-4000-8000-000000000123" })));
  await flushEffects();
  await click(button("필수 약관에 모두 동의"));
  await click(button("메이트 시작하기"));
  await act(async () => root.unmount());
  await act(async () => finish(globalThis.__MATE_SIGNUP_AUTHENTICATION__));
  assert.equal(globalThis.__MATE_ACCEPTED_AUTH__, undefined);
  assert.deepEqual(routes, []);
});
