import assert from "node:assert/strict";
import test from "node:test";

import {
  CompanyTeamApiError,
  createCompanyPosition,
  deleteCompanyPosition,
  getCompanyPermissionDefinitions,
  getCompanyPositions,
  renameCompanyPosition,
} from "./client.ts";

const POSITION = {
  id: 8,
  name: "사원",
  type: "CUSTOM",
  system: false,
  version: 1,
  createdAt: "2026-08-25T12:00:00Z",
  updatedAt: "2026-08-25T12:00:00Z",
};

function apiSuccess(data, status = 200) {
  return {
    ok: true,
    status,
    json: async () => ({ isSuccess: true, data }),
  };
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

test("permission definitions and position lifecycle use the authenticated Backend contract", async () => {
  const calls = [];
  await withFetchMock(async (url, init = {}) => {
    calls.push({ url: String(url), init });
    if (calls.length === 1) {
      return apiSuccess({ catalogVersion: "v1", categories: [], presets: [] });
    }
    if (calls.length === 2) return apiSuccess([POSITION]);
    if (calls.length === 3) return apiSuccess(POSITION, 201);
    if (calls.length === 4) return apiSuccess({ ...POSITION, name: "매니저", version: 2 });
    return apiSuccess({ positionId: 8, version: 3, deletedAt: "2026-08-25T13:00:00Z" });
  }, async () => {
    await getCompanyPermissionDefinitions("mate-token");
    await getCompanyPositions("mate-token", 77);
    await createCompanyPosition("mate-token", 77, "사원");
    await renameCompanyPosition("mate-token", 77, 8, "매니저", 1);
    await deleteCompanyPosition("mate-token", 77, 8, 2);
  });

  assert.deepEqual(calls.map(({ url, init }) => [new URL(url).pathname, init.method ?? "GET"]), [
    ["/api/v1/company-permission-definitions", "GET"],
    ["/api/v1/companies/77/positions", "GET"],
    ["/api/v1/companies/77/positions", "POST"],
    ["/api/v1/companies/77/positions/8", "PATCH"],
    ["/api/v1/companies/77/positions/8", "DELETE"],
  ]);
  assert.equal(new Headers(calls[0].init.headers).get("Authorization"), "Bearer mate-token");
  assert.equal(calls[0].init.credentials, "include");
  assert.deepEqual(JSON.parse(calls[2].init.body), { name: "사원" });
  assert.deepEqual(JSON.parse(calls[3].init.body), { name: "매니저", expectedVersion: 1 });
  assert.equal(new URL(calls[4].url).searchParams.get("expectedVersion"), "2");
});

test("Backend position error preserves stable code and message", async () => {
  await withFetchMock(async () => ({
    ok: false,
    status: 409,
    json: async () => ({
      isSuccess: false,
      code: "CP005",
      message: "회사 직급 정보가 이미 변경되었습니다.",
    }),
  }), async () => {
    await assert.rejects(
      renameCompanyPosition("mate-token", 77, 8, "매니저", 1),
      (error) => {
        assert.ok(error instanceof CompanyTeamApiError);
        assert.equal(error.status, 409);
        assert.equal(error.code, "CP005");
        assert.equal(error.message, "회사 직급 정보가 이미 변경되었습니다.");
        return true;
      },
    );
  });
});
