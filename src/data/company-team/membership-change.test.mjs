import assert from "node:assert/strict";
import test from "node:test";
import { createMembershipChangeRequest, getMembershipChangeRequests, getMembershipChangeRequest, decideMembershipChangeRequest, cancelMembershipChangeRequest, demoteMyCompanyMembership, removeCompanyMembership } from "./client.ts";

test("membership consent uses exact endpoint, pagination, version and UUID body contracts", async () => {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => { calls.push({ url: new URL(url), init }); return { ok: true, status: 200, json: async () => ({ isSuccess: true, data: {} }) }; };
  const key = "d816e3d3-a9f4-4e5f-8522-398638d83622";
  try {
    const command = { requestKey: key, expectedMembershipVersion: 7, kind: "POSITION_AND_PERMISSIONS", positionId: 9, permissionCodes: ["COMPANY_INFORMATION_VIEW"] };
    await createMembershipChangeRequest("token", 21, command);
    await getMembershipChangeRequests("token", { companyId: 3, membershipId: 21, status: "PENDING", page: 2, size: 20 });
    await getMembershipChangeRequests("token", { status: "APPLIED" });
    await getMembershipChangeRequest("token", 31);
    await decideMembershipChangeRequest("token", 31, { requestKey: key, expectedRequestVersion: 4, decision: "ACCEPT" });
    await cancelMembershipChangeRequest("token", 31, { requestKey: key, expectedRequestVersion: 4 });
    await demoteMyCompanyMembership("token", 21, 7, undefined, ["COMPANY_INFORMATION_VIEW"]);
    await removeCompanyMembership("token", 21, 7);
    assert.deepEqual(JSON.parse(calls[0].init.body), command);
    assert.equal(calls[0].url.pathname, "/api/v1/company-memberships/21/change-requests");
    assert.equal(calls[1].url.pathname, "/api/v1/companies/3/membership-change-requests");
    assert.equal(calls[1].url.search, "?page=2&size=20&status=PENDING&membershipId=21");
    assert.equal(calls[2].url.pathname, "/api/v1/me/membership-change-requests");
    assert.equal(calls[3].url.pathname, "/api/v1/company-membership-change-requests/31");
    assert.equal(calls[4].url.pathname, "/api/v1/company-membership-change-requests/31/decisions");
    assert.deepEqual(JSON.parse(calls[4].init.body), { requestKey: key, expectedRequestVersion: 4, decision: "ACCEPT" });
    assert.equal(calls[5].url.pathname, "/api/v1/company-membership-change-requests/31/cancellations");
    assert.deepEqual(JSON.parse(calls[6].init.body), { expectedVersion: 7, permissionCodes: ["COMPANY_INFORMATION_VIEW"] });
    assert.equal(calls[7].init.method, "DELETE");
    assert.equal(calls[7].url.search, "?expectedVersion=7");
    for (const {init} of calls) { assert.equal(init.cache, "no-store"); assert.equal(init.credentials, "include"); assert.equal(init.headers.Authorization, "Bearer token"); }
  } finally { globalThis.fetch = original; }
});
