import assert from "node:assert/strict";
import test from "node:test";
import { getCurrentAgreementTerm } from "./client.ts";

const terms = [
  { code: "PRIVACY_POLICY", version: "v1", title: "개인정보 처리방침", content: "처리방침 첫 줄\n\n둘째 줄" },
  { code: "TERMS_OF_SERVICE", version: "v2", title: "서비스 이용약관", content: null },
];
const ok = data => Response.json({ isSuccess: true, data });

test("로그인 정보 없이 공개 약관 목록을 읽고 요청한 코드의 약관만 돌려준다", async t => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => { calls.push({ url: new URL(url), options }); return ok(terms); });
  assert.deepEqual(await getCurrentAgreementTerm("PRIVACY_POLICY"), terms[0]);
  assert.deepEqual(await getCurrentAgreementTerm("TERMS_OF_SERVICE"), terms[1]);
  assert.equal(calls[0].url.pathname, "/api/v1/agreement-terms");
  assert.equal(calls[0].url.search, "");
  assert.equal(calls[0].options.credentials, "omit");
  assert.equal(calls[0].options.cache, "no-store");
  assert.equal(new Headers(calls[0].options.headers).has("Authorization"), false);
});

test("거절된 응답과 필요한 약관이 빠진 응답은 오류로 알린다", async t => {
  const responses = [
    Response.json({ isSuccess: false, code: "AUTHENTICATION_REQUIRED" }, { status: 401 }),
    new Response("<html>502</html>", { status: 502 }),
    ok([terms[0]]),
  ];
  t.mock.method(globalThis, "fetch", async () => responses.shift());
  await assert.rejects(getCurrentAgreementTerm("TERMS_OF_SERVICE"), /AUTHENTICATION_REQUIRED/);
  await assert.rejects(getCurrentAgreementTerm("TERMS_OF_SERVICE"), /AGREEMENT_TERMS_HTTP_502/);
  await assert.rejects(getCurrentAgreementTerm("TERMS_OF_SERVICE"), /AGREEMENT_TERM_MISSING/);
});
