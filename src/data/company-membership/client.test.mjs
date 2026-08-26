import assert from "node:assert/strict";
import test from "node:test";

import {
  CompanyMembershipApiError,
  cancelCompanyMembershipRequest,
  createCompanyMembershipRequest,
  getCompanyMembershipApplicationContext,
  getMyCompanyMembershipRequest,
  searchCompanies,
} from "./client.ts";

function apiSuccess(data, status = 200) {
  return { ok: true, status, json: async () => ({ isSuccess: true, data }) };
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

test("search, context, create, current and cancel use the approved authenticated contract", async () => {
  const calls = [];
  await withFetchMock(async (url, init = {}) => {
    calls.push({ url: String(url), init });
    return apiSuccess({ value: calls.length });
  }, async () => {
    await searchCompanies("mate-token", "파인엠", 2, 5);
    await getCompanyMembershipApplicationContext("mate-token", 77);
    await createCompanyMembershipRequest("mate-token", {
      companyId: 77,
      representative: false,
      positionId: 8,
      message: "합류 신청",
    });
    await getMyCompanyMembershipRequest("mate-token");
    await cancelCompanyMembershipRequest("mate-token", 101, 3);
  });

  const search = new URL(calls[0].url);
  assert.equal(search.pathname, "/api/v1/companies/search");
  assert.equal(search.searchParams.get("query"), "파인엠");
  assert.equal(search.searchParams.get("page"), "2");
  assert.equal(search.searchParams.get("size"), "5");
  assert.equal(new Headers(calls[0].init.headers).get("Authorization"), "Bearer mate-token");
  assert.equal(calls[0].init.credentials, "include");

  assert.equal(new URL(calls[1].url).pathname, "/api/v1/companies/77/membership-application-context");
  assert.deepEqual(JSON.parse(calls[2].init.body), {
    companyId: 77,
    representative: false,
    positionId: 8,
    message: "합류 신청",
  });
  assert.equal(new URL(calls[3].url).pathname, "/api/v1/company-membership-requests/me");
  assert.equal(new URL(calls[4].url).pathname, "/api/v1/company-membership-requests/101");
  assert.equal(new URL(calls[4].url).searchParams.get("expectedVersion"), "3");
  assert.equal(calls[4].init.method, "DELETE");
});

test("Backend error preserves status, stable code and message", async () => {
  await withFetchMock(async () => ({
    ok: false,
    status: 409,
    json: async () => ({
      isSuccess: false,
      code: "COMPANY_MEMBERSHIP_REQUEST_ALREADY_PENDING",
      message: "이미 처리 중인 소속 신청이 있습니다.",
    }),
  }), async () => {
    await assert.rejects(
      getMyCompanyMembershipRequest("mate-token"),
      (error) => {
        assert.ok(error instanceof CompanyMembershipApiError);
        assert.equal(error.status, 409);
        assert.equal(error.code, "COMPANY_MEMBERSHIP_REQUEST_ALREADY_PENDING");
        assert.equal(error.message, "이미 처리 중인 소속 신청이 있습니다.");
        return true;
      },
    );
  });
});
