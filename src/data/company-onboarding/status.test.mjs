import assert from "node:assert/strict";
import test from "node:test";

import {
  getBusinessConnectionCreationErrorMessage,
  getBusinessNumberValidationError,
  isCompanyDocumentPollingStatus,
  isValidBusinessNumber,
  normalizeBusinessNumber,
  resolveBusinessEnrichmentOutcome,
  requiresCompanyDocumentReupload,
} from "./status.ts";

test("document status separates polling and user decision states", () => {
  assert.equal(isCompanyDocumentPollingStatus("OCR_PROCESSING"), true);
  assert.equal(isCompanyDocumentPollingStatus("COMPANY_CONFIRMATION_REQUIRED"), false);
  assert.equal(requiresCompanyDocumentReupload("REUPLOAD_REQUIRED"), true);
  assert.equal(requiresCompanyDocumentReupload("VERIFICATION_FAILED"), false);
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
