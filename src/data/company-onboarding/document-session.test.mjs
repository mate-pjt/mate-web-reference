import assert from "node:assert/strict";
import test from "node:test";

import {
  clearCompanyDocumentBrowserState,
  digestCompanyDocumentMetadata,
  loadCompanyDocumentBrowserState,
  resolveCompanyDocumentBrowserSession,
  saveCompanyDocumentBrowserState,
  shouldClearCompanyDocumentStateAfterReadError,
} from "./document-session.ts";

class MemoryStorage {
  values = new Map();
  getItem(key) { return this.values.get(key) ?? null; }
  removeItem(key) { this.values.delete(key); }
  setItem(key, value) { this.values.set(key, value); }
}

const DIGEST = "a".repeat(64);
const ACCOUNT_ID = 17;

test("pending intent persists only replay identifiers and a metadata digest", () => {
  const storage = new MemoryStorage();
  const intent = {
    state: "PENDING",
    kind: "REPLACEMENT",
    ownerAccountId: ACCOUNT_ID,
    documentId: "document-1",
    replacesVersionId: "version-1",
    idempotencyKey: "idem-2",
    metadataDigest: DIGEST,
  };
  saveCompanyDocumentBrowserState(storage, intent);

  assert.deepEqual(loadCompanyDocumentBrowserState(storage, ACCOUNT_ID), intent);
  const serialized = [...storage.values.values()][0];
  for (const forbidden of ["accessToken", "presigned", "representativeName", "certificate.pdf"]) {
    assert.equal(serialized.includes(forbidden), false);
  }
});

test("a POST response promotes pending intent to a resolved session", () => {
  const intent = {
    state: "PENDING",
    kind: "INITIAL",
    ownerAccountId: ACCOUNT_ID,
    idempotencyKey: "idem-1",
    metadataDigest: DIGEST,
  };
  assert.deepEqual(resolveCompanyDocumentBrowserSession(intent, {
    documentId: "document-1",
    versionId: "version-1",
    versionNumber: 1,
  }), {
    state: "RESOLVED",
    ownerAccountId: ACCOUNT_ID,
    documentId: "document-1",
    versionId: "version-1",
    versionNumber: 1,
    idempotencyKey: "idem-1",
    replacesVersionId: null,
    metadataDigest: DIGEST,
  });
});

test("metadata digest changes when an idempotency-relevant field changes", async () => {
  const metadata = {
    documentType: "BUSINESS_REGISTRATION",
    originalFilename: "certificate.pdf",
    contentType: "application/pdf",
    sizeBytes: 3,
    sha256: "b".repeat(64),
  };
  const first = await digestCompanyDocumentMetadata(metadata);
  const second = await digestCompanyDocumentMetadata({ ...metadata, originalFilename: "renamed.pdf" });
  assert.match(first, /^[0-9a-f]{64}$/);
  assert.notEqual(first, second);
});

test("invalid stored document state is discarded", () => {
  const storage = new MemoryStorage();
  storage.setItem("mate.company-onboarding.document-session.v2", JSON.stringify({ state: "PENDING" }));
  assert.equal(loadCompanyDocumentBrowserState(storage, ACCOUNT_ID), null);
  assert.equal(storage.values.size, 0);

  clearCompanyDocumentBrowserState(storage);
});

test("pending initial, pending replacement, and resolved states are all account-owned", () => {
  const states = [
    {
      state: "PENDING",
      kind: "INITIAL",
      ownerAccountId: ACCOUNT_ID,
      idempotencyKey: "idem-1",
      metadataDigest: DIGEST,
    },
    {
      state: "PENDING",
      kind: "REPLACEMENT",
      ownerAccountId: ACCOUNT_ID,
      documentId: "document-1",
      replacesVersionId: "version-1",
      idempotencyKey: "idem-2",
      metadataDigest: DIGEST,
    },
    {
      state: "RESOLVED",
      ownerAccountId: ACCOUNT_ID,
      documentId: "document-1",
      versionId: "version-2",
      versionNumber: 2,
      idempotencyKey: "idem-2",
      replacesVersionId: "version-1",
      metadataDigest: DIGEST,
    },
  ];

  for (const state of states) {
    const storage = new MemoryStorage();
    saveCompanyDocumentBrowserState(storage, state);
    assert.deepEqual(loadCompanyDocumentBrowserState(storage, ACCOUNT_ID), state);
    assert.equal(loadCompanyDocumentBrowserState(storage, ACCOUNT_ID + 1), null);
    assert.equal(storage.values.size, 0);
  }
});

test("403 and 404 auto-clear resolved state but preserve pending response-loss recovery", () => {
  const pending = {
    state: "PENDING",
    kind: "INITIAL",
    ownerAccountId: ACCOUNT_ID,
    idempotencyKey: "idem-1",
    metadataDigest: DIGEST,
  };
  const resolved = resolveCompanyDocumentBrowserSession(pending, {
    documentId: "document-1",
    versionId: "version-1",
    versionNumber: 1,
  });

  assert.equal(shouldClearCompanyDocumentStateAfterReadError(pending, 404), false);
  assert.equal(shouldClearCompanyDocumentStateAfterReadError(pending, 403), false);
  assert.equal(shouldClearCompanyDocumentStateAfterReadError(resolved, 404), true);
  assert.equal(shouldClearCompanyDocumentStateAfterReadError(resolved, 500), false);
});

test("live preview uploads remain in scenario memory and preserve the real pending session", () => {
  const previous = globalThis.window;
  const storage = new MemoryStorage();
  const real = { state: "PENDING", kind: "INITIAL", ownerAccountId: ACCOUNT_ID, idempotencyKey: "real", metadataDigest: DIGEST };
  saveCompanyDocumentBrowserState(storage, real);
  const serialized = [...storage.values.values()][0];
  globalThis.window = { sessionStorage: storage, location: { pathname: "/preview/live/auth/company/register/document", search: "?state=onboarding-document" }, Event, dispatchEvent() {} };
  try {
    assert.equal(loadCompanyDocumentBrowserState(storage, ACCOUNT_ID), null);
    saveCompanyDocumentBrowserState(storage, { ...real, idempotencyKey: "fixture" });
    assert.equal(loadCompanyDocumentBrowserState(storage, ACCOUNT_ID).idempotencyKey, "fixture");
    window.location.search = "?state=another-fixture";
    assert.equal(loadCompanyDocumentBrowserState(storage, ACCOUNT_ID), null);
    clearCompanyDocumentBrowserState(storage);
    assert.equal([...storage.values.values()][0], serialized);
    window.location.pathname = "/auth/company/register/document";
    assert.deepEqual(loadCompanyDocumentBrowserState(storage, ACCOUNT_ID), real);
  } finally { globalThis.window = previous; }
});
