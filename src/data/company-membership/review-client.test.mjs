import assert from "node:assert/strict";
import test from "node:test";

import {
  approveCompanyMembershipRequest,
  CompanyMembershipReviewApiError,
  getCompanyMembershipRequestReview,
  getCompanyMembershipRequests,
  rejectCompanyMembershipRequest,
} from "./review-client.ts";

function success(data) {
  return { ok: true, status: 200, json: async () => ({ isSuccess: true, data }) };
}

async function withFetchMock(implementation, run) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "fetch");
  Object.defineProperty(globalThis, "fetch", { configurable: true, value: implementation });
  try {
    await run();
  } finally {
    if (descriptor) Object.defineProperty(globalThis, "fetch", descriptor);
    else delete globalThis.fetch;
  }
}

test("review list, detail, approval and rejection use the approved authenticated contract", async () => {
  const calls = [];
  await withFetchMock(async (url, init = {}) => {
    calls.push({ url: String(url), init });
    return success({ call: calls.length });
  }, async () => {
    await getCompanyMembershipRequests("mate-token", 77, 2, 10);
    await getCompanyMembershipRequestReview("mate-token", 77, 101);
    await approveCompanyMembershipRequest("mate-token", 77, 101, {
      expectedVersion: 3,
      representative: false,
      positionId: 8,
      preset: "AGENT",
      extraPermissionCodes: ["COMPANY_POSITION_MANAGE"],
    });
    await rejectCompanyMembershipRequest("mate-token", 77, 102, {
      expectedVersion: 4,
      reason: "소속을 확인할 수 없습니다.",
    });
  });

  const list = new URL(calls[0].url);
  assert.equal(list.pathname, "/api/v1/companies/77/membership-requests");
  assert.equal(list.searchParams.get("page"), "2");
  assert.equal(list.searchParams.get("size"), "10");
  assert.equal(new Headers(calls[0].init.headers).get("Authorization"), "Bearer mate-token");
  assert.equal(calls[0].init.credentials, "include");

  assert.equal(new URL(calls[1].url).pathname, "/api/v1/companies/77/membership-requests/101");
  assert.equal(new URL(calls[2].url).pathname, "/api/v1/companies/77/membership-requests/101/approval");
  assert.equal(calls[2].init.method, "POST");
  assert.deepEqual(JSON.parse(calls[2].init.body), {
    expectedVersion: 3,
    representative: false,
    positionId: 8,
    preset: "AGENT",
    extraPermissionCodes: ["COMPANY_POSITION_MANAGE"],
  });
  assert.equal(new URL(calls[3].url).pathname, "/api/v1/companies/77/membership-requests/102/rejection");
  assert.deepEqual(JSON.parse(calls[3].init.body), {
    expectedVersion: 4,
    reason: "소속을 확인할 수 없습니다.",
  });
});

test("review error preserves Backend status, stable code and message", async () => {
  await withFetchMock(async () => ({
    ok: false,
    status: 403,
    json: async () => ({ isSuccess: false, code: "CR007", message: "대표자 승인 권한이 없습니다." }),
  }), async () => {
    await assert.rejects(
      getCompanyMembershipRequestReview("mate-token", 77, 101),
      (error) => {
        assert.ok(error instanceof CompanyMembershipReviewApiError);
        assert.equal(error.status, 403);
        assert.equal(error.code, "CR007");
        assert.equal(error.message, "대표자 승인 권한이 없습니다.");
        return true;
      },
    );
  });
});
