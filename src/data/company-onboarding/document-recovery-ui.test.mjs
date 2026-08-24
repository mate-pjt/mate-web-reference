import assert from "node:assert/strict";
import test from "node:test";

import { resolvePendingDocumentRecoveryUi } from "./document-recovery-ui.ts";

const base = {
  state: "PENDING",
  ownerAccountId: 17,
  idempotencyKey: "committed-key",
  metadataDigest: "a".repeat(64),
};

test("initial response loss and metadata mismatch only offer same-request replay or retry later", () => {
  const initial = { ...base, kind: "INITIAL" };
  for (const reason of ["RESPONSE_LOSS", "METADATA_MISMATCH"]) {
    assert.deepEqual(resolvePendingDocumentRecoveryUi(initial, reason), {
      preservesPendingRequest: true,
      primaryAction: "REPLAY_SAME_REQUEST",
      primaryLabel: "같은 요청 다시 확인",
      secondaryAction: "RETRY_LATER",
      secondaryLabel: "나중에 재시도",
    });
  }
});

test("replacement request failure never exposes a start-fresh action", () => {
  const replacement = {
    ...base,
    kind: "REPLACEMENT",
    documentId: "document-1",
    replacesVersionId: "version-1",
  };
  const ui = resolvePendingDocumentRecoveryUi(replacement, "REQUEST_FAILED");
  assert.equal(ui.primaryAction, "REPLAY_SAME_REQUEST");
  assert.equal(ui.secondaryAction, "RETRY_LATER");
  assert.equal(Object.values(ui).includes("START_FRESH"), false);
});
