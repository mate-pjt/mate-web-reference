import assert from "node:assert/strict";
import test from "node:test";

import {
  companyRegistrationFlowKey,
  resolveBusinessNumberCorrectionChoice,
} from "./company-business-number-correction-state.ts";

const CORRECTION = {
  currentCompanyId: 7,
  currentCompanyName: "기존 메이트",
  currentBusinessNumber: "1111111111",
  certificateBusinessNumber: "2222222222",
  decisionRequired: true,
  allowedChoices: ["CORRECT_CURRENT_UNVERIFIED"],
};

test("a mismatched business number remains unconfirmed until the allowed correction is selected", () => {
  assert.equal(resolveBusinessNumberCorrectionChoice(CORRECTION, null), null);
  assert.equal(
    resolveBusinessNumberCorrectionChoice(CORRECTION, "CORRECT_CURRENT_UNVERIFIED"),
    "CORRECT_CURRENT_UNVERIFIED",
  );
});

test("a correction choice is omitted when the proposal does not require correction", () => {
  assert.equal(resolveBusinessNumberCorrectionChoice(null, null), undefined);
  assert.equal(resolveBusinessNumberCorrectionChoice({
    ...CORRECTION,
    decisionRequired: false,
  }, "CORRECT_CURRENT_UNVERIFIED"), undefined);
});

test("a choice missing from the Backend allowed list cannot be submitted", () => {
  assert.equal(resolveBusinessNumberCorrectionChoice({
    ...CORRECTION,
    allowedChoices: [],
  }, "CORRECT_CURRENT_UNVERIFIED"), null);
});

test("proposal identity and compared business numbers produce a new flow key", () => {
  const proposal = {
    proposalId: "proposal-1",
    revision: 1,
    documentId: "document-1",
    versionId: "version-1",
    businessNumberCorrection: CORRECTION,
  };
  const original = companyRegistrationFlowKey(proposal);

  assert.notEqual(companyRegistrationFlowKey({ ...proposal, revision: 2 }), original);
  assert.notEqual(companyRegistrationFlowKey({
    ...proposal,
    businessNumberCorrection: {
      ...CORRECTION,
      certificateBusinessNumber: "3333333333",
    },
  }), original);
});
