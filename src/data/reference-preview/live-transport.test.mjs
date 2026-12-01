import assert from "node:assert/strict";
import test from "node:test";
import { authenticatedFetch } from "../auth/authenticated-fetch.ts";
import { installLiveFixtureTransport, LIVE_FIXTURE_TOKEN, previewAwareFetch, readLiveFixtureRequests } from "./live-transport.ts";
import { isFixtureFileAllowed } from "./fixture-files.ts";

test("mock routes cannot fall through to real API, cookie auth, or upload requests", async () => {
  const originalFetch = globalThis.fetch;
  const originalWindow = globalThis.window;
  let networkCalls = 0;
  let observed;
  globalThis.window = { location: { pathname: "/preview/live/alarms" } };
  globalThis.fetch = async () => { networkCalls += 1; return Response.json({ real: true }); };
  const dispose = installLiveFixtureTransport(async (url, init) => {
    observed = init;
    return url.pathname === "/api/v1/me/notifications"
      ? Response.json({ isSuccess: true, data: { content: [] } })
      : null;
  });
  try {
    const response = await authenticatedFetch("https://api.example.test/api/v1/me/notifications", { credentials: "include", headers: { Authorization: "Bearer must-not-be-sent", Cookie: "must-not-be-sent", "Idempotency-Key": "fixture-request-key", "Content-Type": "application/pdf" } });
    assert.equal(response.status, 200);
    assert.equal(observed.credentials, "omit");
    assert.equal(new Headers(observed.headers).has("Authorization"), false);
    assert.equal(new Headers(observed.headers).has("Cookie"), false);
    assert.equal(new Headers(observed.headers).get("Idempotency-Key"), "fixture-request-key");
    assert.equal(new Headers(observed.headers).get("Content-Type"), "application/pdf");
    assert.equal((await authenticatedFetch("https://api.example.test/api/v1/unknown")).status, 501);
    assert.equal((await previewAwareFetch("https://api.example.test/api/v1/auth/logout", { method: "POST" })).status, 501);
    assert.equal((await previewAwareFetch("https://uploads.example.test/private-upload", { method: "PUT", body: "fake file" })).status, 501);
    assert.equal(networkCalls, 0);
    assert.deepEqual(readLiveFixtureRequests().map(row => row.status), [200, 501, 501, 501]);
    dispose();
    assert.equal((await authenticatedFetch("https://api.example.test/api/v1/me/notifications")).status, 501, "unmounted fixture never falls back either");
    assert.equal(networkCalls, 0);
  } finally {
    dispose();
    globalThis.fetch = originalFetch;
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
  }
});

test("normal routes retain real transport while late synthetic credentials are rejected locally", async () => {
  const originalFetch = globalThis.fetch;
  const originalWindow = globalThis.window;
  let networkCalls = 0;
  globalThis.window = { location: { pathname: "/alarms" } };
  globalThis.fetch = async () => { networkCalls += 1; return Response.json({ real: true }); };
  try {
    assert.equal((await authenticatedFetch("https://api.example.test/api/v1/me/notifications", { headers: { Authorization: `Bearer ${LIVE_FIXTURE_TOKEN}` } })).status, 401);
    assert.equal(networkCalls, 0);
    assert.equal((await authenticatedFetch("https://api.example.test/api/v1/bid-notices")).status, 200);
    assert.equal(networkCalls, 1);
    assert.equal((await previewAwareFetch("https://api.example.test/api/v1/auth/refresh")).status, 200);
    assert.equal(networkCalls, 2);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
  }
});

test("mock file links only allow local fixture assets while real file views are unchanged", () => {
  const location = { pathname: "/preview/live/my/documents", origin: "https://local.mate-bid.com:3000" };
  assert.equal(isFixtureFileAllowed("/fixtures/company-certificate.pdf", location), true);
  assert.equal(isFixtureFileAllowed("https://local.mate-bid.com:3000/fixtures/company-certificate.pdf", location), true);
  for (const href of ["https://api.example.test/fixtures/file.pdf", "/api/v1/files/secret", "//files.example.test/a.pdf", "blob:https://local.mate-bid.com:3000/unknown", "/fixtures/../api/file", "data:application/pdf,test"]) {
    assert.equal(isFixtureFileAllowed(href, location), false, href);
  }
  assert.equal(isFixtureFileAllowed("https://signed.example.test/file.pdf", { ...location, pathname: "/my/documents" }), true);
});

test("fixture request evidence survives same-session navigation and late responses stay in their original session", async () => {
  const { liveFixtureFetch } = await import("./live-transport.ts");
  let resolveLate;
  const first = async url => url.pathname === "/late" ? new Promise(resolve => { resolveLate = resolve; }) : Response.json({ ok: true });
  const dispose = installLiveFixtureTransport(first);
  await liveFixtureFetch("https://fixture.invalid/first");
  dispose(); installLiveFixtureTransport(first);
  assert.deepEqual(readLiveFixtureRequests().map(r => r.path), ["/first"]);
  const late = liveFixtureFetch("https://fixture.invalid/late");
  const stopSecond = installLiveFixtureTransport(async () => Response.json({ ok: true }));
  try {
    assert.deepEqual(readLiveFixtureRequests(), []);
    resolveLate(Response.json({ ok: true })); await late;
    assert.deepEqual(readLiveFixtureRequests(), []);
    const stopFirst = installLiveFixtureTransport(first);
    assert.deepEqual(readLiveFixtureRequests().map(r => r.path), ["/first", "/late"]);
    stopFirst();
  } finally { stopSecond(); }
});
