import assert from "node:assert/strict";
import test from "node:test";

import { openCompanyDocumentUploadSession } from "./document-upload-execution.ts";
import { loadCompanyDocumentBrowserState } from "./document-session.ts";
import { resolveCompanyDocumentUploadPlan } from "./document-upload-plan.ts";

class MemoryStorage {
  values = new Map();
  getItem(key) { return this.values.get(key) ?? null; }
  removeItem(key) { this.values.delete(key); }
  setItem(key, value) { this.values.set(key, value); }
}

const METADATA = {
  documentType: "BUSINESS_REGISTRATION",
  originalFilename: "certificate.pdf",
  contentType: "application/pdf",
  sizeBytes: 3,
  sha256: "a".repeat(64),
};
const DIGEST = "b".repeat(64);
const ACCOUNT_ID = 17;

test("a lost initial POST response leaves pending intent and replays the exact committed key", async () => {
  const storage = new MemoryStorage();
  const calls = [];
  const states = [];
  let loseResponse = true;
  const fetchDescriptor = Object.getOwnPropertyDescriptor(globalThis, "fetch");
  Object.defineProperty(globalThis, "fetch", {
    configurable: true,
    value: async (url, init) => {
      calls.push({
        url: String(url),
        key: new Headers(init.headers).get("Idempotency-Key"),
        body: JSON.parse(init.body),
      });
      assert.equal(loadCompanyDocumentBrowserState(storage, ACCOUNT_ID)?.state, "PENDING");
      if (loseResponse) {
        loseResponse = false;
        throw new TypeError("response lost after commit");
      }
      return {
        ok: true,
        status: 201,
        text: async () => JSON.stringify({
          isSuccess: true,
          data: {
            documentId: "document-1",
            versionId: "version-1",
            versionNumber: 1,
            status: "UPLOAD_READY",
            upload: { method: "PUT", url: "https://objects.test/upload", headers: {}, expiresAt: "later" },
            sessionExpiresAt: "later",
          },
        }),
      };
    },
  });

  try {
    const firstPlan = resolveCompanyDocumentUploadPlan({
      browserState: null,
      processing: null,
      uploadInterrupted: false,
      ownerAccountId: ACCOUNT_ID,
      newIdempotencyKey: "committed-key",
      metadataDigest: DIGEST,
    });
    await assert.rejects(openCompanyDocumentUploadSession({
      accessToken: "mate-token",
      metadata: METADATA,
      onStateChange: (state) => states.push(state),
      plan: firstPlan,
      storage,
    }), /response lost/);

    const pending = loadCompanyDocumentBrowserState(storage, ACCOUNT_ID);
    assert.equal(pending.state, "PENDING");
    const mismatchPlan = resolveCompanyDocumentUploadPlan({
      browserState: pending,
      processing: null,
      uploadInterrupted: true,
      ownerAccountId: ACCOUNT_ID,
      newIdempotencyKey: "must-not-be-used-for-mismatch",
      metadataDigest: "c".repeat(64),
    });
    await assert.rejects(openCompanyDocumentUploadSession({
      accessToken: "mate-token",
      metadata: METADATA,
      onStateChange: (state) => states.push(state),
      plan: mismatchPlan,
      storage,
    }), /COMPANY_DOCUMENT_METADATA_MISMATCH/);
    assert.equal(calls.length, 1);
    assert.equal(loadCompanyDocumentBrowserState(storage, ACCOUNT_ID)?.idempotencyKey, "committed-key");

    const replayPlan = resolveCompanyDocumentUploadPlan({
      browserState: pending,
      processing: null,
      uploadInterrupted: true,
      ownerAccountId: ACCOUNT_ID,
      newIdempotencyKey: "wrong-new-key",
      metadataDigest: DIGEST,
    });
    await openCompanyDocumentUploadSession({
      accessToken: "mate-token",
      metadata: METADATA,
      onStateChange: (state) => states.push(state),
      plan: replayPlan,
      storage,
    });
  } finally {
    if (fetchDescriptor) Object.defineProperty(globalThis, "fetch", fetchDescriptor);
    else delete globalThis.fetch;
  }

  assert.deepEqual(calls.map(({ url }) => new URL(url).pathname), [
    "/api/v1/company-documents",
    "/api/v1/company-documents",
  ]);
  assert.equal(calls[0].url, calls[1].url);
  assert.deepEqual(calls.map(({ key }) => key), ["committed-key", "committed-key"]);
  assert.deepEqual(calls.map(({ body }) => body), [METADATA, METADATA]);
  assert.deepEqual(states.map(({ state }) => state), ["PENDING", "PENDING", "RESOLVED"]);
  assert.equal(loadCompanyDocumentBrowserState(storage, ACCOUNT_ID)?.state, "RESOLVED");
});

test("a lost replacement POST response replays the same URL, key, and replacement body", async () => {
  const storage = new MemoryStorage();
  const calls = [];
  let loseResponse = true;
  const fetchDescriptor = Object.getOwnPropertyDescriptor(globalThis, "fetch");
  Object.defineProperty(globalThis, "fetch", {
    configurable: true,
    value: async (url, init) => {
      calls.push({
        url: String(url),
        key: new Headers(init.headers).get("Idempotency-Key"),
        body: JSON.parse(init.body),
      });
      assert.equal(loadCompanyDocumentBrowserState(storage, ACCOUNT_ID)?.state, "PENDING");
      if (loseResponse) {
        loseResponse = false;
        throw new TypeError("replacement response lost after commit");
      }
      return {
        ok: true,
        status: 201,
        text: async () => JSON.stringify({
          isSuccess: true,
          data: {
            documentId: "document-1",
            versionId: "version-2",
            versionNumber: 2,
            status: "UPLOAD_READY",
            upload: { method: "PUT", url: "https://objects.test/upload-2", headers: {}, expiresAt: "later" },
            sessionExpiresAt: "later",
          },
        }),
      };
    },
  });

  try {
    const firstPlan = resolveCompanyDocumentUploadPlan({
      browserState: {
        state: "RESOLVED",
        ownerAccountId: ACCOUNT_ID,
        documentId: "document-1",
        versionId: "version-1",
        versionNumber: 1,
        idempotencyKey: "initial-key",
        replacesVersionId: null,
        metadataDigest: DIGEST,
      },
      processing: { current: true, versionId: "version-1" },
      uploadInterrupted: false,
      ownerAccountId: ACCOUNT_ID,
      newIdempotencyKey: "replacement-committed-key",
      metadataDigest: DIGEST,
    });
    await assert.rejects(openCompanyDocumentUploadSession({
      accessToken: "mate-token",
      metadata: METADATA,
      onStateChange: () => {},
      plan: firstPlan,
      storage,
    }), /response lost/);

    const pending = loadCompanyDocumentBrowserState(storage, ACCOUNT_ID);
    const mismatchPlan = resolveCompanyDocumentUploadPlan({
      browserState: pending,
      processing: null,
      uploadInterrupted: true,
      ownerAccountId: ACCOUNT_ID,
      newIdempotencyKey: "must-not-be-used-for-mismatch",
      metadataDigest: "c".repeat(64),
    });
    await assert.rejects(openCompanyDocumentUploadSession({
      accessToken: "mate-token",
      metadata: METADATA,
      onStateChange: () => {},
      plan: mismatchPlan,
      storage,
    }), /COMPANY_DOCUMENT_METADATA_MISMATCH/);
    assert.equal(calls.length, 1);
    assert.equal(
      loadCompanyDocumentBrowserState(storage, ACCOUNT_ID)?.idempotencyKey,
      "replacement-committed-key",
    );

    const replayPlan = resolveCompanyDocumentUploadPlan({
      browserState: pending,
      processing: null,
      uploadInterrupted: true,
      ownerAccountId: ACCOUNT_ID,
      newIdempotencyKey: "must-not-be-used",
      metadataDigest: DIGEST,
    });
    await openCompanyDocumentUploadSession({
      accessToken: "mate-token",
      metadata: METADATA,
      onStateChange: () => {},
      plan: replayPlan,
      storage,
    });
  } finally {
    if (fetchDescriptor) Object.defineProperty(globalThis, "fetch", fetchDescriptor);
    else delete globalThis.fetch;
  }

  assert.deepEqual(calls.map(({ url }) => new URL(url).pathname), [
    "/api/v1/company-documents/document-1/versions",
    "/api/v1/company-documents/document-1/versions",
  ]);
  assert.equal(calls[0].url, calls[1].url);
  assert.deepEqual(calls.map(({ key }) => key), [
    "replacement-committed-key",
    "replacement-committed-key",
  ]);
  const expectedBody = {
    replacesVersionId: "version-1",
    originalFilename: METADATA.originalFilename,
    contentType: METADATA.contentType,
    sizeBytes: METADATA.sizeBytes,
    sha256: METADATA.sha256,
  };
  assert.deepEqual(calls.map(({ body }) => body), [expectedBody, expectedBody]);
  assert.equal(loadCompanyDocumentBrowserState(storage, ACCOUNT_ID)?.state, "RESOLVED");
});
