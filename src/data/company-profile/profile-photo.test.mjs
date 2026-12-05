import assert from "node:assert/strict";
import test from "node:test";

import { ProfilePhotoError, profilePhotoErrorMessage, profilePhotoFileError, uploadCompanyProfilePhoto } from "./profile-photo.ts";

const BASIC = { companyId: 77, companyName: "합성 회사", profilePhotoUrl: "https://objects.example.test/photo?signature=synthetic" };
const SESSION = {
  uploadId: "40000000-0000-0000-0000-000000000281",
  upload: { method: "PUT", url: "https://objects.example.test/upload-token", headers: { "Content-Type": "image/png", "x-amz-checksum-sha256": "checksum" }, expiresAt: "2026-12-05T10:10:00+09:00" },
};

function apiSuccess(data) {
  return Response.json({ isSuccess: true, data });
}

function apiFailure(status, code) {
  return Response.json({ isSuccess: false, code, message: "합성 오류" }, { status });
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

const png = () => new File([new Uint8Array([137, 80, 78, 71])], "logo.png", { type: "image/png" });

test("JPG·PNG, 5MB 이하만 받는다", () => {
  assert.equal(profilePhotoFileError({ type: "image/png", size: 5 * 1024 * 1024 }), null);
  assert.equal(profilePhotoFileError({ type: "image/jpeg", size: 1 }), null);
  assert.equal(profilePhotoFileError({ type: "image/gif", size: 10 }), "JPG 또는 PNG 파일만 올릴 수 있어요.");
  assert.equal(profilePhotoFileError({ type: "image/png", size: 5 * 1024 * 1024 + 1 }), "5MB 이하 파일만 올릴 수 있어요.");
  assert.equal(profilePhotoFileError({ type: "image/png", size: 0 }), "빈 파일은 올릴 수 없어요.");
});

test("업로드 세션 → 저장소 PUT → 확정 순서로 보내고 확정 응답의 기본 정보를 돌려준다", async () => {
  const calls = [];
  let result;
  await withFetchMock(async (url, init = {}) => {
    calls.push({ url: String(url), init });
    if (calls.length === 1) return apiSuccess(SESSION);
    if (calls.length === 2) return new Response(null, { status: 200 });
    return apiSuccess(BASIC);
  }, async () => {
    result = await uploadCompanyProfilePhoto("mate-token", 77, png());
  });

  assert.deepEqual(calls.map(({ url, init }) => `${init.method} ${new URL(url).pathname}`), [
    "POST /api/v1/companies/77/profile-photo/upload-sessions",
    "PUT /upload-token",
    "PUT /api/v1/companies/77/profile-photo",
  ]);
  const session = JSON.parse(calls[0].init.body);
  assert.equal(session.contentType, "image/png");
  assert.equal(session.sizeBytes, 4);
  assert.match(session.sha256, /^[0-9a-f]{64}$/);
  assert.deepEqual(calls[1].init.headers, SESSION.upload.headers);
  assert.equal(calls[1].init.credentials, "omit");
  assert.deepEqual(JSON.parse(calls[2].init.body), { uploadId: SESSION.uploadId });
  assert.equal(result.profilePhotoUrl, BASIC.profilePhotoUrl);
});

test("형식이 틀린 파일은 서버를 부르지 않는다", async () => {
  const calls = [];
  await withFetchMock(async url => { calls.push(url); return apiSuccess(SESSION); }, async () => {
    await assert.rejects(uploadCompanyProfilePhoto("mate-token", 77, new File(["x"], "a.gif", { type: "image/gif" })), ProfilePhotoError);
  });
  assert.equal(calls.length, 0);
});

test("저장소 PUT이 실패하면 확정하지 않는다", async () => {
  const calls = [];
  await withFetchMock(async url => {
    calls.push(url);
    return calls.length === 1 ? apiSuccess(SESSION) : new Response(null, { status: 403 });
  }, async () => {
    await assert.rejects(uploadCompanyProfilePhoto("mate-token", 77, png()), error => {
      assert.equal(profilePhotoErrorMessage(error), "사진 파일을 저장소에 올리지 못했어요. 다시 시도해 주세요.");
      return true;
    });
  });
  assert.equal(calls.length, 2);
});

test("서버 오류 코드를 화면 문장으로 바꾼다", async () => {
  for (const [status, code, message] of [
    [413, "COMPANY_PROFILE_PHOTO_TOO_LARGE", "5MB 이하 파일만 올릴 수 있어요."],
    [415, "COMPANY_PROFILE_PHOTO_TYPE_NOT_ALLOWED", "JPG 또는 PNG 파일만 올릴 수 있어요."],
    [422, "COMPANY_PROFILE_PHOTO_UPLOAD_INVALID", "올린 사진을 확인하지 못했어요. 다시 올려 주세요."],
  ]) {
    await withFetchMock(async (url, init = {}) => {
      const path = new URL(String(url)).pathname;
      if (path.endsWith("/upload-sessions")) return apiSuccess(SESSION);
      if (init.method === "PUT" && path === "/upload-token") return new Response(null, { status: 200 });
      return apiFailure(status, code);
    }, async () => {
      await assert.rejects(uploadCompanyProfilePhoto("mate-token", 77, png()), error => profilePhotoErrorMessage(error) === message);
    });
  }
});
