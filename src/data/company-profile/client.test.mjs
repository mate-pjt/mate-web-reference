import assert from "node:assert/strict";
import test, { afterEach } from "node:test";

import {
  CompanyProfileApiError,
  decideCompanyProfileChangeProposal,
  getCompanyProfileChangeProposals,
} from "./client.ts";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

test("proposal query and batch decision use the authenticated Backend contract", async () => {
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    return success(calls.length === 1 ? page() : { conflictReason: null, proposal: proposal() });
  };

  await getCompanyProfileChangeProposals("mate-token", 77);
  await decideCompanyProfileChangeProposal("mate-token", 77, "proposal-1", {
    items: [
      { itemId: "item-1", decision: "ACCEPT", expectedVersion: 2 },
      { itemId: "item-2", decision: "REJECT", expectedVersion: 4 },
    ],
  });

  assert.equal(calls[0].url, "http://localhost:8080/api/v1/companies/77/profile-change-proposals?page=0&size=2");
  assert.equal(calls[0].init.method, undefined);
  assert.equal(new Headers(calls[0].init.headers).get("Authorization"), "Bearer mate-token");
  assert.equal(calls[0].init.credentials, "include");

  assert.equal(calls[1].url, "http://localhost:8080/api/v1/companies/77/profile-change-proposals/proposal-1/decisions");
  assert.equal(calls[1].init.method, "POST");
  assert.equal(new Headers(calls[1].init.headers).get("Content-Type"), "application/json");
  assert.deepEqual(JSON.parse(calls[1].init.body), {
    items: [
      { itemId: "item-1", decision: "ACCEPT", expectedVersion: 2 },
      { itemId: "item-2", decision: "REJECT", expectedVersion: 4 },
    ],
  });
});

test("409 preserves the latest proposal data without changing existing error fields", async () => {
  const latest = { conflictReason: "TARGET_STALE", proposal: proposal({ version: 3 }) };
  globalThis.fetch = async () => ({
    ok: false,
    status: 409,
    json: async () => ({
      isSuccess: false,
      code: "COMPANY_PROFILE_PROPOSAL_CONFLICT",
      message: "변경 제안 상태가 다른 요청으로 변경되었습니다.",
      data: latest,
    }),
  });

  await assert.rejects(
    decideCompanyProfileChangeProposal("mate-token", 77, "proposal-1", {
      items: [{ itemId: "item-1", decision: "REJECT", expectedVersion: 1 }],
    }),
    (error) => {
      assert.ok(error instanceof CompanyProfileApiError);
      assert.equal(error.status, 409);
      assert.equal(error.code, "COMPANY_PROFILE_PROPOSAL_CONFLICT");
      assert.equal(error.message, "COMPANY_PROFILE_PROPOSAL_CONFLICT");
      assert.deepEqual(error.data, latest);
      return true;
    },
  );
});

test("non-conflict errors keep the existing status and code contract without exposing response data", async () => {
  globalThis.fetch = async () => ({
    ok: false,
    status: 403,
    json: async () => ({ isSuccess: false, code: "COMPANY_PERMISSION_DENIED", data: { internal: "ignored" } }),
  });

  await assert.rejects(
    getCompanyProfileChangeProposals("mate-token", 77),
    (error) => {
      assert.ok(error instanceof CompanyProfileApiError);
      assert.equal(error.status, 403);
      assert.equal(error.code, "COMPANY_PERMISSION_DENIED");
      assert.equal(error.data, undefined);
      return true;
    },
  );
});

function success(data) {
  return { ok: true, status: 200, json: async () => ({ isSuccess: true, data }) };
}

function page() {
  return { items: [proposal()], page: 0, size: 2, totalElements: 1, totalPages: 1 };
}

function proposal(overrides = {}) {
  return {
    proposalId: "proposal-1",
    status: "PENDING",
    version: 1,
    source: {
      type: "BUSINESS_REGISTRATION_CERTIFICATE",
      snapshotId: null,
      snapshotDate: null,
      runId: null,
      documentId: "document-1",
      documentVersionId: "version-1",
      versionNumber: 2,
      issueDate: "2026-08-20",
    },
    detectedAt: "2026-08-30T00:00:00Z",
    items: [],
    ...overrides,
  };
}
