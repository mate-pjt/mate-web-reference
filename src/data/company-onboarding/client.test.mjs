import assert from "node:assert/strict";
import test from "node:test";

import {
  clearAccountBusinessConnection,
  completeCompanyDocumentUpload,
  createCompanyDocument,
  createCompanyDocumentVersion,
  getCurrentAccountBusinessConnection,
  registerUnverifiedCompany,
  registerVerifiedCompany,
  searchIndustries,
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
  return Response.json(data === undefined ? { isSuccess: true } : { isSuccess: true, data }, { status });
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

test("현재 연결을 복원하고 복원한 연결 ID로만 삭제한다", async () => {
  const calls = [];
  await withFetchMock(async (url, init = {}) => {
    calls.push({ url: String(url), init });
    if (init.method === "DELETE") return apiSuccess(undefined);
    return apiSuccess({ connectionId: "connection-1" });
  }, async () => {
    const current = await getCurrentAccountBusinessConnection("mate-token");
    await clearAccountBusinessConnection("mate-token", current.connectionId);
  });

  assert.deepEqual(calls.map(({ url, init }) => [new URL(url).pathname, init.method ?? "GET"]), [
    ["/api/v1/account-business-connections/current", "GET"],
    ["/api/v1/account-business-connections/connection-1", "DELETE"],
  ]);
});

test("unverified registration sends only the connection and user choices with idempotency", async () => {
  const calls = [];
  await withFetchMock(async (url, init = {}) => {
    calls.push({ url: String(url), init });
    return apiSuccess({
      companyId: 7,
      membershipId: 8,
      role: "ADMIN",
      verificationStatus: "UNVERIFIED",
    }, 201);
  }, async () => {
    await registerUnverifiedCompany("mate-token", "unverified-idem", {
      connectionId: "connection-1",
      preferredBidNoticeAmountRange: "ANY",
      representative: false,
      positionName: "이사",
    });
  });

  assert.equal(new URL(calls[0].url).pathname, "/api/v1/unverified-company-registrations");
  assert.equal(new Headers(calls[0].init.headers).get("Idempotency-Key"), "unverified-idem");
  assert.deepEqual(JSON.parse(calls[0].init.body), {
    connectionId: "connection-1",
    preferredBidNoticeAmountRange: "ANY",
    representative: false,
    positionName: "이사",
  });
  assert.doesNotMatch(calls[0].init.body, /companyName|telephoneNumber|baseAddress/);
});

test("industry search encodes the public query and preserves the authenticated request", async () => {
  const calls = [];
  await withFetchMock(async (url, init = {}) => {
    calls.push({ url: String(url), init });
    return apiSuccess({
      items: [{
        industryId: 8,
        code: "42121",
        name: "건축공사업",
        classificationCode: "42",
        classificationName: "종합 건설업",
        categoryCodes: ["CONSTRUCTION"],
      }],
      totalCount: 1,
    });
  }, async () => {
    const result = await searchIndustries("mate-token", "건축 공사");
    assert.equal(result.items[0].code, "42121");
    assert.equal(result.items[0].industryId, 8);
  });

  const url = new URL(calls[0].url);
  assert.equal(url.pathname, "/api/v1/industries");
  assert.equal(url.searchParams.get("keyword"), "건축 공사");
  assert.equal(new Headers(calls[0].init.headers).get("Authorization"), "Bearer mate-token");
});

test("숫자 검색은 업종 목록에서 앞자리 0을 지킨 코드와 숫자가 든 이름만 남긴다", async () => {
  const catalog = [
    { industryId: 1, code: "0037", name: "실내건축공사업" },
    { industryId: 2, code: "4998", name: "철강구조물공사업" },
    { industryId: 3, code: "0370", name: "검증업종" },
    { industryId: 4, code: "4991", name: "검증업종0037" },
  ];
  await withFetchMock(async url => {
    const keyword = new URL(url).searchParams.get("keyword");
    const items = catalog.filter(item => item.name.includes(keyword));
    return apiSuccess({ items, totalCount: items.length });
  }, async () => {
    assert.deepEqual(await searchIndustries("mate-token", "4998"), { items: [catalog[1]], totalCount: 1 });
    assert.deepEqual(await searchIndustries("mate-token", "0037"), { items: [catalog[0], catalog[3]], totalCount: 2 });
    assert.deepEqual(await searchIndustries("mate-token", "0000"), { items: [], totalCount: 0 });
  });
});

test("verified registration keeps the proposal contract and adds registration choices", async () => {
  const calls = [];
  await withFetchMock(async (url, init = {}) => {
    calls.push({ url: String(url), init });
    return apiSuccess({
      companyId: 7,
      membershipId: 8,
      role: "ADMIN",
      documentStatus: "VERIFIED",
      verificationStatus: "VERIFIED",
      registrationMode: "CONVERTED",
    }, 201);
  }, async () => {
    await registerVerifiedCompany("mate-token", "verified-idem", {
      proposalId: "proposal-1",
      documentId: "document-1",
      versionId: "version-1",
      revision: 3,
      primaryIndustryCode: "42",
      preferredBidNoticeAmountRange: "BELOW_100_MILLION",
      representative: true,
    });
  });

  assert.equal(new URL(calls[0].url).pathname, "/api/v1/company-registrations");
  assert.equal(new Headers(calls[0].init.headers).get("Idempotency-Key"), "verified-idem");
  assert.deepEqual(JSON.parse(calls[0].init.body), {
    proposalId: "proposal-1",
    documentId: "document-1",
    versionId: "version-1",
    revision: 3,
    primaryIndustryCode: "42",
    preferredBidNoticeAmountRange: "BELOW_100_MILLION",
    representative: true,
  });
  assert.doesNotMatch(calls[0].init.body, /companyName|baseAddress|detailAddress/);
});

test("business-number correction is sent independently from same-number conflict choice", async () => {
  const calls = [];
  await withFetchMock(async (url, init = {}) => {
    calls.push({ url: String(url), init });
    return apiSuccess({
      companyId: 7,
      membershipId: 8,
      role: "ADMIN",
      documentStatus: "VERIFIED",
      verificationStatus: "VERIFIED",
      registrationMode: "CONVERTED",
    }, 201);
  }, async () => {
    await registerVerifiedCompany("mate-token", "correction-idem", {
      proposalId: "proposal-1",
      documentId: "document-1",
      versionId: "version-1",
      revision: 3,
      primaryIndustryCode: "42",
      preferredBidNoticeAmountRange: "BELOW_100_MILLION",
      representative: true,
      businessNumberCorrectionChoice: "CORRECT_CURRENT_UNVERIFIED",
    });
  });

  const body = JSON.parse(calls[0].init.body);
  assert.equal(body.businessNumberCorrectionChoice, "CORRECT_CURRENT_UNVERIFIED");
  assert.equal("conflictChoice" in body, false);
});
