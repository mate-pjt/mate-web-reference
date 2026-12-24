import assert from "node:assert/strict";
import test from "node:test";

import { CompanyDocumentRequestRejectedError, companyDocumentFilename, openCompanyDocumentUploadSession } from "./document-upload-execution.ts";
import { loadCompanyDocumentBrowserState, loadCompanyDocumentReviewId, saveCompanyDocumentBrowserState } from "./document-session.ts";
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

const RESOLVED = {
  state: "RESOLVED", ownerAccountId: ACCOUNT_ID, documentId: "document-1", versionId: "version-1", versionNumber: 1,
  idempotencyKey: "initial-key", replacesVersionId: null, metadataDigest: DIGEST,
};
const pendingInitial = { state: "PENDING", kind: "INITIAL", ownerAccountId: ACCOUNT_ID, idempotencyKey: "lost-key", metadataDigest: DIGEST };
const pendingReplacement = { ...pendingInitial, kind: "REPLACEMENT", documentId: "document-1", replacesVersionId: "version-1" };

/** 저장된 상태에서 문서 생성 요청을 보내고 서버 응답(상태 코드 또는 연결 끊김) 뒤에 남은 상태를 돌려준다. */
async function requestDocument(t, saved, failure) {
  const storage = new MemoryStorage();
  if (saved) saveCompanyDocumentBrowserState(storage, saved);
  t.mock.method(globalThis, "fetch", async () => {
    if (failure === "network") throw new TypeError("network");
    if (failure instanceof Response) return failure;
    return Response.json({ isSuccess: false, code: "FAILED" }, { status: failure });
  });
  const states = [];
  const error = await openCompanyDocumentUploadSession({
    accessToken: "mate-token",
    metadata: METADATA,
    onStateChange: (state) => states.push(state),
    plan: resolveCompanyDocumentUploadPlan({
      browserState: saved, processing: null, uploadInterrupted: saved?.state === "PENDING",
      ownerAccountId: ACCOUNT_ID, newIdempotencyKey: "new-key", metadataDigest: DIGEST,
    }),
    storage,
  }).then(() => assert.fail("요청이 실패해야 한다"), (cause) => cause);
  return {
    rejected: error instanceof CompanyDocumentRequestRejectedError,
    status: error.status,
    left: loadCompanyDocumentBrowserState(storage, ACCOUNT_ID),
    shown: states.at(-1),
    review: loadCompanyDocumentReviewId(storage, ACCOUNT_ID),
  };
}

test("서버가 새 요청을 확실히 거절하면 대기 상태를 풀고 보내기 전 상태로 돌아간다", async (t) => {
  for (const status of [400, 403, 404, 413, 415, 422, 429]) {
    assert.deepEqual(await requestDocument(t, null, status), { rejected: true, status, left: null, shown: null, review: null }, `새 서류 ${status}`);
  }
  // 이미 있는 서류를 바꾸다 거절되면 다음에도 그 서류의 새 판본으로 올려야 한다.
  assert.deepEqual(await requestDocument(t, RESOLVED, 415), { rejected: true, status: 415, left: RESOLVED, shown: RESOLVED, review: null });
  // 서버 앞단이 본문 없이 거절해도 상태 코드로 알 수 있다.
  for (const body of [null, "<html>413</html>"]) {
    const result = await requestDocument(t, null, new Response(body, { status: 413 }));
    assert.deepEqual([result.rejected, result.status, result.left], [true, 413, null]);
  }
});

test("결과를 알 수 없는 실패와 401, 409는 전과 같이 같은 요청으로 복구한다", async (t) => {
  for (const failure of ["network", 401, 408, 409, 500, 502, 503]) {
    const result = await requestDocument(t, null, failure);
    assert.equal(result.rejected, false, String(failure));
    assert.equal(result.left.state, "PENDING", String(failure));
    assert.equal(result.left.idempotencyKey, "new-key", String(failure));
  }
});

test("결과를 모르던 요청을 다시 보냈을 때는 파일 자체가 거절된 경우에만 대기 상태를 푼다", async (t) => {
  // 처음 요청이 서버에 저장됐을 수 있어, 로그인·권한 오류만으로는 버리지 않는다.
  for (const status of [401, 403, 404, 429]) {
    const result = await requestDocument(t, pendingInitial, status);
    assert.equal(result.rejected, false, String(status));
    assert.deepEqual(result.left, pendingInitial, String(status));
  }
  for (const status of [400, 413, 415, 422]) {
    assert.deepEqual(await requestDocument(t, pendingInitial, status), { rejected: true, status, left: null, shown: null, review: null }, String(status));
  }
  assert.deepEqual(await requestDocument(t, pendingReplacement, 415), { rejected: true, status: 415, left: null, shown: null, review: "document-1" });
});

test("서버가 받는 확장자가 아니면 파일 형식에 맞는 확장자로 바꿔 보낸다", () => {
  for (const [name, type, expected] of [
    ["사업자등록증명.jfif", "image/jpeg", "사업자등록증명.jpg"],
    ["증명.v2.JFIF", "image/jpeg", "증명.v2.jpg"],
    ["증명", "image/png", "증명.png"],
    ["증명.JPEG", "image/jpeg", "증명.JPEG"],
    ["증명.jpg", "image/jpeg", "증명.jpg"],
    ["증명.pdf", "application/pdf", "증명.pdf"],
    ["증명.txt", "text/plain", "증명.txt"],
  ]) assert.equal(companyDocumentFilename({ name, type }), expected);
});

test("서류를 만드는 동안 로그인이 만료되면 서버가 저장했어도 복구할 요청을 남긴다", async (t) => {
  const { setAuthenticatedFetchSession } = await import("../auth/authenticated-fetch.ts");
  const session = { accessToken: "mate-token", account: { id: ACCOUNT_ID } };
  setAuthenticatedFetchSession(session, async () => session, () => {});
  t.after(() => setAuthenticatedFetchSession(null, async () => session, () => {}));
  const storage = new MemoryStorage();
  t.mock.method(globalThis, "fetch", async () => {
    // 응답을 기다리는 사이 다른 요청이 로그인 만료를 알렸고, 서버는 이 요청을 이미 저장했다.
    setAuthenticatedFetchSession(null, async () => session, () => {});
    return Response.json({ isSuccess: true, data: { documentId: "document-1", versionId: "version-1", versionNumber: 1 } }, { status: 201 });
  });
  await assert.rejects(openCompanyDocumentUploadSession({
    accessToken: "mate-token", metadata: METADATA, onStateChange() {}, storage,
    plan: resolveCompanyDocumentUploadPlan({
      browserState: null, processing: null, uploadInterrupted: false,
      ownerAccountId: ACCOUNT_ID, newIdempotencyKey: "saved-key", metadataDigest: DIGEST,
    }),
  }));
  assert.equal(loadCompanyDocumentBrowserState(storage, ACCOUNT_ID)?.idempotencyKey, "saved-key");
});
