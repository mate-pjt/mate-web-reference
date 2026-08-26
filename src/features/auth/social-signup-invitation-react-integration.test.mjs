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

let dom;
let vite;
let SocialSignupClient;

const virtualModules = {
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
    export class AuthApiError extends Error {}
    export function beginGoogleAuthentication() {}
    export function getCurrentSocialSignup() { return Promise.resolve(globalThis.__MATE_SIGNUP_CONTEXT__); }
    export function completeSocialSignup(command) {
      globalThis.__MATE_SIGNUP_COMMAND__ = command;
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
  vite = await createServer({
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
});

after(async () => {
  await vite?.close();
  dom?.window.close();
});

test("new Google account resumes the fixed invitation handoff immediately after signup", async () => {
  const routes = setupGlobals();
  const root = createRoot(document.getElementById("root"));
  try {
    act(() => flushSync(() => root.render(React.createElement(SocialSignupClient, {
      returnTo: "/auth/company/invitations",
    }))));
    await flushEffects();
    await click(button("필수 약관에 모두 동의"));
    await click(button("Mate 시작하기"));
    await flushEffects();

    assert.deepEqual(routes, ["/auth/company/invitations"]);
    assert.equal(globalThis.__MATE_ACCEPTED_AUTH__, globalThis.__MATE_SIGNUP_AUTHENTICATION__);
    assert.equal(document.body.textContent.includes("Mate 가입 완료"), false);
  } finally {
    await act(async () => root.unmount());
  }
});

test("ordinary signup still shows the existing completion choices", async () => {
  const routes = setupGlobals();
  const root = createRoot(document.getElementById("root"));
  try {
    act(() => flushSync(() => root.render(React.createElement(SocialSignupClient, {
      returnTo: "/bids",
    }))));
    await flushEffects();
    await click(button("필수 약관에 모두 동의"));
    await click(button("Mate 시작하기"));
    await flushEffects();

    assert.deepEqual(routes, []);
    assert.match(document.body.textContent, /Mate 가입 완료/);
    assert.match(document.body.textContent, /기존 회사 찾기/);
    assert.match(document.body.textContent, /회사 등록/);
  } finally {
    await act(async () => root.unmount());
  }
});

function setupGlobals() {
  document.body.innerHTML = "<div id='root'></div>";
  const routes = [];
  globalThis.__MATE_SIGNUP_ROUTER__ = { replace: (path) => routes.push(path) };
  globalThis.__MATE_SIGNUP_CONTEXT__ = {
    verifiedEmail: "new@example.com",
    suggestedName: "신규 사용자",
    requiredAgreements: [
      { code: "TERMS_OF_SERVICE", version: "v1", title: "서비스 이용약관" },
      { code: "PRIVACY_POLICY", version: "v1", title: "개인정보 처리방침" },
    ],
  };
  globalThis.__MATE_SIGNUP_AUTHENTICATION__ = {
    accessToken: "access",
    account: { id: 1, displayName: "신규 사용자", email: "new@example.com" },
    companyContext: null,
  };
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
