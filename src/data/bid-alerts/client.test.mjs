import assert from "node:assert/strict";
import test from "node:test";
import { getBidAlerts, getMatchedEmailSetting, getNotificationSetting, releaseBidAlerts, setBidAlert, setDetailAlertsEnabled, setMatchedEmailSetting, setNightAlertsEnabled } from "./client.ts";
test("alert queries preserve backend categories and zero-based pages; updates use supported verbs", async t => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => { calls.push({ url: new URL(url), options }); return Response.json({ isSuccess: true, data: { active: true } }); });
  await getBidAlerts("test", "RESULT_COMPLETED", 2);
  await setBidAlert("test", 8, true);
  await setBidAlert("test", 8, false);
  await setMatchedEmailSetting("test", true);
  await getBidAlerts("test", "CANCELLED", 1);
  assert.equal(calls[4].url.searchParams.get("category"), "CANCELLED");
  assert.equal(calls[4].url.searchParams.get("page"), "1");
  assert.equal(calls[0].url.searchParams.get("category"), "RESULT_COMPLETED");
  assert.equal(calls[0].url.searchParams.get("page"), "2");
  assert.equal(calls[1].options.method, "PUT");
  assert.equal(calls[2].options.method, "DELETE");
  assert.equal(calls[3].options.method, "PATCH");
  assert.deepEqual(JSON.parse(calls[3].options.body), { enabled: true });
  assert.ok(calls.every(c => c.options.credentials === "include" && c.options.headers.Authorization === "Bearer test"));
});
test("failed writes are not reported as saved", async t => {
  t.mock.method(globalThis, "fetch", async () => Response.json({ isSuccess: false }, { status: 409 }));
  await assert.rejects(setBidAlert("test", 8, false), /ALERT_HTTP_409/);
});
test("bulk release posts the selected ids or ALL scope and returns released count with counts", async t => {
  const calls = [];
  const counts = { total: 1, general: 1, corrected: 0, closed: 0, resultCompleted: 0, cancelled: 0 };
  t.mock.method(globalThis, "fetch", async (url, options) => { calls.push({ url: new URL(url), options }); return Response.json({ isSuccess: true, data: { releasedCount: 2, counts } }); });
  assert.deepEqual(await releaseBidAlerts("test", { scope: "SELECTED", bidNoticeIds: [7, 8] }), { releasedCount: 2, counts });
  await releaseBidAlerts("test", { scope: "ALL" });
  assert.equal(calls[0].url.pathname, "/api/v1/me/bid-notice-alert-releases");
  assert.ok(calls.every(c => c.options.method === "POST" && c.options.headers["Content-Type"] === "application/json"));
  assert.deepEqual(JSON.parse(calls[0].options.body), { scope: "SELECTED", bidNoticeIds: [7, 8] });
  assert.deepEqual(JSON.parse(calls[1].options.body), { scope: "ALL" });
});
test("bulk release over the server limit surfaces the 400 status", async t => {
  t.mock.method(globalThis, "fetch", async () => Response.json({ isSuccess: false, code: "C001" }, { status: 400 }));
  await assert.rejects(releaseBidAlerts("test", { scope: "SELECTED", bidNoticeIds: [1] }), /ALERT_HTTP_400/);
});
test("상세·야간 설정은 한 번에 조회하고 바꾼 스위치만 전송한다", async t => {
  const calls = [];
  const initial = { detailAlertsEnabled: true, nightAlertsEnabled: false, detailAlertsChangedAt: null, nightAlertsChangedAt: null };
  const night = { ...initial, nightAlertsEnabled: true, nightAlertsChangedAt: "2026-12-12T23:15:34+09:00" };
  const detail = { ...night, detailAlertsEnabled: false, detailAlertsChangedAt: "2026-12-13T01:02:03+09:00" };
  const replies = [initial, night, detail];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url: new URL(url), options });
    return Response.json({ isSuccess: true, data: replies.shift() });
  });
  assert.deepEqual(await getNotificationSetting("test"), initial);
  assert.deepEqual(await setNightAlertsEnabled("test", true), night);
  assert.deepEqual(await setDetailAlertsEnabled("test", false), detail);
  assert.equal(calls[0].url.pathname, "/api/v1/me/notification-settings");
  assert.equal(calls[0].options.method, "GET");
  assert.equal(calls[1].url.pathname, "/api/v1/me/notification-settings");
  assert.equal(calls[1].options.method, "PATCH");
  assert.deepEqual(JSON.parse(calls[1].options.body), { nightAlertsEnabled: true });
  assert.equal(calls[2].url.pathname, "/api/v1/me/notification-settings");
  assert.equal(calls[2].options.method, "PATCH");
  assert.deepEqual(JSON.parse(calls[2].options.body), { detailAlertsEnabled: false });
});
test("failed night alert save is rejected so the screen keeps the previous value", async t => {
  t.mock.method(globalThis, "fetch", async () => Response.json({ isSuccess: false }, { status: 400 }));
  await assert.rejects(setNightAlertsEnabled("test", true), /ALERT_HTTP_400/);
});

test("맞춤 공고 알림은 변경 시각을 응답에서만 받고 수신 여부만 저장한다", async t => {
  const initial = { enabled: true, changedAt: null };
  const saved = { enabled: false, changedAt: "2026-12-12T18:59:45Z" };
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(new URL(url).pathname, "/api/v1/me/matched-bid-notice-email-settings");
    calls.push(options.method);
    if (options.method === "PATCH") assert.deepEqual(JSON.parse(options.body), { enabled: false });
    return Response.json({ isSuccess: true, data: calls.length === 1 ? initial : saved });
  });
  assert.deepEqual(await getMatchedEmailSetting("test"), initial);
  assert.deepEqual(await setMatchedEmailSetting("test", false), saved);
  assert.deepEqual(await getMatchedEmailSetting("test"), saved);
  assert.deepEqual(calls, ["GET", "PATCH", "GET"]);
});
