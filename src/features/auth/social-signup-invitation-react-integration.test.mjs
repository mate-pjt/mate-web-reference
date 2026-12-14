import assert from "node:assert/strict";
import path from "node:path";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import test, { after, before } from "node:test";
import { fileURLToPath } from "node:url";

import { JSDOM } from "jsdom";
import React, { act } from "react";
import { flushSync } from "react-dom";
import { createServer } from "vite";

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

let dom;
let createRoot;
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
    export function usePathname() { return window.location.pathname; }
    export function useSearchParams() { return new URLSearchParams(window.location.search); }
  `,
  "@/features/notifications/notification-realtime-provider": `
    export function useNotificationRealtime() { return { unreadCount: 0 }; }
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
  dom.window.scrollTo = dom.window.HTMLElement.prototype.scrollTo = () => {};
  Object.defineProperties(globalThis, {
    window: { configurable: true, value: dom.window },
    document: { configurable: true, value: dom.window.document },
    HTMLElement: { configurable: true, value: dom.window.HTMLElement },
    Event: { configurable: true, value: dom.window.Event },
    MouseEvent: { configurable: true, value: dom.window.MouseEvent },
    IS_REACT_ACT_ENVIRONMENT: { configurable: true, value: true, writable: true },
  });
  ({ createRoot } = await import("react-dom/client"));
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

for (const [provider, label, moving] of [
  ["google", "Google로 로그인", "Google로 이동 중..."],
  ["naver", "네이버 로그인", "네이버로 이동 중..."],
]) {
  test(`로그인 첫 화면에서 ${label}을 선택하면 복귀 경로를 전달하고 중복 선택을 막는다`, async () => {
    setupGlobals();
    const root = createRoot(document.getElementById("root"));
    try {
      await act(async () => root.render(React.createElement(GoogleAuthPanel, { returnTo: "/bids" })));
      const google = button("Google로 로그인");
      const naver = button("네이버 로그인");
      assert.equal(google.disabled, false);
      assert.equal(naver.disabled, false);

      await click(button(label));
      assert.equal(globalThis.__MATE_SIGNUP_RESTART_PROVIDER__, provider);
      assert.equal(globalThis.__MATE_SIGNUP_RESTART__, "/bids");
      assert.ok(button(moving));
      assert.equal(google.disabled, true);
      assert.equal(naver.disabled, true);
    } finally {
      await act(async () => root.unmount());
    }
  });
}

for (const [pathname, frameId, provider] of [
  ["/preview/auth/signup", undefined, "네이버 로그인"],
  ["/preview/frames/2306-88681", "2306:88681", "Google로 로그인"],
  ["/preview/frames/3140-119739", "3140:119739", null],
]) {
  test(`${pathname} 미리보기에서 주소가 그대로여도 로그인과 가입 단계에 맞는 헤더를 표시한다`, async () => {
    setupGlobals();
    const { SiteHeader } = await vite.ssrLoadModule("/src/components/site-header.tsx");
    const { PreviewProvider } = await vite.ssrLoadModule("/src/features/reference-preview/preview-provider.tsx");
    const { PreviewOnboarding } = await vite.ssrLoadModule("/src/features/reference-preview/preview-onboarding.tsx");
    const root = createRoot(document.getElementById("root"));
    window.history.replaceState(null, "", pathname);
    function checkHeader(login) {
      assert.equal(window.location.pathname, pathname);
      assert.equal(document.querySelectorAll("header").length, 1);
      const close = document.querySelector('a[aria-label="가입 닫기"]');
      assert.equal(close?.getAttribute("href"), "/preview/home");
      assert.equal(close.classList.contains("text-grayscale-700"), login);
      assert.ok(close.classList.contains(login ? "size-6" : "size-8"));
      assert.equal(document.querySelector("header span").classList.contains("text-primary-400"), login);
    }
    try {
      await act(async () => root.render(React.createElement(PreviewProvider, { initialProfile: {}, initialAlerts: [] },
        React.createElement(SiteHeader),
        React.createElement(PreviewOnboarding, { signup: true, frameId }),
      )));
      if (provider) {
        checkHeader(true);
        await click(button(provider));
      }
      checkHeader(false);
      await click(button("뒤로가기"));
      checkHeader(true);
    } finally {
      await act(async () => root.unmount());
      window.history.replaceState(null, "", "/auth/signup");
    }
  });
}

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
  delete globalThis.__MATE_SIGNUP_RESTART_PROVIDER__;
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

async function signupBirthDate(t) {
  setupGlobals();
  const root = createRoot(document.getElementById("root"));
  t.after(() => act(async () => root.unmount()));
  await act(async () => root.render(React.createElement(SocialSignupClient, {
    returnTo: "/bids", flowId: "00000000-0000-4000-8000-000000000123",
  })));
  await flushEffects();
  await click(button("필수 약관에 모두 동의"));
  return document.querySelector('input[autocomplete="bday"]');
}

async function enterBirthDate(input, value) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set.call(input, value);
    input.dispatchEvent(new window.Event("input", { bubbles: true }));
  });
}

async function pressKey(target, key, options = {}) {
  const event = new window.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...options });
  await act(async () => { target.dispatchEvent(event); });
  return event.defaultPrevented;
}

test("생년월일 달력에서 윤일을 선택해도 동의와 가입 입력을 유지하고 제출 시에만 날짜를 보낸다", async t => {
  const input = await signupBirthDate(t);
  await enterBirthDate(input, "2024-01-31");
  const trigger = button("생년월일 달력 열기");
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
  await click(trigger);
  assert.equal(trigger.getAttribute("aria-expanded"), "true");
  assert.equal(trigger.getAttribute("aria-controls"), document.querySelector('[role="dialog"]').id);
  assert.equal(button("2024년 1월 31일").getAttribute("aria-pressed"), "true");
  await click(button("다음 달"));
  assert.equal(document.activeElement, button("2024년 2월 29일"));
  assert.equal(input.value, "2024-01-31");
  await click(button("2024년 2월 29일"));
  assert.equal(document.activeElement, input);
  assert.equal(document.querySelector('[role="dialog"]'), null);
  assert.equal(input.value, "2024-02-29");
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
  assert.equal(globalThis.__MATE_SIGNUP_WRITE_COUNT__, 0);
  await click(button("메이트 시작하기"));
  assert.equal(globalThis.__MATE_SIGNUP_WRITE_COUNT__, 1);
  assert.equal(globalThis.__MATE_SIGNUP_COMMAND__.birthDate, "2024-02-29");
});

test("생년월일의 여섯째 주와 연도 경계를 탐색하다 빈 곳을 클릭한 뒤 Esc로 닫고 생년월일을 지울 수 있다", async t => {
  const input = await signupBirthDate(t);
  await enterBirthDate(input, "2025-03-31");
  assert.ok(await pressKey(input, "Enter"));
  assert.equal(document.activeElement, button("2025년 3월 31일"));
  await pressKey(document.activeElement, "PageUp", { shiftKey: true });
  assert.equal(document.activeElement, button("2024년 3월 31일"));
  await pressKey(document.activeElement, "ArrowRight");
  assert.equal(document.activeElement, button("2024년 4월 1일"));
  const dialog = document.querySelector('[role="dialog"][aria-label="생년월일 달력"]');
  assert.equal(dialog.closest("label"), null);
  assert.ok([...dialog.querySelectorAll("button")].every(b => b.type === "button"));
  await click(dialog);
  await act(async () => document.activeElement.blur());
  await pressKey(document.body, "Escape");
  assert.equal(document.querySelector('[role="dialog"]'), null);
  assert.equal(document.activeElement, input);
  assert.equal(input.value, "2025-03-31");
  await click(button("생년월일 지우기"));
  assert.equal(input.value, "");
  assert.equal(document.activeElement, input);
  assert.equal(document.querySelector('button[aria-label="생년월일 지우기"]'), null);
  assert.equal(globalThis.__MATE_SIGNUP_WRITE_COUNT__, 0);
  await click(button("메이트 시작하기"));
  assert.equal(globalThis.__MATE_SIGNUP_WRITE_COUNT__, 1);
  assert.equal("birthDate" in globalThis.__MATE_SIGNUP_COMMAND__, false);
});

test("달력에서 연도를 바로 바꾸면 윤일과 오늘 경계를 지키고 날짜를 누를 때만 입력값이 바뀐다", async t => {
  const input = await signupBirthDate(t);
  const selectYear = async year => {
    const select = document.querySelector('select[aria-label="생년월일 연도"]');
    assert.ok(select);
    assert.equal(select.options[0].value, input.max.slice(0, 4));
    assert.equal(select.options[select.options.length - 1].value, "1900");
    await act(async () => {
      select.value = year;
      select.dispatchEvent(new window.Event("change", { bubbles: true }));
    });
  };

  await enterBirthDate(input, "2024-02-29");
  await click(input);
  await selectYear("1994");
  assert.equal(input.value, "2024-02-29");
  assert.equal(document.activeElement, button("1994년 2월 28일"));
  await click(button("1994년 2월 28일"));
  assert.equal(input.value, "1994-02-28");

  await enterBirthDate(input, "2000-12-31");
  await click(input);
  const [year, month, day] = input.max.split("-");
  await selectYear(year);
  assert.equal(document.activeElement, button(`${year}년 ${Number(month)}월 ${Number(day)}일`));
  await pressKey(document.activeElement, "Escape");
  assert.equal(document.activeElement, input);
  assert.equal(input.value, "2000-12-31");
  assert.equal(button("생년월일 달력 열기").getAttribute("aria-expanded"), "false");
  assert.equal(globalThis.__MATE_SIGNUP_WRITE_COUNT__, 0);
});

test("생년월일 연도를 연속으로 바꿔도 연도 선택칸에 포커스가 남고 날짜를 확정하지 않는다", async t => {
  const input = await signupBirthDate(t);
  await enterBirthDate(input, "2024-02-29");
  await click(input);
  const select = document.querySelector('select[aria-label="생년월일 연도"]');
  await act(async () => select.focus());
  for (const year of ["2023", "2022"]) {
    await act(async () => {
      select.value = year;
      select.dispatchEvent(new window.Event("change", { bubbles: true }));
    });
    assert.equal(document.activeElement.getAttribute("aria-label"), "생년월일 연도");
    assert.equal(button(year + "년 2월 28일").tabIndex, 0);
    assert.equal(input.value, "2024-02-29");
  }
  await pressKey(document.activeElement, "Escape");
  assert.equal(document.activeElement, input);
  assert.equal(input.value, "2024-02-29");
});

test("가입 달력은 1900년 1월 1일과 오늘을 넘어갈 수 없고 바깥을 누르면 닫힌다", async t => {
  const input = await signupBirthDate(t);
  assert.equal(input.min, "1900-01-01");
  await enterBirthDate(input, input.min);
  await pressKey(input, "ArrowDown", { altKey: true });
  assert.ok(button("이전 달").disabled);
  await pressKey(document.activeElement, "ArrowLeft");
  assert.equal(document.activeElement, button("1900년 1월 1일"));
  await act(async () => document.body.dispatchEvent(new window.MouseEvent("pointerdown", { bubbles: true })));
  assert.equal(document.querySelector('[role="dialog"]'), null);
  assert.equal(button("생년월일 달력 열기").getAttribute("aria-expanded"), "false");

  await enterBirthDate(input, "");
  await click(input);
  const today = new Date();
  const month = today.getMonth() + 1;
  const year = today.getFullYear();
  const day = today.getDate();
  const label = year + "년 " + month + "월 ";
  assert.ok(button("다음 달").disabled);
  await pressKey(document.activeElement, "ArrowRight");
  assert.equal(document.activeElement, button(label + day + "일"));
  if (day < new Date(year, month, 0).getDate()) assert.ok(button(label + (day + 1) + "일").disabled);
  assert.equal(input.value, "");
  assert.equal(globalThis.__MATE_SIGNUP_WRITE_COUNT__, 0);
});

test("생년월일 연도가 다섯 자리여도 달력은 오늘 열리고 선택 전까지 오류가 있는 입력값을 보존한다", async t => {
  const input = await signupBirthDate(t);
  await enterBirthDate(input, "11994-09-28");
  assert.equal(input.value, "11994-09-28");
  assert.equal(input.validity.rangeOverflow, true);
  await click(input);
  const [year, month, day] = input.max.split("-").map(Number);
  assert.equal(document.activeElement, button(`${year}년 ${month}월 ${day}일`));
  assert.ok(button("다음 달").disabled);
  await pressKey(document.activeElement, "Escape");
  assert.equal(input.value, "11994-09-28");
  assert.equal(input.validity.rangeOverflow, true);
  await click(button("메이트 시작하기"));
  assert.equal(globalThis.__MATE_SIGNUP_WRITE_COUNT__, 0);
});
