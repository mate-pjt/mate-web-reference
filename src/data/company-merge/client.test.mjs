import assert from "node:assert/strict";
import test from "node:test";
import { CompanyMergeApiError, proposeCompanyMerge, respondToCompanyMergeProposal } from "./client.ts";

test("proposal and responses preserve company scope, revision and authenticated API contracts", async () => {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: new URL(url), init });
    return { ok: true, status: 200, json: async () => ({ isSuccess: true, data: { revision: 5 } }) };
  };
  try {
    assert.deepEqual(await proposeCompanyMerge("test-token", 20, 3, 4, "제안"), { revision: 5 });
    await respondToCompanyMergeProposal("test-token", 10, 3, 5, "ACCEPT", null);
    await respondToCompanyMergeProposal("test-token", 10, 3, 5, "DECLINE", "다른 회사입니다");
    assert.deepEqual(calls.map(({ url }) => url.pathname), ["/api/v1/companies/20/merge-cases/3/proposals", "/api/v1/companies/10/merge-cases/3/proposal-responses", "/api/v1/companies/10/merge-cases/3/proposal-responses"]);
    assert.deepEqual(calls.map(({ init }) => JSON.parse(init.body)), [{ expectedRevision: 4, message: "제안" }, { expectedRevision: 5, decision: "ACCEPT", reason: null }, { expectedRevision: 5, decision: "DECLINE", reason: "다른 회사입니다" }]);
    for (const { init } of calls) {
      assert.equal(init.method, "POST");
      assert.equal(init.cache, "no-store");
      assert.equal(init.credentials, "include");
      assert.equal(init.headers.Authorization, "Bearer test-token");
    }
    for (const [status, code] of [[409, "COMPANY_MERGE_REVISION_CONFLICT"], [403, "FORBIDDEN"]]) {
      globalThis.fetch = async () => ({ ok: false, status, json: async () => ({ isSuccess: false, code }) });
      await assert.rejects(() => respondToCompanyMergeProposal("test-token", 10, 3, 5, "ACCEPT", null), (error) => error instanceof CompanyMergeApiError && error.status === status && error.code === code);
    }
  } finally { globalThis.fetch = original; }
});
