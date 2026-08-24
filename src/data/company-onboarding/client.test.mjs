import assert from "node:assert/strict";
import test from "node:test";

import {
  clearCurrentAccountBusinessConnection,
  completeCompanyDocumentUpload,
  createCompanyDocument,
  createCompanyDocumentVersion,
  getCurrentAccountBusinessConnection,
  uploadCompanyDocumentObject,
} from "./client.ts";

const CREATED = {
  documentId: "document-1",
  versionId: "version-1",
  versionNumber: 1,
  status: "UPLOAD_READY",
  upload: {
    method: "PUT",
    url: "https://objects.example.test/upload-token",
    headers: { "x-amz-checksum-sha256": "checksum" },
    expiresAt: "2026-08-24T12:10:00+09:00",
  },
  sessionExpiresAt: "2026-08-24T12:30:00+09:00",
};

const METADATA = {
  documentType: "BUSINESS_REGISTRATION",
  originalFilename: "certificate.pdf",
  contentType: "application/pdf",
  sizeBytes: 3,
  sha256: "a".repeat(64),
};

function apiSuccess(data, status = 200) {
  return {
    ok: true,
    status,
    json: async () => data === undefined ? { isSuccess: true } : { isSuccess: true, data },
  };
}

async function withFetchMock(implementation, run) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "fetch");
  Object.defineProperty(globalThis, "fetch", { configurable: true, value: implementation });
  try {
    await run();
  } finally {
    if (descriptor) Object.defineProperty(globalThis, "fetch", descriptor);
    else delete globalThis.fetch;
  }
}

test("initial document upload follows create, presigned PUT, completion without leaking Mate authorization", async () => {
  const calls = [];
  await withFetchMock(async (url, init = {}) => {
    calls.push({ url: String(url), init });
    if (calls.length === 1) return apiSuccess(CREATED, 201);
    if (calls.length === 2) return { ok: true, status: 200 };
    return apiSuccess({ status: "OCR_PENDING" }, 202);
  }, async () => {
    const created = await createCompanyDocument("mate-token", "idem-1", METADATA);
    await uploadCompanyDocumentObject(created.upload, new Blob(["pdf"]));
    await completeCompanyDocumentUpload("mate-token", created.documentId, created.versionId);
  });

  assert.deepEqual(calls.map(({ url }) => new URL(url).pathname), [
    "/api/v1/company-documents",
    "/upload-token",
    "/api/v1/company-documents/document-1/versions/version-1/upload-completions",
  ]);
  assert.equal(new Headers(calls[0].init.headers).get("Authorization"), "Bearer mate-token");
  assert.equal(new Headers(calls[1].init.headers).get("Authorization"), null);
  assert.equal(calls[1].init.credentials, "omit");
});

test("reupload creates a replacement version against the current version before object PUT", async () => {
  const calls = [];
  await withFetchMock(async (url, init = {}) => {
    calls.push({ url: String(url), init });
    if (calls.length === 1) return apiSuccess({ ...CREATED, versionId: "version-2", versionNumber: 2 }, 201);
    if (calls.length === 2) return { ok: true, status: 200 };
    return apiSuccess({ status: "OCR_PENDING" }, 202);
  }, async () => {
    const created = await createCompanyDocumentVersion("mate-token", "idem-2", "document-1", {
      replacesVersionId: "version-1",
      originalFilename: METADATA.originalFilename,
      contentType: METADATA.contentType,
      sizeBytes: METADATA.sizeBytes,
      sha256: METADATA.sha256,
    });
    await uploadCompanyDocumentObject(created.upload, new Blob(["pdf"]));
    await completeCompanyDocumentUpload("mate-token", created.documentId, created.versionId);
  });

  assert.equal(new URL(calls[0].url).pathname, "/api/v1/company-documents/document-1/versions");
  assert.deepEqual(JSON.parse(calls[0].init.body), {
    replacesVersionId: "version-1",
    originalFilename: "certificate.pdf",
    contentType: "application/pdf",
    sizeBytes: 3,
    sha256: "a".repeat(64),
  });
  assert.equal(new URL(calls[2].url).pathname, "/api/v1/company-documents/document-1/versions/version-2/upload-completions");
});

test("business-number lifecycle restores the current run and clears it before another number", async () => {
  const calls = [];
  await withFetchMock(async (url, init = {}) => {
    calls.push({ url: String(url), init });
    if (init.method === "DELETE") return apiSuccess(undefined);
    return apiSuccess({ connectionId: "connection-1" });
  }, async () => {
    assert.equal((await getCurrentAccountBusinessConnection("mate-token")).connectionId, "connection-1");
    await clearCurrentAccountBusinessConnection("mate-token");
  });

  assert.deepEqual(calls.map(({ url, init }) => [new URL(url).pathname, init.method ?? "GET"]), [
    ["/api/v1/account-business-connections/current", "GET"],
    ["/api/v1/account-business-connections/current", "DELETE"],
  ]);
});
