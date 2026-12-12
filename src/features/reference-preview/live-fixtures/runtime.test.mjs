import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

let vite, cacheDir, runtime;
before(async () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
  cacheDir = await mkdtemp(path.join(tmpdir(), "mate-runtime-fixture-"));
  vite = await createServer({ root, cacheDir, appType: "custom", logLevel: "silent", resolve: { alias: { "@": path.join(root, "src") } }, server: { middlewareMode: true } });
  runtime = await vite.ssrLoadModule("/src/features/reference-preview/live-fixtures/runtime.ts");
});
after(async () => { await vite?.close(); if (cacheDir) await rm(cacheDir, { recursive: true, force: true }); });
const request = (session, method, path, data) => session.handler(new URL(path, "https://fixture.invalid"), { method, ...(data ? { body: JSON.stringify(data) } : {}) });

test("accepted signup session persists without inventing a company and registration refresh reflects the mock server", async () => {
  const session = runtime.getLiveFixtureRuntime("signup-runtime-test");
  assert.equal(session.readAuthentication().companyContext, null);
  const accepted = session.acceptAuthentication({ ...session.readAuthentication(), account: { id: 51, email: "fixture@example.com" }, companyContext: null });
  assert.equal(runtime.getLiveFixtureRuntime("signup-runtime-test").readAuthentication(), accepted);
  await request(session, "POST", "/api/v1/unverified-company-registrations", { representative: true });
  assert.deepEqual(session.readAuthentication().companyContext, { companyId: 77, role: "ADMIN" });
  assert.equal(session.readAuthentication().account.id, 51);
  assert.equal(session.readAuthentication().companyOnboarding.status, "COMPLETED");
});

test("invitation acceptance preserves its VIEWER role, unknown writes stay unhandled, and scenarios are isolated", async () => {
  const session = runtime.createLiveFixtureRuntime("onboarding-invitation");
  assert.equal(await request(session, "DELETE", "/api/v1/me/notifications/1"), null);
  assert.equal(session.readAuthentication().companyContext, null);
  await request(session, "POST", "/api/v1/company-membership-invitations/acceptance", {});
  assert.deepEqual(session.readAuthentication().companyContext, { companyId: 77, role: "VIEWER" });
  assert.equal(runtime.createLiveFixtureRuntime("onboarding-invitation").readAuthentication().companyContext, null);
  assert.equal(runtime.createLiveFixtureRuntime("guest-goods").readAuthentication(), null);
  session.logout();
  assert.equal(session.readAuthentication(), null);
});

test("read count is derived from state and page navigation retains memory until explicit reset", async () => {
  const session = runtime.getLiveFixtureRuntime("read-runtime-test");
  await request(session, "PATCH", "/api/v1/me/notifications/1/read");
  const same = runtime.getLiveFixtureRuntime("read-runtime-test");
  const response = await request(same, "GET", "/api/v1/me/notifications/unread-count");
  assert.equal((await response.json()).data.unreadCount, 3);
  runtime.resetLiveFixtureRuntime("read-runtime-test");
  const reset = runtime.getLiveFixtureRuntime("read-runtime-test");
  assert.notEqual(reset, session);
  assert.equal((await (await request(reset, "GET", "/api/v1/me/notifications/unread-count")).json()).data.unreadCount, 4);
});

test("company filter availability follows registration and membership removal without recreating the fixture", async () => {
  const session = runtime.createLiveFixtureRuntime("signup-filter-availability");
  const endpoint = "/api/v1/bid-notice-filters/current";
  const data = async () => (await (await request(session, "GET", endpoint)).json()).data;
  assert.equal((await data()).canImportCompany, false);
  assert.equal((await request(session, "POST", `${endpoint}/import-company`, { expectedVersion: null })).status, 404);
  await request(session, "POST", "/api/v1/unverified-company-registrations", { representative: true });
  assert.equal((await data()).canImportCompany, true);
  const imported = (await (await request(session, "POST", `${endpoint}/import-company`, { expectedVersion: null })).json()).data;
  assert.equal(imported.canImportCompany, true);
  session.acceptAuthentication({ ...session.readAuthentication(), companyContext: null });
  assert.equal((await data()).canImportCompany, false);
  assert.equal((await request(session, "POST", `${endpoint}/import-company`, { expectedVersion: imported.version })).status, 404);
  assert.deepEqual((await data()).filter, imported.filter);
});

test("notification deletion fixture matches selected and account ALL contracts including unloaded rows", async () => {
  const session = runtime.createLiveFixtureRuntime("many");
  const selected = await request(session, "POST", "/api/v1/me/notification-deletions", { scope: "SELECTED", notificationIds: [1, 1, 2, 999] });
  assert.deepEqual((await selected.json()).data, { deletedCount: 2, unreadCount: 38 });
  const page = (await (await request(session, "GET", "/api/v1/me/notifications?page=0&size=20")).json()).data;
  assert.equal(page.content.length, 20); assert.equal(page.content[0].notificationId, 3); assert.equal(page.totalElements, 38);
  assert.deepEqual((await (await request(session, "POST", "/api/v1/me/notification-deletions", { scope: "ALL" })).json()).data, { deletedCount: 38, unreadCount: 0 });
  assert.deepEqual((await (await request(session, "POST", "/api/v1/me/notification-deletions", { scope: "ALL" })).json()).data, { deletedCount: 0, unreadCount: 0 });
  for (const body of [{ scope: "ALL", notificationIds: [1] }, { scope: "SELECTED", notificationIds: [] }, { scope: "SELECTED", notificationIds: [1.5] }, { scope: "SELECTED", notificationIds: ["1"] }]) assert.equal((await request(session, "POST", "/api/v1/me/notification-deletions", body)).status, 400);
});

test("explicit disposable-backend E2E forwards only notification routes to loopback without real credentials", async () => {
  const original = globalThis.fetch; const calls = [];
  globalThis.fetch = async (url, init) => { calls.push({ url, init }); return Response.json({ isSuccess: true, data: { deletedCount: 45, unreadCount: 0 } }); };
  try {
    const session = runtime.createLiveFixtureRuntime("backend-e2e-34567");
    const response = await session.handler(new URL("https://fixture.invalid/api/v1/me/notification-deletions"), { method: "POST", body: '{"scope":"ALL"}', headers: { Authorization: "Bearer never-forward", Cookie: "never-forward" } });
    assert.equal(response.status, 200);
    assert.equal(calls[0].url, "http://localhost:34567/api/v1/me/notification-deletions");
    assert.equal(calls[0].init.credentials, "omit");
    assert.deepEqual(calls[0].init.headers, { Accept: "application/json", "Content-Type": "application/json", Authorization: "Bearer mat254-browser-e2e" });
    await session.handler(new URL("https://fixture.invalid/api/v1/me/notifications/1/read/unsupported"), { method: "POST" });
    assert.equal(calls.length, 1);
  } finally { globalThis.fetch = original; }
});


test("deletion reload outage fixture preserves server deletion and recovers on list retry", async () => {
  const session = runtime.createLiveFixtureRuntime("delete-refresh-error");
  const deleted = await request(session, "POST", "/api/v1/me/notification-deletions", { scope: "SELECTED", notificationIds: [1] });
  assert.equal((await deleted.json()).data.deletedCount, 1);
  assert.equal((await request(session, "GET", "/api/v1/me/notifications/unread-count")).status, 200);
  assert.equal((await request(session, "GET", "/api/v1/me/notifications")).status, 503);
  assert.equal((await request(session, "GET", "/api/v1/me/notifications")).status, 503);
  const restored = (await (await request(session, "GET", "/api/v1/me/notifications")).json()).data;
  assert.equal(restored.totalElements, 39); assert.equal(restored.content[0].notificationId, 2);
});

test("소속 회사의 마지막 관리자는 팀원에게 관리자 권한을 넘겨야 탈퇴할 수 있다", async () => {
  const session = runtime.createLiveFixtureRuntime("default");
  const withdraw = () => request(session, "POST", "/api/v1/me/withdrawal", { acknowledged: true, confirmation: "확인했어요" });
  const denied = await withdraw();
  assert.equal(denied.status, 409);
  assert.equal((await denied.json()).code, "CM006");
  const permissions = await (await request(session, "GET", "/api/v1/company-permission-definitions")).json();
  const admin = permissions.data.presets.find(p => p.role === "ADMIN");
  const updated = await request(session, "PATCH", "/api/v1/company-memberships/13/permissions", {
    expectedVersion: 1, permissionCodes: admin.permissionCodes,
  });
  assert.equal(updated.status, 200);
  assert.equal((await withdraw()).status, 200);
  const solo = runtime.createLiveFixtureRuntime("unregistered");
  assert.equal((await request(solo, "POST", "/api/v1/me/withdrawal", { acknowledged: true, confirmation: "확인했어요" })).status, 200);
});

test("초대 수락으로 일반 팀원이 되면 팀 목록과 본인 권한 및 탈퇴 판단에도 같은 역할을 적용한다", async () => {
  const session = runtime.createLiveFixtureRuntime("onboarding-invitation");
  const accepted = await (await request(session, "POST", "/api/v1/company-membership-invitations/acceptance", {})).json();
  assert.equal(session.readAuthentication().companyContext.role, "VIEWER");
  const members = await (await request(session, "GET", "/api/v1/companies/77/members")).json();
  const member = members.data.content.find(item => item.accountId === 42);
  assert.equal(member.role, "VIEWER");
  assert.equal(member.capabilities.canSelfDemote, false);
  assert.ok(members.data.content.every(item => !item.capabilities.canChangePermissions && !item.capabilities.canRemove));
  assert.deepEqual(member.permissions, accepted.data.permissions);
  const own = await (await request(session, "GET", "/api/v1/companies/77/memberships/me")).json();
  assert.deepEqual(own.data.permissionCodes, accepted.data.permissions);
  assert.equal((await request(session, "POST", "/api/v1/me/withdrawal", { acknowledged: true, confirmation: "확인했어요" })).status, 200);
});
