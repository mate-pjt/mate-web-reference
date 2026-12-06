import assert from "node:assert/strict";
import test from "node:test";

import {
  beginGoogleAuthentication,
  beginSocialAuthentication,
  completeSocialOAuthSession,
  readSocialAuthProvider,
  getCurrentSocialSignup,
  completeGoogleOAuthSession,
  completeSocialSignup,
  logoutBrowserSession,
  refreshBrowserSession,
} from "./client.ts";
import { BROWSER_SESSION_MUTATION_LOCK_NAME } from "./browser-session-mutation-lock.ts";
import { installLiveFixtureTransport } from "../reference-preview/live-transport.ts";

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

const FLOW_ID = "00000000-0000-4000-8000-000000000123";

const SIGNUP_REQUEST = {
  name: "테스트",
  agreementAcceptances: [
    { code: "TERMS_OF_SERVICE", version: "1" },
    { code: "PRIVACY_POLICY", version: "1" },
  ],
};

test("queued mock signup is cancelled locally after navigation instead of calling the real cookie API", async () => {
  const previousWindow = globalThis.window;
  globalThis.window = { location: { pathname: "/preview/live/auth/signup" } };
  let queued;
  let networkCalls = 0;
  let mockCalls = 0;
  const dispose = installLiveFixtureTransport(async () => { mockCalls++; return Response.json({ isSuccess: true, data: AUTHENTICATION_RESPONSE }); });
  const lockManager = { request: (_name, _options, callback) => new Promise((resolve, reject) => { queued = () => callback().then(resolve, reject); }) };
  try {
    await withBrowserMocks(lockManager, async () => { networkCalls++; return successResponse("signup"); }, async () => {
      const pending = completeSocialSignup(FLOW_ID, SIGNUP_REQUEST);
      const rejected = assert.rejects(pending, error => error.code === "FIXTURE_CONTEXT_CLOSED");
      globalThis.window.location.pathname = "/bids";
      await queued();
      await rejected;
      assert.equal(networkCalls, 0);
      assert.equal(mockCalls, 0);
    });
  } finally {
    dispose();
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});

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
      await completeSocialSignup(FLOW_ID, SIGNUP_REQUEST);
      await completeGoogleOAuthSession(FLOW_ID);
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
      const signup = completeSocialSignup(FLOW_ID, SIGNUP_REQUEST);
      await Promise.resolve();
      const completion = completeGoogleOAuthSession(FLOW_ID);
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


test("Google login uses the actual frontend Origin and preserves the return path", () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "window");
  let destination;
  Object.defineProperty(globalThis, "window", { configurable: true, value: {
    location: { origin: "https://local.mate-bid.com:3000", assign: (url) => { destination = new URL(url); } },
  } });
  try {
    beginGoogleAuthentication("/bids?page=2");
    assert.equal(destination.pathname, "/api/v1/auth/oauth/google/authorizations");
    assert.equal(destination.searchParams.get("returnOrigin"), "https://local.mate-bid.com:3000");
    assert.equal(destination.searchParams.get("returnTo"), "/bids?page=2");
  } finally {
    if (descriptor) Object.defineProperty(globalThis, "window", descriptor);
    else delete globalThis.window;
  }
});

test("네이버 로그인은 네이버 시작 경로로 이동하고 같은 복귀 정보를 넘긴다", () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "window");
  let destination;
  Object.defineProperty(globalThis, "window", { configurable: true, value: {
    location: { origin: "https://local.mate-bid.com:3000", pathname: "/auth", assign: (url) => { destination = new URL(url); } },
  } });
  try {
    beginSocialAuthentication("naver", "/bids");
    assert.equal(destination.pathname, "/api/v1/auth/oauth/naver/authorizations");
    assert.equal(destination.searchParams.get("returnOrigin"), "https://local.mate-bid.com:3000");
    assert.equal(destination.searchParams.get("returnTo"), "/bids");
  } finally {
    if (descriptor) Object.defineProperty(globalThis, "window", descriptor);
    else delete globalThis.window;
  }
});

test("콜백의 provider=naver만 네이버로 읽고 나머지는 Google로 본다", () => {
  assert.equal(readSocialAuthProvider("naver"), "naver");
  assert.equal(readSocialAuthProvider(undefined), "google");
  assert.equal(readSocialAuthProvider("google"), "google");
  assert.equal(readSocialAuthProvider("kakao"), "google");
});

test("네이버 로그인 완료는 네이버 완료 경로로 같은 flowId와 쿠키를 보낸다", async () => {
  const calls = [];
  await withBrowserMocks(new ExclusiveLockManager(), async (url, init) => {
    calls.push({ url: new URL(url), init });
    return successResponse(url);
  }, async () => {
    await completeSocialOAuthSession(FLOW_ID, "naver");
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url.pathname, "/api/v1/auth/oauth/naver/session-completions");
  assert.deepEqual(calls[0].url.searchParams.getAll("flowId"), [FLOW_ID]);
  assert.equal(calls[0].init.credentials, "include");
  assert.equal(calls[0].init.method, "POST");
});

test("completion and both signup requests carry the selected flow and include browser cookies", async () => {
  const calls = [];
  await withBrowserMocks(new ExclusiveLockManager(), async (url, init) => {
    calls.push({ url: new URL(url), init });
    return successResponse(url);
  }, async () => {
    await completeGoogleOAuthSession(FLOW_ID);
    await getCurrentSocialSignup(FLOW_ID);
    await completeSocialSignup(FLOW_ID, SIGNUP_REQUEST);
  });
  assert.equal(calls.length, 3);
  assert.deepEqual(calls.map(({ url }) => url.pathname), [
    "/api/v1/auth/oauth/google/session-completions",
    "/api/v1/auth/social-signups/current",
    "/api/v1/auth/social-signups",
  ]);
  for (const { url, init } of calls) {
    assert.deepEqual(url.searchParams.getAll("flowId"), [FLOW_ID]);
    assert.equal(init.credentials, "include");
    assert.equal(init.cache, "no-store");
    assert.equal(new Headers(init.headers).has("Origin"), false);
  }
  assert.deepEqual(JSON.parse(calls[2].init.body), SIGNUP_REQUEST);
});
