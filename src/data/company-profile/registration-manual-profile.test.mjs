import assert from "node:assert/strict";
import test from "node:test";
import { saveRegistrationManualProfile } from "./registration-manual-profile.ts";

const draft = { amountKrw: "4200000000", assessmentYear: 2025, representativeLicense: true, primaryIndustryCode: "4991", certifications: { WOMEN_OWNED: true, DISABLED_OWNED: null } };
function server(t, { failCertificate = false, ambiguous = false, empty = false } = {}) {
  const calls = [];
  const assessment = { assessmentId: "assessment-1", amountKrw: "3400000000", assessmentYear: 2025, representativeLicense: false, version: 7 };
  const certificates = [{ type: "WOMEN_OWNED", status: "NO", version: 3 }, { type: "DISABLED_OWNED", status: "UNKNOWN", version: 9 }];
  let failed = false;
  let created = false;
  t.mock.method(globalThis, "fetch", async (url, options = {}) => {
    const path = new URL(url).pathname, method = options.method ?? "GET";
    calls.push({ path, method, body: options.body ? JSON.parse(options.body) : null, headers: options.headers });
    const ok = data => Response.json({ isSuccess: true, data });
    if (method === "GET" && path.endsWith("/construction-capability-assessments")) return ok({ representativeAssessmentId: ambiguous || empty && !created ? null : assessment.assessmentId, industries: empty && !created ? [] : [{ industryId: 8, industryCode: "4991", industryName: "지붕판금", assessments: ambiguous ? [assessment, { ...assessment, assessmentId: "assessment-2" }] : [assessment] }] });
    if ((method === "PATCH" && path.endsWith("/assessment-1")) || (method === "POST" && path.endsWith("/construction-capability-assessments"))) {
      Object.assign(assessment, calls.at(-1).body, { version: assessment.version + 1 }); created = true; return ok(assessment);
    }
    if (method === "GET" && path.endsWith("/public-certifications")) return ok({ items: certificates });
    if (method === "PATCH" && path.endsWith("/WOMEN_OWNED")) {
      if (failCertificate && !failed) { failed = true; return Response.json({ isSuccess: false, code: "TEMPORARY" }, { status: 503 }); }
      certificates[0] = { ...certificates[0], status: "YES", version: 4 }; return ok(certificates[0]);
    }
    throw new Error(`Unexpected request ${method} ${path}`);
  });
  return calls;
}
test("manual registration edits use assessment and certification versions, preserving unknowns", async t => {
  const calls = server(t);
  await saveRegistrationManualProfile("test-token", 42, draft);
  const writes = calls.filter(c => c.method === "PATCH");
  assert.equal(writes.length, 2);
  assert.deepEqual(writes[0].body, { amountKrw: "4200000000", assessmentYear: 2025, representativeLicense: true, expectedVersion: 7 });
  assert.deepEqual(writes[1].body, { value: true, expectedVersion: 3 });
  assert.ok(calls.every(c => c.path.startsWith("/api/v1/companies/42/")));
  assert.equal(writes[0].headers.Authorization, "Bearer test-token");
});
test("retry after partial failure re-reads state and never repeats acknowledged edits or company registration", async t => {
  const calls = server(t, { failCertificate: true });
  await assert.rejects(saveRegistrationManualProfile("test-token", 42, draft));
  await saveRegistrationManualProfile("test-token", 42, draft);
  assert.equal(calls.filter(c => c.path.endsWith("/assessment-1") && c.method === "PATCH").length, 1);
  assert.equal(calls.filter(c => c.path.endsWith("/WOMEN_OWNED") && c.method === "PATCH").length, 2);
  assert.equal(calls.filter(c => c.method === "POST").length, 0);
});
test("missing assessment is created only for a resolved industry and a subsequent retry does not duplicate it", async t => {
  const calls = server(t, { empty: true });
  const resolved = { ...draft, resolvedIndustry: { industryId: 8, code: "4991", name: "지붕판금" } };
  await saveRegistrationManualProfile("test-token", 42, resolved);
  await saveRegistrationManualProfile("test-token", 42, resolved);
  const created = calls.filter(c => c.method === "POST");
  assert.equal(created.length, 1);
  assert.equal(created[0].body.industryId, 8);
  assert.equal(created[0].body.assessmentSubjectName, "지붕판금");
});
test("new capability keeps zero and the selected backend industry ID", async t => {
  const calls = server(t, { empty: true });
  await saveRegistrationManualProfile("test-token", 42, { ...draft, amountKrw: "0", resolvedIndustry: { industryId: 8, code: "4991", name: "지붕판금" } });
  const created = calls.find(c => c.method === "POST");
  assert.equal(created.body.industryId, 8);
  assert.equal(created.body.amountKrw, "0");
  assert.equal(created.body.representativeLicense, true);
});
test("certification-only edit skips capability requests without converting an empty amount to zero", async t => {
  const calls = server(t, { empty: true });
  await saveRegistrationManualProfile("test-token", 42, { ...draft, amountKrw: "", primaryIndustryCode: null });
  assert.equal(calls.filter(c => c.path.includes("construction-capability")).length, 0);
  assert.equal(calls.filter(c => c.path.endsWith("WOMEN_OWNED") && c.method === "PATCH").length, 1);
});
test("ambiguous assessment is never chosen arbitrarily", async t => {
  const calls = server(t, { ambiguous: true });
  await assert.rejects(saveRegistrationManualProfile("test-token", 42, draft), /특정할 수 없어요/);
  assert.equal(calls.filter(c => c.path.includes("construction-capability") && c.method !== "GET").length, 0);
  assert.equal(calls.filter(c => c.path.endsWith("WOMEN_OWNED") && c.method === "PATCH").length, 1);
});
test("an assessment from another selected industry is never overwritten", async t => {
  const calls = server(t);
  await assert.rejects(saveRegistrationManualProfile("test-token", 42, { ...draft, primaryIndustryCode: "0037" }), /특정할 수 없어요/);
  assert.equal(calls.filter(c => c.path.includes("construction-capability") && c.method !== "GET").length, 0);
  assert.equal(calls.filter(c => c.path.endsWith("WOMEN_OWNED") && c.method === "PATCH").length, 1);
});
test("leading zeros do not cause acknowledged values to be written again on retry", async t => {
  const calls = server(t);
  const input = { ...draft, amountKrw: "004200000000" };
  await saveRegistrationManualProfile("test-token", 42, input);
  await saveRegistrationManualProfile("test-token", 42, input);
  assert.equal(calls.filter(c => c.path.endsWith("/assessment-1") && c.method === "PATCH").length, 1);
});

test("actual empty response without a backend industry ID reports capability blocker but still saves certification", async t => {
  const calls = server(t, { empty: true });
  await assert.rejects(saveRegistrationManualProfile("test-token", 42, draft), /업종/);
  assert.equal(calls.filter(c => c.method === "POST").length, 0);
  assert.equal(calls.filter(c => c.path.endsWith("WOMEN_OWNED") && c.method === "PATCH").length, 1);
});
