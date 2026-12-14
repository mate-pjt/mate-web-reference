import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("./company.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { createCompanyFixtureHandler, companyFixtureIds } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`);
const request = async (handler, path, method = "GET", data, headers) => handler(new URL(path, "http://preview.test"), { method, ...(data === undefined ? {} : { body: JSON.stringify(data) }), headers });
const payload = async response => (await response.json()).data;

test("membership cancellation checks identity, version and state and retains canceled history", async () => {
  const handler = createCompanyFixtureHandler("onboarding-pending");
  const base = "/api/v1/company-membership-requests";
  const pending = await payload(await request(handler, `${base}/me`));
  for (const [path, status, code] of [
    [`${base}/999?expectedVersion=${pending.version}`, 404, "CR001"],
    [`${base}/${pending.requestId}?expectedVersion=${pending.version + 1}`, 409, "CR004"],
  ]) {
    const response = await request(handler, path, "DELETE");
    assert.equal(response.status, status);
    assert.equal((await response.json()).code, code);
    assert.equal((await payload(await request(handler, `${base}/me`))).status, "PENDING");
  }
  const canceled = await payload(await request(handler, `${base}/${pending.requestId}?expectedVersion=${pending.version}`, "DELETE"));
  assert.equal(canceled.status, "CANCELED");
  assert.equal(canceled.version, pending.version + 1);
  assert.deepEqual(await payload(await request(handler, `${base}/me`)), canceled);
  const repeated = await request(handler, `${base}/${pending.requestId}?expectedVersion=${canceled.version}`, "DELETE");
  assert.equal(repeated.status, 409);
  assert.equal((await repeated.json()).code, "CR003");
});

test("team-viewer actual list and detail responses deny direct, consent-request and self actions", async () => {
  const handler = createCompanyFixtureHandler("team-viewer");
  const base = "/api/v1/companies/77";
  const context = await payload(await request(handler, `${base}/memberships/me`));
  assert.deepEqual(context.permissionCodes, ["COMPANY_INFORMATION_VIEW", "COMPANY_MEMBER_LIST_VIEW"]);
  const list = await payload(await request(handler, `${base}/members`));
  assert.equal(list.content.length, 2);
  assert.deepEqual(list.capabilities, { canInvite: false, canReviewRequests: false, canManagePositions: false });
  const expected = {
    canChangePermissions: false, canChangePosition: false, canRemove: false,
    canSelfDemote: false, canLeave: false, canRequestPermissionChange: false,
    canRequestPositionChange: false, canRequestRemoval: false, canAppointSelfRepresentative: false,
  };
  for (const member of list.content) {
    assert.deepEqual(member.capabilities, expected);
    const detail = await payload(await request(handler, `${base}/members/${member.membershipId}`));
    assert.deepEqual(detail.capabilities, expected);
  }
  const invitations = await payload(await request(handler, `${base}/membership-invitations`));
  assert.deepEqual(invitations.capabilities, { canInvite: false, canEditPosition: false, canManagePermissions: false, canInviteRepresentative: false });
});

test("merge fixture opens the target review and requires decisions plus representative consent before finalization", async () => {
  const handler = createCompanyFixtureHandler("merge");
  const base = "/api/v1/companies/77/merge-cases/3";
  let current = await payload(await request(handler, base));
  assert.equal(current.actions.canRequest, null);
  assert.ok(current.members[0].email);
  assert.equal(current.members[0].googleVerifiedEmail, "g522@example.invalid");
  assert.equal(current.actions.canReview, true);
  assert.equal(current.actions.canFinalize, false);
  for (const member of current.members) {
    current = await payload(await request(handler, `${base}/members/${member.sourceMembershipId}/decision`, "POST", {
      expectedRevision: current.revision, decision: "APPROVE",
      draft: member.sourcePositionType === "REPRESENTATIVE"
        ? { representative: true, targetPositionId: null, targetPositionName: null, permissionPreset: "ADMIN", extraPermissionCodes: [] }
        : { representative: false, targetPositionId: null, targetPositionName: member.sourcePositionName, permissionPreset: "VIEWER", extraPermissionCodes: [] },
    }));
  }
  current = await payload(await request(handler, `${base}/manual-settings/decision`, "POST", { expectedRevision: current.revision, decision: "TRANSFER" }));
  assert.equal(current.actions.representativeApprovalState, "REQUIRED");
  assert.equal(current.actions.canFinalize, false);
  assert.equal((await request(handler, `${base}/finalization`, "POST", { expectedRevision: current.revision })).status, 409);
  current = await payload(await request(handler, `${base}/representative-approval`, "POST", { expectedRevision: current.revision }));
  assert.equal(current.actions.canFinalize, true);
  current = await payload(await request(handler, `${base}/finalization`, "POST", { expectedRevision: current.revision }));
  assert.equal(current.status, "FINALIZED");
  assert.ok(current.members.every(member => member.email === null && member.googleVerifiedEmail === null));
  assert.equal(current.actions.canReview, false);
  assert.equal(current.actions.canFinalize, false);
  const source = await payload(await request(createCompanyFixtureHandler("merge-source"), base));
  assert.equal(source.sourceCompanyId, 77);
  assert.equal(source.actions.canRequest, false);
  assert.equal(source.actions.canReview, null);
});

test("company fixture exposes real response fields and preserves large amount text", async () => {
  const handler = createCompanyFixtureHandler("company-large-amount");
  const permissions = await payload(await request(handler, "/api/v1/companies/77/memberships/me"));
  assert.ok(permissions.permissionCodes.includes("COMPANY_INFORMATION_CHANGE_REVIEW"));
  const data = await payload(await request(handler, "/api/v1/companies/77/construction-capability-assessments"));
  assert.equal(data.industries[0].assessments[0].amountKrw, "99999999999999999999");
});
test("fixture proposals update the displayed profile and reject stale decisions", async () => {
  const handler = createCompanyFixtureHandler("company-updates");
  const path = "/api/v1/companies/77/profile-change-proposals/profile-proposal/decisions";
  const command = { items: [{ itemId: "amount-change", expectedVersion: 1, decision: "ACCEPT" }] };
  assert.equal((await request(handler, path, "POST", command)).status, 200);
  const current = await payload(await request(handler, "/api/v1/companies/77/construction-capability-assessments"));
  assert.equal(current.industries[0].assessments[0].amountKrw, 3890000000);
  assert.equal(current.industries[0].assessments[0].assessmentYear, 2026);
  assert.equal(current.industries[0].assessments[0].representativeLicense, true);
  const stale = await request(handler, path, "POST", command);
  assert.equal(stale.status, 409);
  assert.equal((await payload(stale)).proposal.items[0].version, 2);
});
test("fixture state is isolated per session and unknown routes do not succeed", async () => {
  const a = createCompanyFixtureHandler("company-profile"), b = createCompanyFixtureHandler("company-profile");
  await request(a, "/api/v1/companies/77/contact-information", "PATCH", { telephoneNumber: "010-0000-0000" });
  assert.equal((await payload(await request(b, "/api/v1/companies/77"))).telephoneNumber, "042-475-7731");
  assert.equal(await request(a, "/api/v1/companies/77/unsupported", "POST", {}), null);
  assert.equal(await request(a, "/api/v1/accounts/42", "DELETE"), null);
});
test("fixture replacement session replays the same idempotency key and completes", async () => {
  const handler = createCompanyFixtureHandler("document-detail"), base = `/api/v1/company-documents/${companyFixtureIds.documentId}`;
  const metadata = { replacesVersionId: companyFixtureIds.versionId, originalFilename: "new.pdf", contentType: "application/pdf", sizeBytes: 1024 };
  const headers = { "Idempotency-Key": "replace-one" };
  const first = await payload(await request(handler, `${base}/versions`, "POST", metadata, headers));
  const repeated = await payload(await request(handler, `${base}/versions`, "POST", metadata, headers));
  assert.deepEqual(repeated, first);
  await request(handler, `${base}/versions/${first.versionId}/upload-completions`, "POST", {});
  const document = await payload(await request(handler, base));
  assert.equal(document.filename, "new.pdf");assert.equal(document.status, "VERIFIED");assert.equal(document.versionNumber, 2);
});
test("번호 조회와 복원 시 입력한 번호를 유지하고 업종과 등록 정보를 반환한다", async () => {
  const handler = createCompanyFixtureHandler("onboarding-number");
  assert.equal((await request(handler, "/api/v1/account-business-connections/current")).status, 404);
  const connection = await payload(await request(handler, "/api/v1/account-business-connections", "POST", { businessNumber: "1234567891" }));
  assert.equal(connection.businessNumber, "1234567891");
  assert.equal(connection.companyProfile.businessNumber, "1234567891");
  assert.equal(connection.companyProfile.openingDate, null);
  assert.equal(connection.companyProfile.openingDateSource, null);
  const restored = await payload(await request(handler, "/api/v1/account-business-connections/current"));
  assert.deepEqual(restored, connection);
  assert.equal(connection.primaryIndustry.industryId, 8);
  const result = await payload(await request(handler, "/api/v1/unverified-company-registrations", "POST", { connectionId: connection.connectionId, representative: false, positionName: "이사", preferredBidNoticeAmountRange: "ANY" }));
  assert.equal(result.companyId, 77);assert.equal(result.role, "ADMIN");assert.equal(result.positionName, "이사");
  const registered = await payload(await request(handler, `/api/v1/companies/${result.companyId}`));
  assert.equal(registered.verificationStatus, "UNVERIFIED");
  assert.equal(registered.openingDate, null);
});
test("번호와 서류 등록 미리보기에서 시평액 없는 면허 답변은 기존 평가를 바꾸지 않는다", async () => {
  for (const [scenario, registration, representativeLicense] of [
    ["onboarding-number-result", "unverified-company-registrations", false],
    ["onboarding-document", "company-registrations", true],
  ]) {
    const handler = createCompanyFixtureHandler(scenario);
    const assessments = "/api/v1/companies/77/construction-capability-assessments";
    const before = await payload(await request(handler, assessments));
    await payload(await request(handler, `/api/v1/${registration}`, "POST", { manualProfile: { representativeLicense } }));
    assert.equal((await payload(await request(handler, "/api/v1/companies/77"))).registrationRepresentativeLicense, representativeLicense);
    assert.deepEqual(await payload(await request(handler, assessments)), before);
  }
});
test("미리보기에서도 이전 연결 ID로 새 연결을 지울 수 없다", async () => {
  const handler = createCompanyFixtureHandler("onboarding-number-result");
  const base = "/api/v1/account-business-connections";
  const first = await payload(await request(handler, `${base}/current`));
  const path = `${base}/${first.connectionId}`;
  assert.equal((await request(handler, path, "DELETE")).status, 200);
  assert.equal((await request(handler, path, "DELETE")).status, 200);
  const next = await payload(await request(handler, base, "POST", { businessNumber: "1234567891" }));
  const stale = await request(handler, path, "DELETE");
  assert.equal(stale.status, 409);
  assert.equal((await stale.json()).code, "ACCOUNT_BUSINESS_CONNECTION_CONFLICT");
  assert.deepEqual(await payload(await request(handler, `${base}/current`)), next);
});
test("fixture invitation mismatch returns an error and acceptance is explicit", async () => {
  const wrong = createCompanyFixtureHandler("onboarding-invitation-wrong-account");
  assert.equal((await request(wrong, "/api/v1/company-membership-invitations/resume", "POST")).status, 403);
  const handler = createCompanyFixtureHandler("onboarding-invitation");
  assert.equal((await payload(await request(handler, "/api/v1/company-membership-invitations/resume", "POST"))).canAccept, true);
  await request(handler, "/api/v1/company-membership-invitations/acceptance", "POST", { expectedVersion: 1 });
  assert.equal((await payload(await request(handler, "/api/v1/company-membership-invitations/resume", "POST"))).canAccept, false);
});
test("신청 회사에는 통합 팀원 이메일을 보내지 않고 Google 확인 정보가 없으면 연락처와 분리한다", async () => {
  const path = "/api/v1/companies/77/merge-cases/3";
  const source = await payload(await request(createCompanyFixtureHandler("merge-source"), path));
  assert.ok(source.members.every(member => !member.email && !member.googleVerifiedEmail));
  const reviewer = await payload(await request(createCompanyFixtureHandler("merge-four-members"), path));
  assert.equal(reviewer.members.length, 4);
  assert.equal(reviewer.members[3].email, "worker@example.invalid");
  assert.equal(reviewer.members[3].googleVerifiedEmail, null);
});

test("fixture merge cannot finalize while member or company-information review is pending", async () => {
  const handler = createCompanyFixtureHandler("merge");
  const response = await request(handler, "/api/v1/companies/77/merge-cases/3/finalization", "POST", { expectedRevision: 1 });
  assert.equal(response.status, 409);assert.equal((await response.json()).code, "REVIEW_INCOMPLETE");
});


test("document replacement candidate retains the old current until completion and versions stay distinct", async () => {
  const handler = createCompanyFixtureHandler("document-detail"), base = `/api/v1/company-documents/${companyFixtureIds.documentId}`;
  let currentId = companyFixtureIds.versionId;
  for (const versionNumber of [2, 3]) {
    const next = await payload(await request(handler, `${base}/versions`, "POST", { replacesVersionId: currentId, originalFilename: `v${versionNumber}.pdf`, contentType: "application/pdf", sizeBytes: 1024 }, { "Idempotency-Key": `replace-${versionNumber}` }));
    let versions = await payload(await request(handler, `${base}/versions`));
    assert.equal(versions.find(v => v.current).versionId, currentId);
    assert.equal(versions[0].current, false);
    assert.equal(versions[0].status, "UPLOAD_READY");
    await request(handler, `${base}/versions/${next.versionId}/upload-completions`, "POST", {});
    versions = await payload(await request(handler, `${base}/versions`));
    assert.equal(versions.filter(v => v.current).length, 1);
    assert.equal(versions[0].versionNumber, versionNumber);
    assert.equal(new Set(versions.map(v => v.versionId)).size, versionNumber);
    currentId = next.versionId;
  }
});

test("인증 근거 서류 삭제 실패는 상태를 보존하고 재시도 성공 때만 미인증으로 변경한다", async () => {
  const handler = createCompanyFixtureHandler("document-delete-error"), base = `/api/v1/company-documents/${companyFixtureIds.documentId}`;
  const profile = await payload(await request(handler, "/api/v1/companies/77"));
  assert.equal((await request(handler, base, "DELETE")).status, 500);
  assert.equal((await payload(await request(handler, base))).verificationEvidence, true);
  assert.deepEqual(await payload(await request(handler, "/api/v1/companies/77")), profile);
  assert.equal((await payload(await request(handler, base, "DELETE"))).verificationRevoked, true);
  assert.equal((await payload(await request(handler, base, "DELETE"))).verificationRevoked, false);
  assert.equal((await request(handler, base)).status, 404);
  assert.equal((await request(handler, `${base}/versions`)).status, 404);
  const list = await payload(await request(handler, "/api/v1/companies/77/documents?page=0&size=20"));
  assert.equal(list.totalElements, 0);
  assert.deepEqual(await payload(await request(handler, "/api/v1/companies/77")), { ...profile, verificationStatus: "UNVERIFIED" });
  assert.equal((await request(createCompanyFixtureHandler("document-detail"), base)).status, 200);
});

test("document tickets separate inline preview from attachment download and reject a deleted document", async () => {
  const handler = createCompanyFixtureHandler("document-detail");
  const base = `/api/v1/company-documents/${companyFixtureIds.documentId}`;
  const path = `${base}/versions/${companyFixtureIds.versionId}/access-tickets`;
  const preview = await payload(await request(handler, path, "POST", { purpose: "PREVIEW" }));
  const download = await payload(await request(handler, path, "POST", { purpose: "DOWNLOAD" }));
  assert.equal(preview.url, "/fixtures/company-certificate.pdf");
  assert.equal(download.url, "/fixtures/company-certificate/download");
  await request(handler, base, "DELETE");
  assert.equal((await request(handler, path, "POST", { purpose: "DOWNLOAD" })).status, 404);
});

test("onboarding upload fixtures distinguish scanning, verification and confirmation with backend fields", async () => {
  for (const [scenario, status] of [
    ["onboarding-document-ocr", "OCR_PROCESSING"],
    ["onboarding-document-verification", "VERIFICATION_PENDING"],
    ["onboarding-document", "COMPANY_CONFIRMATION_REQUIRED"],
  ]) {
    const handler = createCompanyFixtureHandler(scenario);
    const session = await payload(await request(handler, "/api/v1/company-documents", "POST", {
      documentType: "BUSINESS_REGISTRATION", originalFilename: "certificate.pdf",
      contentType: "application/pdf", sizeBytes: 60486, sha256: "a".repeat(64),
    }));
    const base = `/api/v1/company-documents/${session.documentId}`;
    assert.equal((await payload(await request(handler, base))).status, "UPLOAD_READY");
    assert.equal((await request(handler, session.upload.url, "PUT")).status, 200);
    await request(handler, `${base}/versions/${session.versionId}/upload-completions`, "POST", {});
    const current = await payload(await request(handler, base));
    assert.equal(current.status, status);
    assert.equal(current.filename, "certificate.pdf");
    assert.equal(current.sizeBytes, 60486);
    assert.equal(typeof current.extractedFields.companyName, "string");
    assert.equal(typeof current.extractedFields.businessAddress, "string");
    if (status === "COMPANY_CONFIRMATION_REQUIRED") {
      const proposal = await payload(await request(handler, `/api/v1/company-registration-proposals/${current.proposalId}`));
      assert.equal(proposal.companyName, current.extractedFields.companyName);
      assert.deepEqual(proposal.publicInformationComparison, { source: "NARA_COMPANY", companyNameDiffers: false, businessAddressDiffers: false });
      assert.equal(current.verificationEvidence, false);
      const registration = await payload(await request(handler, "/api/v1/company-registrations", "POST", {
        proposalId: proposal.proposalId, revision: proposal.revision, documentId: session.documentId, versionId: session.versionId,
        primaryIndustryCode: proposal.primaryIndustry.code, representative: true, preferredBidNoticeAmountRange: "ANY",
      }));
      assert.equal(registration.verificationStatus, "VERIFIED");
      const registered = await payload(await request(handler, base));
      assert.equal(registered.status, "VERIFIED");
      assert.equal(registered.verificationEvidence, true);
      assert.equal((await payload(await request(handler, base, "DELETE"))).verificationRevoked, true);
      assert.equal((await payload(await request(handler, "/api/v1/companies/77"))).verificationStatus, "UNVERIFIED");
    }
  }
});


test("position fixture enforces system, membership use, and expectedVersion before deletion", async () => {
  const handler = createCompanyFixtureHandler("team"), base = "/api/v1/companies/77/positions";
  for (const [id, version, code] of [[1, 1, "CP003"], [2, 1, "CP004"], [3, 9, "CP005"]]) {
    const response = await request(handler, `${base}/${id}?expectedVersion=${version}`, "DELETE");
    assert.equal(response.status, 409); assert.equal((await response.json()).code, code);
  }
  assert.equal((await payload(await request(handler, base))).length, 3);
  assert.equal((await request(handler, `${base}/3?expectedVersion=1`, "DELETE")).status, 200);
  assert.equal((await payload(await request(handler, base))).some(p => p.id === 3), false);
});
test("position conflict scenario requires reconfirmation with the updated name and version", async () => {
  const handler = createCompanyFixtureHandler("team-position-conflict"), base = "/api/v1/companies/77/positions";
  const conflict = await request(handler, `${base}/3?expectedVersion=1`, "DELETE");
  assert.equal((await conflict.json()).code, "CP005");
  const current = (await payload(await request(handler, base))).find(p => p.id === 3);
  assert.equal(current.name, "상무"); assert.equal(current.version, 2);
  assert.equal((await request(handler, `${base}/3?expectedVersion=1`, "DELETE")).status, 409);
  assert.equal((await request(handler, `${base}/3?expectedVersion=2`, "DELETE")).status, 200);
});


test("unverified company scenarios retain their company status when combined with bid UI states", async()=>{
  for(const scenario of ["company-unverified","company-unverified-inactive","goods-unverified"]){
    const data=await payload(await request(createCompanyFixtureHandler(scenario),"/api/v1/companies/77"));
    assert.equal(data.verificationStatus,"UNVERIFIED");
  }
});

test("기등록 회사는 인증 회사의 신청 정보를 반환하며 폐업 번호는 등록할 수 없다", async () => {
  const base = "/api/v1/account-business-connections";
  const businessNumber = "3058178663";
  const verified = createCompanyFixtureHandler("onboarding-number-verified");
  const conflict = await request(verified, base, "POST", { businessNumber });
  assert.equal(conflict.status, 409);
  assert.equal((await conflict.json()).code, "COMPANY_ALREADY_VERIFIED");
  const { content } = await payload(await request(verified, "/api/v1/companies/search?query=" + businessNumber));
  assert.equal(content[0].verificationStatus, "VERIFIED");
  const context = await payload(await request(verified, "/api/v1/companies/" + content[0].companyId + "/membership-application-context"));
  assert.equal(context.availability, "AVAILABLE");
  assert.equal(context.company.maskedRepresentativeName, "김*찬");

  const closed = createCompanyFixtureHandler("onboarding-number-closed");
  const response = await request(closed, base, "POST", { businessNumber });
  assert.equal(response.status, 201);
  const connection = await payload(response);
  assert.equal(connection.businessStatus, "CLOSED");
  assert.equal((await payload(await request(closed, base + "/current"))).businessStatus, "CLOSED");
  const blocked = await request(closed, "/api/v1/unverified-company-registrations", "POST", { connectionId: connection.connectionId });
  assert.equal(blocked.status, 409);
  assert.equal((await blocked.json()).code, "COMPANY_REGISTRATION_BUSINESS_CLOSED");
  await request(closed, base + "/" + connection.connectionId, "DELETE");
  const next = await payload(await request(closed, base, "POST", { businessNumber: "1234567891" }));
  assert.equal(next.businessStatus, "ACTIVE");
});

test("서류·번호 신규 등록 미리보기는 전송한 주력과 보유 업종을 회사 정보에 반영한다", async () => {
  for (const endpoint of ["company-registrations", "unverified-company-registrations"]) {
    const handler = createCompanyFixtureHandler("onboarding-number-result");
    const { items } = await payload(await request(handler, "/api/v1/industries?keyword="));
    const industryCodes = [items[1].code, items[3].code];
    const { companyId } = await payload(await request(handler, "/api/v1/" + endpoint, "POST", {
      industryCodes, primaryIndustryCode: items[3].code, preferredBidNoticeAmountRange: "ANY", representative: true,
    }));
    const company = await payload(await request(handler, "/api/v1/companies/" + companyId));
    assert.equal(company.primaryIndustry.code, items[3].code);
    assert.deepEqual(company.primaryIndustries.map(item => item.code), industryCodes);
  }
});

test("회사 정보 편집에서 새로 고른 주력 업종의 이름을 저장하고 다시 불러온다", async () => {
  const handler = createCompanyFixtureHandler("onboarding-number-result");
  const { items } = await payload(await request(handler, "/api/v1/industries?keyword=실내건축"));
  const { code, name } = items[0];
  const base = "/api/v1/companies/77";
  const saved = await payload(await request(handler, base + "/basic-information", "PUT", {
    industryCodes: [code], primaryIndustryCode: code, address: null, openingDate: null,
  }));
  assert.deepEqual(saved.primaryIndustry, { code, name });
  const company = await payload(await request(handler, base));
  assert.deepEqual(company.primaryIndustries, [{ code, name }]);
});

test("공고 알림 미리보기는 서울 기준 새해에도 기본·변경 제안·지난 연도를 구분한다", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2028-12-31T15:00:00Z") });
  for (const [scenario, year, pending] of [
    ["bid-alerts-default", 2029, false],
    ["bid-alerts-updates", 2029, true],
    ["bid-alerts-previous-year", 2028, false],
    ["bid-alerts-cancelled", 2029, false],
  ]) {
    const handler = createCompanyFixtureHandler(scenario);
    const base = "/api/v1/companies/77";
    const data = await payload(await request(handler, base + "/construction-capability-assessments"));
    assert.deepEqual(data.industries.flatMap(i => i.assessments.map(a => a.assessmentYear)), [year], scenario);
    const proposals = await payload(await request(handler, base + "/profile-change-proposals"));
    const items = proposals.items.flatMap(p => p.items.filter(i => i.status === "PENDING"));
    assert.equal(items.length > 0, pending, scenario);
    if (pending) {
      const amount = items.find(i => i.fieldType === "CAPABILITY_AMOUNT");
      assert.equal(amount.beforeValue.assessmentYear, year);
      assert.equal(amount.afterValue.assessmentYear, year);
    }
  }
});

test("통합 신청 미리보기에서 철회하고 재신청하면 새 회차를 열고 같은 명령에는 현재 상태를 돌려준다", async () => {
  const handler = createCompanyFixtureHandler("merge-request");
  const path = "/api/v1/companies/77/merge-cases/3";
  const first = await payload(await request(handler, path + "/request", "POST", { expectedRevision: 1, message: " 확인 " }));
  assert.equal(first.requestRound.status, "ACTIVE");
  assert.equal(first.requestMessage, "확인");
  assert.equal(first.actions.canWithdrawRequest, true);
  const round = path + "/request-rounds/" + first.requestRound.roundId;
  const withdraw = { expectedRevision: first.revision };
  assert.equal((await request(handler, round.replace("companies/77", "companies/88") + "/withdrawals", "POST", withdraw)).status, 404);
  assert.equal((await request(handler, path + "/request-rounds/999/withdrawals", "POST", withdraw)).ok, false);
  const withdrawn = await payload(await request(handler, round + "/withdrawals", "POST", withdraw));
  assert.equal(withdrawn.requestRound.status, "WITHDRAWN");
  assert.equal(withdrawn.reviewOpening, null);
  assert.equal(withdrawn.reviewRequested, false);
  assert.equal(withdrawn.actions.canRequest, false);
  assert.equal(withdrawn.actions.canResendRequest, true);
  assert.equal((await request(handler, path + "/request", "POST", { expectedRevision: withdrawn.revision })).ok, false);
  const resend = { expectedRevision: withdrawn.revision, commandId: crypto.randomUUID(), message: "다시" };
  assert.equal((await request(handler, round + "/resends", "POST", { ...resend, commandId: "bad" })).status, 400);
  const sent = await payload(await request(handler, round + "/resends", "POST", resend));
  assert.notEqual(sent.requestRound.roundId, first.requestRound.roundId);
  assert.equal(sent.requestMessage, "다시");
  assert.equal(sent.actions.canResendRequest, false);
  assert.equal(sent.actions.canWithdrawRequest, true);
  assert.deepEqual(await payload(await request(handler, round + "/resends", "POST", resend)), sent);
  assert.equal((await request(handler, round + "/resends", "POST", { ...resend, message: "변경" })).status, 409);
  assert.deepEqual(await payload(await request(handler, path)), sent);
});

test("통합 문의 미리보기에서 같은 문의를 재시도해도 신청 회차와 기한은 그대로이고 다른 내용에 같은 키를 쓸 수 없다", async () => {
  const handler = createCompanyFixtureHandler("merge-source");
  const path = "/api/v1/companies/77/merge-cases/3";
  const previous = await payload(await request(handler, path));
  const inquiry = { expectedRevision: previous.revision, idempotencyKey: crypto.randomUUID(), message: "신청 확인" };
  for (let attempt = 0; attempt < 2; attempt++) {
    assert.deepEqual(await payload(await request(handler, path + "/inquiries", "POST", inquiry)), previous);
  }
  assert.equal((await request(handler, path + "/inquiries", "POST", { ...inquiry, message: "다른 문의" })).status, 409);
  assert.deepEqual(await payload(await request(handler, path)), previous);
});

test("팀원 권한 변경 뒤 다시 연 목록과 상세가 같은 역할과 연락처를 보여 준다", async () => {
  const handler = createCompanyFixtureHandler("default");
  const base = "/api/v1/companies/77/members";
  const before = await payload(await request(handler, base + "/13"));
  assert.equal(before.role, "VIEWER");
  const permissions = await payload(await request(handler, "/api/v1/company-permission-definitions"));
  const permissionCodes = permissions.presets.find(preset => preset.role === "AGENT").permissionCodes;
  const changed = await request(handler, "/api/v1/company-memberships/13/permissions", "PATCH", {
    expectedVersion: before.version, permissionCodes,
  });
  assert.equal(changed.status, 200);
  const detail = await payload(await request(handler, base + "/13"));
  const list = await payload(await request(handler, base));
  const row = list.content.find(item => item.membershipId === 13);
  assert.equal(row.role, "AGENT");
  assert.equal(row.mobilePhone, "01000000000");
  assert.deepEqual(row, detail);
});

test("서류함 최초 첨부는 판독 전이나 회사 확인만으로 인증하지 않고, 같은 파일 재시도 시 판독 결과만 갱신한다", async () => {
  for (const [scenario, expected] of [
    ["documents-empty", "COMPANY_CONFIRMATION_REQUIRED"],
    ["document-entry-unreadable", "REUPLOAD_REQUIRED"],
    ["document-entry-retry", "OCR_FAILED"],
    ["document-entry-expired", "OCR_FAILED"],
  ]) {
    const handler = createCompanyFixtureHandler(scenario);
    const list = async () => (await payload(await request(handler, "/api/v1/companies/77/documents"))).content;
    assert.deepEqual(await list(), []);
    const session = await payload(await request(handler, "/api/v1/company-documents", "POST", {
      documentType: "BUSINESS_REGISTRATION", originalFilename: "certificate.pdf",
      contentType: "application/pdf", sizeBytes: 123, sha256: "b".repeat(64),
    }));
    const base = "/api/v1/company-documents/" + session.documentId;
    const version = base + "/versions/" + session.versionId;
    await request(handler, session.upload.url, "PUT");
    await request(handler, version + "/upload-completions", "POST", {});
    assert.equal((await payload(await request(handler, base))).status, "OCR_PROCESSING");
    const scan = await payload(await request(handler, base));
    assert.equal(scan.status, expected);
    if (scenario === "document-entry-retry") {
      assert.ok(scan.canRetry);
      await request(handler, version + "/ocr-attempts", "POST", {});
      const restored = await payload(await request(handler, base));
      assert.equal(restored.status, "COMPANY_CONFIRMATION_REQUIRED");
      assert.equal(restored.versionId, session.versionId);
    }
    if (scenario === "document-entry-expired") assert.ok(Date.parse(scan.retryExpiresAt) < Date.now());
    assert.deepEqual(await list(), []);
  }
});

test("기존 소속이 있는 서류함 미리보기는 직접 신청해도 거절한다", async () => {
  const response = await request(createCompanyFixtureHandler("document-entry-verified"), "/api/v1/company-membership-requests", "POST", { companyId: 77, representative: true });
  assert.deepEqual([response.status, (await response.json()).code], [409, "CM004"]);
});

test("인증 근거 외의 서류와 미인증 회사의 서류 삭제는 회사 정보를 바꾸지 않는다", async () => {
  for (const state of ["document-unrelated", "document-unverified"]) {
    const handler = createCompanyFixtureHandler(state);
    const path = `/api/v1/company-documents/${companyFixtureIds.documentId}`;
    const profile = await payload(await request(handler, "/api/v1/companies/77"));
    assert.equal((await payload(await request(handler, path))).verificationEvidence, false);
    assert.equal((await payload(await request(handler, path, "DELETE"))).verificationRevoked, false);
    assert.deepEqual(await payload(await request(handler, "/api/v1/companies/77")), profile);
  }
});

test("통합 검토와 인증 충돌 중에는 서류와 회사 인증이 그대로 남는다", async () => {
  for (const [state, code] of [["document-delete-locked", "COMPANY_MERGE_COMPANY_CHANGE_LOCKED"], ["document-delete-conflict", "C007"]]) {
    const handler = createCompanyFixtureHandler(state);
    const path = `/api/v1/company-documents/${companyFixtureIds.documentId}`;
    const response = await request(handler, path, "DELETE");
    assert.equal(response.status, 409);
    assert.equal((await response.json()).code, code);
    assert.equal((await payload(await request(handler, path))).verificationEvidence, true);
    assert.equal((await payload(await request(handler, "/api/v1/companies/77"))).verificationStatus, "VERIFIED");
  }
});

test("인증 근거를 지운 후 미인증 회사의 주소만 저장하면 기존 개업일을 보존한다", async () => {
  const handler = createCompanyFixtureHandler("document-detail");
  const company = "/api/v1/companies/77";
  const document = "/api/v1/company-documents/" + companyFixtureIds.documentId;
  const initial = await payload(await request(handler, company));
  assert.equal(initial.openingDate, "2009-02-03");
  assert.equal((await payload(await request(handler, document, "DELETE"))).verificationRevoked, true);
  const address = { ...initial.address, detailAddress: "새 사무실 201호" };
  const saved = await payload(await request(handler, company + "/basic-information", "PUT", {
    address, openingDate: null, industryCodes: [initial.primaryIndustry.code], primaryIndustryCode: initial.primaryIndustry.code,
  }));
  for (const profile of [saved, await payload(await request(handler, company))]) {
    assert.equal(profile.verificationStatus, "UNVERIFIED");
    assert.deepEqual(profile.address, address);
    assert.equal(profile.openingDate, initial.openingDate);
  }
});
