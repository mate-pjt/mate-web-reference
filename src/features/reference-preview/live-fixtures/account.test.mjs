import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

let vite, cacheDir, createAccountFixtureHandler;
before(async () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
  cacheDir = await mkdtemp(path.join(tmpdir(), "mate-account-fixture-"));
  vite = await createServer({ root, cacheDir, appType: "custom", logLevel: "silent", resolve: { alias: { "@": path.join(root, "src") } }, server: { middlewareMode: true } });
  ({ createAccountFixtureHandler } = await vite.ssrLoadModule("/src/features/reference-preview/live-fixtures/account.ts"));
});
after(async () => { await vite?.close(); if (cacheDir) await rm(cacheDir, { recursive: true, force: true }); });
async function request(handler, method, pathname, body) {
  const response = await handler(new URL(pathname, "https://fixture.invalid"), { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return response ? { status: response.status, ...await response.json() } : null;
}
const settings = "/api/v1/me/notification-email-settings";
const verifications = "/api/v1/me/notification-email-verifications";
const flow = "00000000-0000-4000-8000-000000000123";

test("account fixtures preserve email verification and only change the in-memory recipient after valid code", async () => {
  const handler = createAccountFixtureHandler("default");
  assert.equal((await request(handler, "GET", settings)).data.alternateEmail, null);
  assert.equal((await request(handler, "PATCH", settings, { recipientType: "ALTERNATE_EMAIL" })).code, "NE001");
  const start = await request(handler, "POST", verifications, { email: "alternate@example.com" });
  assert.equal(start.isSuccess, true);
  assert.match(start.data.verificationId, /^[0-9a-f-]{36}$/);
  const confirm = `${verifications}/${start.data.verificationId}/confirm`;
  assert.equal((await request(handler, "POST", confirm, { code: "9999" })).code, "NE004");
  assert.equal((await request(handler, "GET", settings)).data.recipientEmail, "mate@pinemes.com");
  const verified = await request(handler, "POST", confirm, { code: "1234" });
  assert.equal(verified.data.recipientEmail, "alternate@example.com");
  assert.equal(verified.data.recipientType, "ALTERNATE_EMAIL");
  assert.equal((await request(createAccountFixtureHandler("default"), "GET", settings)).data.alternateEmail, null);
});

test("account fixtures enforce resend cooldown and never invent unsupported deletion or consent endpoints", async () => {
  const handler = createAccountFixtureHandler("default");
  const start = await request(handler, "POST", verifications, { email: "alternate@example.com" });
  const resend = await request(handler, "POST", `${verifications}/${start.data.verificationId}/resend`);
  assert.equal(resend.status, 429); assert.equal(resend.code, "NE003"); assert.ok(resend.retryAfterSeconds > 0);
  assert.equal((await request(handler, "POST", verifications, { email: "another@example.com" })).code, "NE003");
  for (let index = 0; index < 5; index++) {
    const failed = await request(handler, "POST", `${verifications}/${start.data.verificationId}/confirm`, { code: "9999" });
    assert.equal(failed.code, index === 4 ? "NE006" : "NE004");
  }
  assert.equal(await request(handler, "DELETE", "/api/v1/me"), null);
  assert.equal(await request(handler, "DELETE", settings), null);
  assert.equal(await request(handler, "PATCH", "/api/v1/me/night-notification-settings", { enabled: true }), null);
  assert.equal(await request(handler, "DELETE", "/api/v1/me/notifications"), null);
});

test("signup fixture exercises stale agreement recovery and rejects a consumed flow", async () => {
  const handler = createAccountFixtureHandler("signup-agreement-mismatch");
  const currentPath = `/api/v1/auth/social-signups/current?flowId=${flow}`;
  const submitPath = `/api/v1/auth/social-signups?flowId=${flow}`;
  const context = await request(handler, "GET", currentPath);
  const profile = { name: "김용찬", agreementAcceptances: context.data.requiredAgreements.map(({ code, version }) => ({ code, version })) };
  assert.equal((await request(handler, "POST", submitPath, profile)).code, "SOCIAL_SIGNUP_AGREEMENT_MISMATCH");
  const refreshed = await request(handler, "GET", currentPath);
  assert.equal(refreshed.data.requiredAgreements[0].version, "fixture-v2");
  const accepted = await request(handler, "POST", submitPath, { ...profile, agreementAcceptances: refreshed.data.requiredAgreements.map(({ code, version }) => ({ code, version })) });
  assert.equal(accepted.data.account.id, 42);
  assert.equal(accepted.data.accessToken, "mate-preview-only-never-a-real-token");
  assert.equal(accepted.data.companyContext, null);
  assert.equal((await request(handler, "POST", submitPath, profile)).status, 410);
  assert.equal((await request(handler, "GET", currentPath)).status, 410);
});

test("미리보기는 상세·야간 설정의 기본값과 부분 변경 계약을 따른다", async () => {
  const handler = createAccountFixtureHandler("default");
  const path = "/api/v1/me/notification-settings";
  assert.deepEqual((await request(handler, "GET", path)).data, { detailAlertsEnabled: true, nightAlertsEnabled: false });
  assert.equal((await request(handler, "PATCH", path, {})).code, "C001");
  assert.equal((await request(handler, "PATCH", path, { detailAlertsEnabled: null })).code, "C001");
  assert.deepEqual((await request(handler, "PATCH", path, { detailAlertsEnabled: false })).data, { detailAlertsEnabled: false, nightAlertsEnabled: false });
  assert.equal((await request(handler, "PATCH", path, { nightAlertsEnabled: "yes" })).code, "C001");
  assert.equal((await request(handler, "PATCH", path, { nightAlertsEnabled: true })).data.nightAlertsEnabled, true);
  assert.deepEqual((await request(handler, "GET", path)).data, { detailAlertsEnabled: false, nightAlertsEnabled: true });
});

test("의견 미리보기는 공백과 초과 입력을 거절하고 같은 요청 키에 다른 의견을 받지 않는다", async () => {
  const handler = createAccountFixtureHandler("default");
  const url = new URL("https://fixture.invalid/api/v1/feedback");
  const submit = message => handler(url, {
    method: "POST", body: JSON.stringify({ message }), headers: { "Idempotency-Key": "00000000-0000-4000-8000-000000000567" },
  });
  for (const message of [" ", "🙂".repeat(2001), 17, "\0", "\ud800"]) {
    const response = await submit(message);
    assert.equal(response.status, 400);
    assert.equal((await response.json()).code, "C001");
  }
  for (const message of [" 🙂", "🙂"]) {
    const response = await submit(message);
    assert.equal(response.status, 201);
    assert.deepEqual(await response.json(), { isSuccess: true });
  }
  const conflict = await submit("다른 의견");
  assert.equal(conflict.status, 409);
  assert.equal((await conflict.json()).code, "C007");
});

test("라이브 탈퇴 미리보기는 동의와 정확한 문구가 모두 있어야 성공한다", async () => {
  const handler = createAccountFixtureHandler("default");
  const path = "/api/v1/me/withdrawal";
  for (const body of [
    { acknowledged: false, confirmation: "확인했어요" },
    { acknowledged: true, confirmation: "확인했어요 " },
    { acknowledged: true, confirmation: "확인했어요", accountId: 42 },
  ]) {
    assert.equal((await request(handler, "POST", path, body)).code, "C001");
  }
  assert.deepEqual(await request(handler, "POST", path, { acknowledged: true, confirmation: "확인했어요" }), {
    status: 200, isSuccess: true,
  });
});
