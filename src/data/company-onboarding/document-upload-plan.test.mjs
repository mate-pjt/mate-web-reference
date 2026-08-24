import assert from "node:assert/strict";
import test from "node:test";

import { resolveCompanyDocumentUploadPlan } from "./document-upload-plan.ts";

const DIGEST = "a".repeat(64);
const ACCOUNT_ID = 17;
const resolvedInitial = {
  state: "RESOLVED",
  ownerAccountId: ACCOUNT_ID,
  documentId: "document-1",
  versionId: "version-1",
  versionNumber: 1,
  idempotencyKey: "initial-idem",
  replacesVersionId: null,
  metadataDigest: DIGEST,
};

test("pending initial response loss replays the exact key instead of a newly supplied key", () => {
  const plan = resolveCompanyDocumentUploadPlan({
    browserState: {
      state: "PENDING",
      kind: "INITIAL",
      ownerAccountId: ACCOUNT_ID,
      idempotencyKey: "committed-key",
      metadataDigest: DIGEST,
    },
    processing: null,
    uploadInterrupted: true,
    ownerAccountId: ACCOUNT_ID,
    newIdempotencyKey: "must-not-be-used",
    metadataDigest: DIGEST,
  });
  assert.equal(plan.kind, "INITIAL");
  assert.equal(plan.idempotencyKey, "committed-key");
  assert.equal(plan.metadataMatches, true);
});

test("pending replacement response loss replays the exact document, base version, and key", () => {
  const plan = resolveCompanyDocumentUploadPlan({
    browserState: {
      state: "PENDING",
      kind: "REPLACEMENT",
      ownerAccountId: ACCOUNT_ID,
      documentId: "document-1",
      replacesVersionId: "version-1",
      idempotencyKey: "committed-key",
      metadataDigest: DIGEST,
    },
    processing: null,
    uploadInterrupted: true,
    ownerAccountId: ACCOUNT_ID,
    newIdempotencyKey: "must-not-be-used",
    metadataDigest: DIGEST,
  });
  assert.equal(plan.kind, "REPLACEMENT");
  assert.deepEqual(
    [plan.documentId, plan.replacesVersionId, plan.idempotencyKey],
    ["document-1", "version-1", "committed-key"],
  );
});

test("response-loss replay rejects a different file metadata digest before POST", () => {
  const plan = resolveCompanyDocumentUploadPlan({
    browserState: resolvedInitial,
    processing: { current: true, versionId: "version-1" },
    uploadInterrupted: true,
    ownerAccountId: ACCOUNT_ID,
    newIdempotencyKey: "unused",
    metadataDigest: "b".repeat(64),
  });
  assert.equal(plan.idempotencyKey, "initial-idem");
  assert.equal(plan.metadataMatches, false);
});

test("a deliberate reupload creates a new replacement intent against the current version", () => {
  const plan = resolveCompanyDocumentUploadPlan({
    browserState: resolvedInitial,
    processing: { current: true, versionId: "version-1" },
    uploadInterrupted: false,
    ownerAccountId: ACCOUNT_ID,
    newIdempotencyKey: "replacement-idem",
    metadataDigest: "c".repeat(64),
  });
  assert.equal(plan.kind, "REPLACEMENT");
  assert.deepEqual(plan.intent, {
    state: "PENDING",
    kind: "REPLACEMENT",
    ownerAccountId: ACCOUNT_ID,
    documentId: "document-1",
    replacesVersionId: "version-1",
    idempotencyKey: "replacement-idem",
    metadataDigest: "c".repeat(64),
  });
});

test("a state owned by another account is never replayed", () => {
  const plan = resolveCompanyDocumentUploadPlan({
    browserState: {
      state: "PENDING",
      kind: "REPLACEMENT",
      ownerAccountId: ACCOUNT_ID + 1,
      documentId: "other-document",
      replacesVersionId: "other-version",
      idempotencyKey: "other-key",
      metadataDigest: DIGEST,
    },
    processing: null,
    uploadInterrupted: true,
    ownerAccountId: ACCOUNT_ID,
    newIdempotencyKey: "current-account-key",
    metadataDigest: DIGEST,
  });

  assert.equal(plan.kind, "INITIAL");
  assert.equal(plan.idempotencyKey, "current-account-key");
  assert.equal(plan.intent.ownerAccountId, ACCOUNT_ID);
});
