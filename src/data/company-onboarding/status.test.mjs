import assert from "node:assert/strict";
import test from "node:test";

import {
  getBusinessConnectionCreationErrorMessage,
  getBusinessNumberValidationError,
  getPublicInformationComparisonNotice,
  isCompanyDocumentPollingStatus,
  isValidBusinessNumber,
  normalizeBusinessNumber,
  resolveBusinessEnrichmentOutcome,
  resolveCompanyDocumentFailureRecovery,
  requiresCompanyDocumentReupload,
} from "./status.ts";

test("document status separates polling and user decision states", () => {
  assert.equal(isCompanyDocumentPollingStatus("OCR_PROCESSING"), true);
  assert.equal(isCompanyDocumentPollingStatus("COMPANY_CONFIRMATION_REQUIRED"), false);
  assert.equal(requiresCompanyDocumentReupload("REUPLOAD_REQUIRED"), true);
  assert.equal(requiresCompanyDocumentReupload("VERIFICATION_FAILED"), false);
});

test("document failure recovery follows Backend same-version retry permission", () => {
  assert.equal(resolveCompanyDocumentFailureRecovery({ canRetry: true }), "SAME_FILE_RETRY");
  assert.equal(resolveCompanyDocumentFailureRecovery({ canRetry: false }), "REUPLOAD");
});

test("public information comparison never treats missing or partial comparison as agreement", () => {
  assert.match(getPublicInformationComparisonNotice(null), /확인하지 못했지만/);
  assert.match(getPublicInformationComparisonNotice({
    source: "NARA_COMPANY",
    companyNameDiffers: null,
    businessAddressDiffers: false,
  }), /일부 기본정보를 비교할 수 없지만/);
  assert.equal(getPublicInformationComparisonNotice({
    source: "NARA_COMPANY",
    companyNameDiffers: false,
    businessAddressDiffers: false,
  }), null);
});

test("public information comparison names differences and keeps certificate values", () => {
  const notice = getPublicInformationComparisonNotice({
    source: "NARA_COMPANY",
    companyNameDiffers: true,
    businessAddressDiffers: true,
  });

  assert.match(notice, /회사명과 사업장 주소/);
  assert.match(notice, /사업자등록증명 값을 사용/);
});

function connection(runStatus, stepStatuses, primaryIndustry = null) {
  return {
    primaryIndustry,
    enrichmentRun: {
      status: runStatus,
      steps: stepStatuses.map((status, index) => ({ type: `STEP_${index}`, status })),
    },
  };
}

test("business enrichment keeps polling and separates cancelled or mismatched terminal runs", () => {
  assert.equal(resolveBusinessEnrichmentOutcome(connection("RUNNING", ["SUCCESS"])), "POLLING");
  assert.equal(resolveBusinessEnrichmentOutcome(connection("CANCELLED", ["CANCELLED"])), "CANCELLED");
  assert.equal(
    resolveBusinessEnrichmentOutcome(connection("COMPLETED", ["IDENTITY_MISMATCH"])),
    "IDENTITY_MISMATCH",
  );
});

test("business enrichment distinguishes complete and partial results", () => {
  const industry = { code: "123", name: "업종" };
  assert.equal(
    resolveBusinessEnrichmentOutcome(connection("COMPLETED", ["SUCCESS", "SUCCESS"], industry)),
    "COMPLETE",
  );
  assert.equal(
    resolveBusinessEnrichmentOutcome(connection("COMPLETED", ["SUCCESS", "NO_DATA"], industry)),
    "PARTIAL",
  );
});

test("business number validation matches the Backend modulus-10 checksum", () => {
  assert.equal(normalizeBusinessNumber("305-81-78663"), "3058178663");
  assert.equal(isValidBusinessNumber("305-81-78663"), true);
  assert.equal(getBusinessNumberValidationError("123"), "FORMAT");
  assert.equal(getBusinessNumberValidationError("1234567890"), "CHECKSUM");
  assert.equal(getBusinessNumberValidationError("3058178663"), null);
  assert.equal(isValidBusinessNumber("1234567890"), false);
  assert.equal(isValidBusinessNumber("3058178663"), true);
});

test("business connection creation distinguishes invalid input from conflict and transport failure", () => {
  assert.match(getBusinessConnectionCreationErrorMessage(400), /유효하지 않은/);
  assert.match(getBusinessConnectionCreationErrorMessage(409), /진행 중/);
  assert.match(getBusinessConnectionCreationErrorMessage(), /시작하지 못했어요/);
});
