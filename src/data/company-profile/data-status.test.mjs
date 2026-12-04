import test from "node:test";
import assert from "node:assert/strict";
import { dataStatusBadge } from "./data-status.ts";
import { getCompanyProfileDataStatuses } from "./client.ts";

test("네 가지 상태는 한국어 배지로, NONE과 모르는 값은 표시하지 않는다", () => {
  assert.deepEqual(
    ["COLLECTING", "NEW_DATA_PENDING", "FETCH_FAILED", "NO_DATA_THIS_YEAR"].map(status => dataStatusBadge(status)?.label),
    ["수집 중", "새 자료 도착", "조회 실패", "올해 자료 없음"],
  );
  assert.equal(dataStatusBadge("NONE"), null);
  assert.equal(dataStatusBadge(null), null);
  assert.equal(dataStatusBadge("SOMETHING_NEW"), null);
  assert.equal(dataStatusBadge("toString"), null);
});

test("자료 상태는 선택한 회사의 profile-data-statuses를 읽는다", async t => {
  const calls = [];
  const data = { constructionCapability: "COLLECTING", publicCertification: "NONE", publicProcurementPerformance: "FETCH_FAILED" };
  t.mock.method(globalThis, "fetch", async (url, init = {}) => { calls.push({ path: new URL(url).pathname, method: init.method ?? "GET", auth: new Headers(init.headers).get("Authorization") }); return Response.json({ isSuccess: true, data }); });
  assert.deepEqual(await getCompanyProfileDataStatuses("test-token", 77), data);
  assert.deepEqual(calls, [{ path: "/api/v1/companies/77/profile-data-statuses", method: "GET", auth: "Bearer test-token" }]);
});
