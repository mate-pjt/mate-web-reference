import assert from "node:assert/strict";
import test from "node:test";
import { createAuthenticatedFetchSession, hasAttemptedSessionRecovery } from "./authenticated-fetch.ts";

const auth = (id = 1, accessToken = "old") => ({ account: { id }, accessToken });
const response = (status, code) => Response.json({ isSuccess: status === 200, code }, { status });
const request = (session, token = "old", extra = {}) => session.authenticatedFetch("https://api.example.test/command", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: '{"expectedVersion":3}', ...extra });
const gate = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };

test("parallel expired writes share one refresh and replay each body once", async (t) => {
  const session = createAuthenticatedFetchSession();
  const pending = gate();
  let refreshes = 0;
  const calls = [];
  const refresh = async () => { refreshes++; await pending.promise; const next = auth(1, "new"); session.setSession(next, refresh, () => {}); return next; };
  session.setSession(auth(), refresh, () => {});
  t.mock.method(globalThis, "fetch", async (_, init) => {
    calls.push([init.headers.get("Authorization"), init.body]);
    return init.headers.get("Authorization") === "Bearer old" ? response(401, "ACCESS_TOKEN_INVALID") : response(200);
  });
  const requests = [request(session), request(session), request(session)];
  await new Promise(r => setTimeout(r, 10));
  assert.equal(refreshes, 1);
  pending.resolve();
  assert.ok((await Promise.all(requests)).every(r => r.status === 200));
  assert.equal(calls.length, 6);
  assert.ok(calls.every(([, body]) => body === '{"expectedVersion":3}'));
});

test("new requests with a known previous token use the current token before sending", async (t) => {
  const session = createAuthenticatedFetchSession();
  session.setSession(auth(), async () => auth(), () => {});
  session.setSession(auth(1, "new"), async () => auth(), () => {});
  t.mock.method(globalThis, "fetch", async (_, init) => { assert.equal(init.headers.get("Authorization"), "Bearer new"); return response(200); });
  assert.equal((await request(session)).status, 200);
});

test("permission errors, business 401 and replaced sessions never replay mutations", async (t) => {
  for (const [status, code] of [[403, "FORBIDDEN"], [403, "AUTHENTICATION_ACCOUNT_NOT_ACTIVE"], [401, "CI012"], [401, "SESSION_REPLACED"], [401, "SESSION_INVALID"]]) {
    const session = createAuthenticatedFetchSession();
    let expired = 0;
    session.setSession(auth(), async () => assert.fail("must not refresh"), () => { expired++; });
    const mock = t.mock.method(globalThis, "fetch", async () => response(status, code));
    assert.equal((await request(session)).status, status);
    assert.equal(mock.mock.calls.length, 1);
    assert.equal(expired, code.startsWith("SESSION_") || code === "AUTHENTICATION_ACCOUNT_NOT_ACTIVE" ? 1 : 0);
    mock.mock.restore();
  }
});

test("a failed refreshed token stops after one retry and expires the session", async (t) => {
  const session = createAuthenticatedFetchSession();
  let refreshes = 0; let expired = 0;
  const expire = () => { expired++; };
  const refresh = async () => { refreshes++; session.setSession(auth(1, "new"), refresh, expire); return auth(1, "new"); };
  session.setSession(auth(), refresh, expire);
  const mock = t.mock.method(globalThis, "fetch", async () => response(401, "ACCESS_TOKEN_INVALID"));
  const result = await request(session);
  assert.equal(result.status, 401);
  assert.equal(hasAttemptedSessionRecovery(result), true);
  assert.equal(refreshes, 1); assert.equal(expired, 1); assert.equal(mock.mock.calls.length, 2);
});

test("account switch during refresh rejects the old mutation without replay", async (t) => {
  const session = createAuthenticatedFetchSession();
  const pending = gate();
  const started = gate();
  session.setSession(auth(), async () => { started.resolve(); await pending.promise; return auth(2, "account-b"); }, () => {});
  const mock = t.mock.method(globalThis, "fetch", async () => response(401, "ACCESS_TOKEN_INVALID"));
  const result = request(session);
  await started.promise;
  session.setSession(auth(2, "account-b"), async () => auth(2, "account-b"), () => {});
  pending.resolve();
  assert.equal((await result).status, 401);
  assert.equal((await request(session)).status, 401);
  assert.equal(mock.mock.calls.length, 1);
});

test("logout/relogin to same account invalidates previous request lifetime and successful late data", async (t) => {
  const session = createAuthenticatedFetchSession();
  const pending = gate();
  session.setSession(auth(), async () => auth(), () => {});
  t.mock.method(globalThis, "fetch", async () => { await pending.promise; return response(200); });
  const result = request(session);
  session.setSession(null, async () => auth(), () => {});
  session.setSession(auth(1, "new-login"), async () => auth(), () => {});
  pending.resolve();
  assert.equal((await result).status, 401);
});

test("aborted request is not replayed after refresh completes", async (t) => {
  const session = createAuthenticatedFetchSession();
  const abort = new AbortController();
  const refresh = async () => { abort.abort(); session.setSession(auth(1, "new"), refresh, () => {}); return auth(1, "new"); };
  session.setSession(auth(), refresh, () => {});
  const mock = t.mock.method(globalThis, "fetch", async () => response(401, "ACCESS_TOKEN_INVALID"));
  await assert.rejects(request(session, "old", { signal: abort.signal }), { name: "AbortError" });
  assert.equal(mock.mock.calls.length, 1);
});
