import assert from "node:assert/strict";
import test from "node:test";
import { getBidAlerts, setBidAlert, setMatchedEmailSetting } from "./client.ts";
test("alert queries preserve backend categories and zero-based pages; updates use supported verbs", async t => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => { calls.push({ url: new URL(url), options }); return Response.json({ isSuccess: true, data: { active: true } }); });
  await getBidAlerts("test", "RESULT_COMPLETED", 2);
  await setBidAlert("test", 8, true);
  await setBidAlert("test", 8, false);
  await setMatchedEmailSetting("test", true);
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
