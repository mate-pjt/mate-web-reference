import assert from "node:assert/strict";
import test from "node:test";
import { compareVersions, decideWebAppVersionNotice, getWebAppVersion } from "./client.ts";

test("버전은 마디별 숫자로 비교하고 빠진 마디는 0으로 본다", () => {
  assert.ok(compareVersions("1.10.0", "1.9.9") > 0);
  assert.equal(compareVersions("1.2", "1.2.0"), 0);
  assert.ok(compareVersions("0.9", "1") < 0);
  assert.equal(compareVersions("v1.2.0", "1.2.0"), null);
  assert.equal(compareVersions("1.2.0.1", "1.2.0"), null);
});

test("최소 지원 버전보다 낮으면 막고, 최신보다만 낮으면 안내 띠를 보여 준다", () => {
  assert.equal(decideWebAppVersionNotice("1.0.0", { latestVersion: "1.2.0", minimumVersion: "1.1.0" }), "blocked");
  assert.equal(decideWebAppVersionNotice("1.1.0", { latestVersion: "1.2.0", minimumVersion: "1.1.0" }), "update-available");
  assert.equal(decideWebAppVersionNotice("1.2.0", { latestVersion: "1.2.0", minimumVersion: "1.1.0" }), "none");
  assert.equal(decideWebAppVersionNotice("2.0.0", { latestVersion: "1.2.0", minimumVersion: null }), "none");
});

test("값이 없거나 읽을 수 없으면 아무것도 보여 주지 않는다", () => {
  assert.equal(decideWebAppVersionNotice("1.0.0", { latestVersion: null, minimumVersion: null }), "none");
  assert.equal(decideWebAppVersionNotice(undefined, { latestVersion: "9.0.0", minimumVersion: "9.0.0" }), "none");
  assert.equal(decideWebAppVersionNotice("", { latestVersion: "9.0.0", minimumVersion: "9.0.0" }), "none");
  assert.equal(decideWebAppVersionNotice("dev", { latestVersion: "9.0.0", minimumVersion: "9.0.0" }), "none");
  assert.equal(decideWebAppVersionNotice("1.0.0", { latestVersion: "abc", minimumVersion: "x" }), "none");
});

test("로그인 없이 공개 경로를 읽고 문자열이 아닌 값은 미설정으로 본다", async () => {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: new URL(url), init });
    return { ok: true, status: 200, json: async () => ({ isSuccess: true, data: { latestVersion: "1.2.0", minimumVersion: 1 } }) };
  };
  try {
    assert.deepEqual(await getWebAppVersion(), { latestVersion: "1.2.0", minimumVersion: null });
    assert.equal(calls[0].url.pathname, "/api/v1/app-versions/web");
    assert.equal(calls[0].init.cache, "no-store");
    assert.equal(calls[0].init.headers.Authorization, undefined);
    globalThis.fetch = async () => ({ ok: false, status: 500, json: async () => ({ isSuccess: false, code: "COMMON500" }) });
    await assert.rejects(() => getWebAppVersion(), /COMMON500/);
  } finally { globalThis.fetch = original; }
});
