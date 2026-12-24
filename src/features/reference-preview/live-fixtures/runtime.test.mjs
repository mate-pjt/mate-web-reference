import assert from "node:assert/strict";
import { resolveObjectURL } from "node:buffer";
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

test("팀원 사진 미리보기는 외부 요청 없이 본인 사진만 바꾸고 같은 시나리오에서 재조회된다", async t => {
  const transport = await vite.ssrLoadModule("/src/data/reference-preview/live-transport.ts");
  const { uploadAccountProfilePhoto } = await vite.ssrLoadModule("/src/data/company-team/client.ts");
  const scenario = "team-viewer";
  const session = runtime.getLiveFixtureRuntime(scenario);
  const uninstall = transport.installLiveFixtureTransport(session.handler);
  const originalWindow = globalThis.window;
  globalThis.window = { location: { pathname: "/preview/live/my/team/members/12" } };
  const network = t.mock.method(globalThis, "fetch", () => { throw new Error("미리보기에서 외부 전송을 시도했습니다."); });
  const base = "/api/v1/companies/77/members";
  const get = async (current, path) => (await (await request(current, "GET", path)).json()).data;
  try {
    const file = new File(["photo"], "mine.png", { type: "image/png" });
    const url = await uploadAccountProfilePhoto(transport.LIVE_FIXTURE_TOKEN, file, new AbortController().signal);
    assert.match(url, /^blob:/);
    assert.equal(await resolveObjectURL(url).text(), "photo");
    assert.equal(network.mock.callCount(), 0);
    const writes = transport.readLiveFixtureRequests();
    assert.deepEqual(writes.map(r => r.method), ["POST", "PUT", "PUT"]);
    assert.match(writes[1].path, /^\/preview\/live\/mock-files\/account-photo\//);
    const same = runtime.getLiveFixtureRuntime(scenario);
    assert.equal((await get(same, base + "/12")).profileImageUrl, url);
    assert.equal((await get(same, base + "/13")).profileImageUrl, null);
    assert.deepEqual((await get(same, base)).content.map(m => m.profileImageUrl), [url, null]);
    assert.equal((await get(runtime.createLiveFixtureRuntime("team"), base + "/12")).profileImageUrl, null);
    const failed = await request(same, "PUT", "/api/v1/me/profile-photo", { uploadId: crypto.randomUUID() });
    assert.equal(failed.status, 422);
    assert.equal((await get(same, base + "/12")).profileImageUrl, url);
    const replacement = new File(["new"], "next.jpg", { type: "image/jpeg" });
    const nextUrl = await uploadAccountProfilePhoto(transport.LIVE_FIXTURE_TOKEN, replacement, new AbortController().signal);
    assert.equal(await resolveObjectURL(nextUrl).text(), "new");
    assert.equal((await get(same, base + "/12")).profileImageUrl, nextUrl);
    assert.equal(resolveObjectURL(url), undefined);
    assert.equal(network.mock.callCount(), 0);
  } finally {
    uninstall();
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
    runtime.resetLiveFixtureRuntime(scenario);
  }
  assert.equal((await get(runtime.getLiveFixtureRuntime(scenario), base + "/12")).profileImageUrl, null);
});

function photoRequests(t) {
  const session = runtime.createLiveFixtureRuntime("team");
  t.after(session.dispose);
  const path = "/api/v1/me/profile-photo";
  const meta = { contentType: "image/png", sizeBytes: 3, sha256: "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad" };
  const issue = () => request(session, "POST", path + "/upload-sessions", meta);
  const open = async () => (await (await issue()).json()).data;
  const put = ({ upload }, value = "abc") => session.handler(new URL(upload.url, "https://fixture.invalid"), {
    method: upload.method, headers: upload.headers, body: new File([value], "photo.png", { type: meta.contentType }),
  });
  const confirm = ({ uploadId }) => request(session, "PUT", path, { uploadId });
  return { session, issue, open, put, confirm };
}

test("사진 업로드를 시작한 계정과 확정하려는 계정이 다르거나 전송 내용이 다르면 거절한다", async t => {
  const { session, issue, open, put, confirm } = photoRequests(t);
  const ticket = await open();
  assert.equal((await put(ticket, "bad")).status, 400);
  assert.equal((await confirm(ticket)).status, 422);
  assert.equal((await put(ticket)).status, 200);
  session.acceptAuthentication({ ...session.readAuthentication(), account: { id: 43, email: "next@example.test" } });
  assert.equal((await put(ticket)).status, 403);
  assert.equal((await confirm(ticket)).status, 422);
  const list = (await (await request(session, "GET", "/api/v1/companies/77/members")).json()).data.content;
  assert.deepEqual(list.map(m => m.profileImageUrl), [null, null]);
  session.logout();
  assert.equal((await issue()).status, 401);
});

test("두 사진 업로드 번호를 따로 사용하고 확정한 번호로는 전송과 재확정을 모두 막는다", async t => {
  const { open, put, confirm } = photoRequests(t);
  const first = await open(), second = await open();
  assert.notEqual(first.uploadId, second.uploadId);
  assert.equal((await put(first)).status, 200);
  assert.equal((await put(second)).status, 200);
  for (const ticket of [second, first]) {
    assert.equal((await confirm(ticket)).status, 200);
    assert.equal((await put(ticket)).status, 403);
    assert.equal((await confirm(ticket)).status, 422);
  }
});

test("각 번호를 발급하고 10분이 지나면 사진 전송과 확정을 막고 저장한 사진은 유지한다", async t => {
  let now = Date.parse("2026-12-13T11:00:00+09:00");
  t.mock.method(Date, "now", () => now);
  const { session, open, put, confirm } = photoRequests(t);
  const expiring = await open();
  assert.equal(Date.parse(expiring.upload.expiresAt), now + 600_000);
  now += 1;
  const valid = await open();
  now += 599_998;
  assert.equal((await put(expiring)).status, 200);
  now += 1;
  assert.equal((await put(valid)).status, 200);
  const saved = (await (await confirm(valid)).json()).data.profileImageUrl;
  assert.equal((await put(expiring)).status, 403);
  const expired = await confirm(expiring);
  assert.equal(expired.status, 422);
  assert.equal((await expired.json()).code, "ACCOUNT_PROFILE_PHOTO_UPLOAD_INVALID");
  now += 600_000;
  const member = (await (await request(session, "GET", "/api/v1/companies/77/members/12")).json()).data;
  assert.equal(member.profileImageUrl, saved);
  assert.equal(await resolveObjectURL(saved).text(), "abc");
});

test("통합 요청을 보낸 미리보기 계정이 바뀌거나 로그아웃하면 기존 요청을 철회하지 못한다", async () => {
  const session = runtime.createLiveFixtureRuntime("merge-request");
  const owner = session.readAuthentication();
  const path = "/api/v1/companies/77/merge-cases/3";
  const { data } = await (await request(session, "POST", path + "/request", { expectedRevision: 1 })).json();
  const withdraw = path + "/request-rounds/" + data.requestRound.roundId + "/withdrawals";
  session.acceptAuthentication({ ...owner, account: { ...owner.account, id: 60 } });
  assert.equal((await request(session, "POST", withdraw, { expectedRevision: data.revision })).status, 403);
  session.logout();
  assert.equal((await request(session, "POST", withdraw, { expectedRevision: data.revision })).status, 401);
  session.acceptAuthentication(owner);
  assert.deepEqual((await (await request(session, "GET", path)).json()).data, data);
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

test("공고 목록에서 전문과 전기를 검색하고 같은 세션의 회사 등록에서는 등록용 업종을 찾는다", async t => {
  t.after(() => runtime.resetLiveFixtureRuntime("figma"));
  const list = runtime.getLiveFixtureRuntime("figma", "bids");
  const search = async (session, query) => {
    const response = await request(session, "GET", "/api/v1/industries" + query);
    assert.equal(response.status, 200);
    return (await response.json()).data.items;
  };
  const items = await search(list, "");
  assert.deepEqual(items.map(item => item.code), ["4991", "0037"]);
  for (const [category, keyword, code] of [
    ["SPECIALTY_CONSTRUCTION", "금속", "4991"],
    ["ELECTRIC_COMM_FIRE", "전기", "0037"],
  ]) {
    const grouped = await search(list, "?categoryCode=" + category);
    assert.deepEqual(grouped.map(item => item.code), [code]);
    assert.deepEqual(grouped[0].categoryCodes, [category]);
    assert.deepEqual(await search(list, "?keyword=" + keyword), grouped);
  }
  const registration = runtime.getLiveFixtureRuntime("figma", "auth/company/register/business-number");
  const companyItems = await search(registration, "?keyword=실내건축");
  assert.deepEqual(companyItems.map(item => item.industryId), [9]);
  assert.deepEqual(await search(list, "?keyword=실내건축"), []);
});
