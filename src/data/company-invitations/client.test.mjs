import assert from "node:assert/strict";
import test, { afterEach } from "node:test";

import {
  acceptCompanyInvitation,
  cancelCompanyInvitation,
  createCompanyInvitation,
  declineCompanyInvitation,
  getCompanyInvitations,
  previewCompanyInvitation,
  resendCompanyInvitation,
  resumeCompanyInvitation,
  updateCompanyInvitation,
} from "./client.ts";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

test("company manager endpoints carry auth, version and no raw invitation token", async () => {
  const calls = captureSuccessfulRequests();
  await getCompanyInvitations("access", 7, 2, 10);
  await createCompanyInvitation("access", 7, { email: "one@example.com" });
  await updateCompanyInvitation("access", 7, 8, { expectedVersion: 3 });
  await resendCompanyInvitation("access", 7, 8, 4);
  await cancelCompanyInvitation("access", 7, 8, 5);

  assert.equal(calls[0].url, "http://localhost:8080/api/v1/companies/7/membership-invitations?page=2&size=10");
  assert.equal(calls[0].init.headers.Authorization, "Bearer access");
  assert.equal(calls[1].init.method, "POST");
  assert.deepEqual(JSON.parse(calls[1].init.body), { email: "one@example.com" });
  assert.equal(calls[2].init.method, "PATCH");
  assert.deepEqual(JSON.parse(calls[2].init.body), { expectedVersion: 3 });
  assert.deepEqual(JSON.parse(calls[3].init.body), { expectedVersion: 4 });
  assert.equal(calls[4].init.method, "DELETE");
  assert.equal(new URL(calls[4].url).searchParams.get("expectedVersion"), "5");
});

test("recipient handoff sends the raw token only once and subsequent decisions use cookie plus version", async () => {
  const calls = captureSuccessfulRequests();
  await previewCompanyInvitation("mail-secret");
  await resumeCompanyInvitation("access");
  await acceptCompanyInvitation("access", 11);
  await declineCompanyInvitation("access", 12);

  const preview = calls[0];
  assert.equal(preview.url, "http://localhost:8080/api/v1/company-membership-invitations/preview");
  assert.deepEqual(JSON.parse(preview.init.body), { token: "mail-secret" });
  assert.equal(preview.init.headers.Authorization, undefined);
  assert.equal(preview.init.credentials, "include");

  const [resume, accept, decline] = calls.slice(1);
  assert.equal(resume.url.endsWith("/resume"), true);
  assert.equal(resume.init.body, undefined);
  assert.equal(resume.init.headers.Authorization, "Bearer access");
  assert.deepEqual(JSON.parse(accept.init.body), { expectedVersion: 11 });
  assert.deepEqual(JSON.parse(decline.init.body), { expectedVersion: 12 });
  assert.equal(JSON.stringify(calls.slice(1)).includes("mail-secret"), false);
});

function captureSuccessfulRequests() {
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    return {
      ok: true,
      status: 200,
      json: async () => ({ isSuccess: true, data: {} }),
    };
  };
  return calls;
}
