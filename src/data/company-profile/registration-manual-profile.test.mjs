import assert from "node:assert/strict";
import test from "node:test";
import { registersIntoExistingCompany, saveRegistrationManualProfile, splitRegistrationManualProfile } from "./registration-manual-profile.ts";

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

const unknownFact = { status: "UNKNOWN", source: null, sourceSnapshotDate: null };
const lookupFailed = { capability: { amountKrw: null, assessmentYear: null, representativeLicenseStatus: "UNKNOWN", source: null, sourceSnapshotDate: null }, certifications: { WOMEN_OWNED: unknownFact, DISABLED_OWNED: unknownFact, SOCIAL_ENTERPRISE: unknownFact } };
const lookupFound = { ...lookupFailed, capability: { ...lookupFailed.capability, amountKrw: "3400000000", source: "G2B" } };
const resolvedIndustry = { industryId: 8, code: "4991", name: "지붕판금" };

test("조회가 비어 직접 입력한 평가액과 바뀐 인증만 등록 요청에 싣고 등록 뒤 저장할 값은 남기지 않는다", () => {
  const split = splitRegistrationManualProfile({ ...draft, amountKrw: "004200000000", resolvedIndustry, certifications: { WOMEN_OWNED: true, DISABLED_OWNED: null, SOCIAL_ENTERPRISE: false } }, lookupFailed);
  assert.deepEqual(split.manualProfile, {
    constructionCapability: { industryId: 8, assessmentSubjectName: "지붕판금", amountKrw: "4200000000", assessmentYear: 2025, representativeLicense: true },
    publicCertifications: { WOMEN_OWNED: true, SOCIAL_ENTERPRISE: false },
  });
  assert.equal(split.afterRegistration, null);
});
test("조회된 평가액을 고친 값과 같은 번호 충돌 등록은 등록 요청에 싣지 않고 등록 뒤 별도 API로 남긴다", () => {
  const edited = { ...draft, resolvedIndustry };
  assert.deepEqual(splitRegistrationManualProfile(edited, lookupFound), { afterRegistration: edited });
  assert.deepEqual(splitRegistrationManualProfile(edited, lookupFailed, { existingCompany: true }), { afterRegistration: edited });
  assert.deepEqual(splitRegistrationManualProfile(null, lookupFailed), { afterRegistration: null });
});
test("같은 번호 충돌 선택과 미인증 회사 번호 정정은 기존 회사 등록으로 보고 수기 값을 등록 뒤 저장 경로에 남긴다", () => {
  assert.equal(registersIntoExistingCompany({}), false);
  assert.equal(registersIntoExistingCompany({ conflictChoice: "REUSE_EXISTING" }), true);
  assert.equal(registersIntoExistingCompany({ businessNumberCorrectionChoice: "CORRECT_CURRENT_UNVERIFIED" }), true);
  const edited = { ...draft, resolvedIndustry };
  const split = splitRegistrationManualProfile(edited, lookupFailed, { existingCompany: registersIntoExistingCompany({ businessNumberCorrectionChoice: "CORRECT_CURRENT_UNVERIFIED" }) });
  assert.deepEqual(split, { afterRegistration: edited });
});
test("업종 ID를 모르는 평가액은 등록 뒤 저장 경로에 남기고 인증만 등록 요청에 싣는다", () => {
  const split = splitRegistrationManualProfile({ ...draft, resolvedIndustry: null }, lookupFailed);
  assert.deepEqual(split.manualProfile, { publicCertifications: { WOMEN_OWNED: true } });
  assert.deepEqual(split.afterRegistration, { ...draft, resolvedIndustry: null, certifications: {} });
});
test("금액을 모르면 시평액을 만들지 않고 대표 면허 선택과 달라진 인증만 등록 요청에 싣는다", () => {
  for (const representativeLicense of [true, false]) {
    const split = splitRegistrationManualProfile({ ...draft, amountKrw: "", representativeLicense }, lookupFailed);
    assert.deepEqual(split, {
      manualProfile: { representativeLicense, publicCertifications: { WOMEN_OWNED: true } },
      afterRegistration: null,
    });
    assert.deepEqual(splitRegistrationManualProfile({ ...draft, amountKrw: "", representativeLicense, certifications: {} }, lookupFailed), {
      manualProfile: { representativeLicense }, afterRegistration: null,
    });
  }
});
test("기존 회사와 평가액이 조회된 회사도 금액을 모르면 등록 때 면허 답변만 보내고 원래 평가를 보존한다", async t => {
  const calls = server(t);
  for (const [profile, selection] of [
    [lookupFound, {}],
    [lookupFailed, { conflictChoice: "REUSE_EXISTING" }],
    [lookupFound, { businessNumberCorrectionChoice: "CORRECT_CURRENT_UNVERIFIED" }],
  ]) {
    const options = { existingCompany: registersIntoExistingCompany(selection) };
    const answer = { ...draft, amountKrw: "", representativeLicense: false };
    const split = splitRegistrationManualProfile(answer, profile, options);
    assert.deepEqual(split.manualProfile, { representativeLicense: false });
    assert.deepEqual(split.afterRegistration, { ...answer, representativeLicense: null });
    await saveRegistrationManualProfile("test-token", 42, split.afterRegistration);
    assert.deepEqual(splitRegistrationManualProfile({ ...answer, certifications: {} }, profile, options), {
      manualProfile: { representativeLicense: false }, afterRegistration: null,
    });
  }
  assert.ok(calls.every(call => call.path.includes("public-certifications")));
  assert.equal(calls.filter(call => call.method === "PATCH").length, 1);
});
test("조회 값과 같은 인증만 있고 평가액과 면허 답변이 없으면 등록 요청에 수기 블록을 넣지 않는다", () => {
  const split = splitRegistrationManualProfile({ ...draft, amountKrw: "", representativeLicense: null, certifications: { WOMEN_OWNED: null, DISABLED_OWNED: null } }, lookupFailed);
  assert.deepEqual(split, { afterRegistration: null });
});
