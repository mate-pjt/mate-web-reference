import assert from "node:assert/strict";
import test from "node:test";

import {
  completeGoogleOAuthSession,
  completeSocialSignup,
  logoutBrowserSession,
  refreshBrowserSession,
} from "./client.ts";
import { BROWSER_SESSION_MUTATION_LOCK_NAME } from "./browser-session-mutation-lock.ts";

const AUTHENTICATION_RESPONSE = {
  accessToken: "test-access-token",
  tokenType: "Bearer",
  expiresInSeconds: 300,
  account: { id: 1, email: "member@example.com" },
  companyContext: null,
  companyOnboarding: {
    status: "NOT_STARTED",
    availableActions: ["START_NOW", "FIND_COMPANY", "REGISTER_COMPANY"],
  },
};

const SIGNUP_REQUEST = {
  name: "테스트",
  agreementAcceptances: [
    { code: "TERMS_OF_SERVICE", version: "1" },
    { code: "PRIVACY_POLICY", version: "1" },
  ],
};

class ExclusiveLockManager {
  #queue = Promise.resolve();
  requests = [];

  request(name, options, callback) {
    this.requests.push({ name, mode: options.mode });
    const result = this.#queue.then(callback, callback);
    this.#queue = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }
}

function successResponse(url) {
  const logout = String(url).endsWith("/api/v1/auth/logout");
  return {
    ok: true,
    status: 200,
    json: async () =>
      logout
        ? { isSuccess: true }
        : { isSuccess: true, data: AUTHENTICATION_RESPONSE },
  };
}

async function withBrowserMocks(lockManager, fetchImplementation, run) {
  const navigatorDescriptor = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const fetchDescriptor = Object.getOwnPropertyDescriptor(globalThis, "fetch");

  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { locks: lockManager },
  });
  Object.defineProperty(globalThis, "fetch", {
    configurable: true,
    value: fetchImplementation,
  });

  try {
    await run();
  } finally {
    if (navigatorDescriptor) {
      Object.defineProperty(globalThis, "navigator", navigatorDescriptor);
    } else {
      delete globalThis.navigator;
    }
    if (fetchDescriptor) {
      Object.defineProperty(globalThis, "fetch", fetchDescriptor);
    } else {
      delete globalThis.fetch;
    }
  }
}

test("all four browser session cookie writers acquire the shared lock", async () => {
  const lockManager = new ExclusiveLockManager();
  const urls = [];

  await withBrowserMocks(
    lockManager,
    async (url) => {
      urls.push(String(url));
      return successResponse(url);
    },
    async () => {
      await refreshBrowserSession();
      await logoutBrowserSession();
      await completeSocialSignup(SIGNUP_REQUEST);
      await completeGoogleOAuthSession();
    },
  );

  assert.equal(lockManager.requests.length, 4);
  assert.ok(
    lockManager.requests.every(
      (request) =>
        request.name === BROWSER_SESSION_MUTATION_LOCK_NAME &&
        request.mode === "exclusive",
    ),
  );
  assert.deepEqual(
    urls.map((url) => new URL(url).pathname),
    [
      "/api/v1/auth/token/refresh",
      "/api/v1/auth/logout",
      "/api/v1/auth/social-signups",
      "/api/v1/auth/oauth/google/session-completions",
    ],
  );
});

test("signup completion and OAuth session completion start fetch serially", async () => {
  const lockManager = new ExclusiveLockManager();
  let releaseFirst;
  const firstGate = new Promise((resolve) => {
    releaseFirst = resolve;
  });
  const events = [];
  let active = 0;
  let maxConcurrency = 0;

  await withBrowserMocks(
    lockManager,
    async (url) => {
      active += 1;
      maxConcurrency = Math.max(maxConcurrency, active);
      const pathname = new URL(String(url)).pathname;
      events.push(`${pathname}:start`);
      if (events.length === 1) await firstGate;
      events.push(`${pathname}:end`);
      active -= 1;
      return successResponse(url);
    },
    async () => {
      const signup = completeSocialSignup(SIGNUP_REQUEST);
      await Promise.resolve();
      const completion = completeGoogleOAuthSession();
      await Promise.resolve();

      assert.deepEqual(events, ["/api/v1/auth/social-signups:start"]);
      releaseFirst();
      await Promise.all([signup, completion]);
    },
  );

  assert.equal(maxConcurrency, 1);
  assert.deepEqual(events, [
    "/api/v1/auth/social-signups:start",
    "/api/v1/auth/social-signups:end",
    "/api/v1/auth/oauth/google/session-completions:start",
    "/api/v1/auth/oauth/google/session-completions:end",
  ]);
});
