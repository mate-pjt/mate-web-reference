import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test, { after, before } from "node:test";
import { fileURLToPath } from "node:url";

import { createServer } from "vite";

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

let vite;
let CompanyOnboardingApiError;
let getCompanyRegistrationErrorMessage;

before(async () => {
  vite = await createServer({
    root: PROJECT_ROOT,
    appType: "custom",
    logLevel: "silent",
    resolve: { alias: { "@": path.join(PROJECT_ROOT, "src") } },
    server: { middlewareMode: true },
  });
  ({ CompanyOnboardingApiError } = await vite.ssrLoadModule(
    "/src/data/company-onboarding/client.ts",
  ));
  ({ getCompanyRegistrationErrorMessage } = await vite.ssrLoadModule(
    "/src/features/company-onboarding/company-registration-error-message.ts",
  ));
});

after(async () => {
  await vite?.close();
});

const expectedMessages = new Map([
  [
    "COMPANY_REGISTRATION_CHOICES_MUTUALLY_EXCLUSIVE",
    /한 가지 방식만 다시 선택/,
  ],
  [
    "COMPANY_REGISTRATION_BUSINESS_NUMBER_CORRECTION_CHOICE_REQUIRED",
    /바로잡을지 먼저 확인/,
  ],
  [
    "COMPANY_REGISTRATION_BUSINESS_NUMBER_CORRECTION_CHOICE_NOT_ALLOWED",
    /이전 단계에서 회사 정보를 다시 확인/,
  ],
  [
    "COMPANY_REGISTRATION_BUSINESS_NUMBER_CORRECTION_CONFLICT",
    /최신 상태를 다시 확인/,
  ],
  [
    "CM005",
    /회사 관리자에게 권한을 요청/,
  ],
]);

test("each Backend correction and permission code gives a distinct next action", () => {
  const messages = [];
  for (const [code, expected] of expectedMessages) {
    const status = code === "CM005" ? 403 : 409;
    const message = getCompanyRegistrationErrorMessage(
      new CompanyOnboardingApiError(status, code),
    );
    assert.match(message, expected);
    messages.push(message);
  }
  assert.equal(new Set(messages).size, expectedMessages.size);
});

test("기존 회사와 합친 업종 수가 초과된 경우에만 추가 업종을 줄이도록 안내한다", () => {
  const code = "COMPANY_REGISTRATION_INDUSTRY_LIMIT_EXCEEDED";
  assert.equal(
    getCompanyRegistrationErrorMessage(new CompanyOnboardingApiError(400, code)),
    "기존 업종을 포함해 100개까지 등록할 수 있어요. 이전 단계에서 새로 추가한 업종을 줄여 주세요.",
  );
  assert.equal(
    getCompanyRegistrationErrorMessage(new CompanyOnboardingApiError(400, "C001")),
    "회사를 등록하지 못했어요. 잠시 후 다시 시도해 주세요.",
  );
});

test("existing generic HTTP fallbacks remain available", () => {
  assert.match(
    getCompanyRegistrationErrorMessage(new CompanyOnboardingApiError(403, "OTHER_FORBIDDEN")),
    /인증할 권한/,
  );
  assert.match(
    getCompanyRegistrationErrorMessage(new CompanyOnboardingApiError(409, "OTHER_CONFLICT")),
    /최신 상태/,
  );
  assert.match(
    getCompanyRegistrationErrorMessage(new CompanyOnboardingApiError(422, "OTHER_INVALID")),
    /오래됐거나/,
  );
});

test("already verified registration errors move both document handlers to the join state", async () => {
  const source = await readFile(
    new URL("./company-document-registration-client.tsx", import.meta.url),
    "utf8",
  );

  assert.equal(source.match(/caught\.code === "COMPANY_ALREADY_VERIFIED"/g)?.length, 2);
  assert.equal(source.match(/setPhase\("already-verified"\)/g)?.length, 2);
});

test("등록 요청에 함께 보낸 직접 입력 값이 거절되면 회사를 등록하지 않았다고 안내한다", () => {
  for (const [status, code, expected] of [
    [404, "COMPANY_PROFILE_MANUAL_INDUSTRY_NOT_FOUND", /업종을 찾지 못해 회사를 등록하지 않았어요/],
    [400, "COMPANY_PROFILE_MANUAL_INVALID_CAPABILITY", /시공능력평가 값이 올바르지 않아/],
    [400, "COMPANY_PROFILE_MANUAL_INVALID_CERTIFICATION", /인증 값이 올바르지 않아/],
    [409, "COMPANY_PROFILE_MANUAL_CAPABILITY_DUPLICATE", /이미 있어 회사를 등록하지 않았어요/],
  ]) {
    assert.match(getCompanyRegistrationErrorMessage(new CompanyOnboardingApiError(status, code)), expected);
  }
});
