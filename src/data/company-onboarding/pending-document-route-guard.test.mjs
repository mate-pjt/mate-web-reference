import assert from "node:assert/strict";
import test from "node:test";

import { saveCompanyDocumentBrowserState } from "./document-session.ts";
import {
  COMPANY_DOCUMENT_RECOVERY_PATH,
  guardCompanyOnboardingRouteEntry,
} from "./pending-document-route-guard.ts";

class MemoryStorage {
  values = new Map();
  getItem(key) { return this.values.get(key) ?? null; }
  removeItem(key) { this.values.delete(key); }
  setItem(key, value) { this.values.set(key, value); }
}

const ACCOUNT_ID = 17;
const BASE = {
  ownerAccountId: ACCOUNT_ID,
  idempotencyKey: "committed-key",
  metadataDigest: "a".repeat(64),
};

function enter(storage, targetPath) {
  let businessPostCalls = 0;
  let redirectedTo = null;
  const decision = guardCompanyOnboardingRouteEntry({
    accountId: ACCOUNT_ID,
    storage,
    targetPath,
    onAllow: () => { businessPostCalls += 1; },
    onRedirect: (path) => { redirectedTo = path; },
  });
  return { businessPostCalls, decision, redirectedTo };
}

test("pending initial redirects business-number entry before any business POST", () => {
  const storage = new MemoryStorage();
  saveCompanyDocumentBrowserState(storage, { ...BASE, state: "PENDING", kind: "INITIAL" });

  const result = enter(storage, "/auth/company/register/business-number");
  assert.equal(result.decision.kind, "RECOVER_DOCUMENT");
  assert.equal(result.redirectedTo, COMPANY_DOCUMENT_RECOVERY_PATH);
  assert.equal(result.businessPostCalls, 0);
});

test("pending replacement also blocks the registration method route", () => {
  const storage = new MemoryStorage();
  saveCompanyDocumentBrowserState(storage, {
    ...BASE,
    state: "PENDING",
    kind: "REPLACEMENT",
    documentId: "document-1",
    replacesVersionId: "version-1",
  });

  const result = enter(storage, "/auth/company/register");
  assert.equal(result.decision.kind, "RECOVER_DOCUMENT");
  assert.equal(result.businessPostCalls, 0);
});

test("resolved or absent state keeps existing navigation available", () => {
  const resolvedStorage = new MemoryStorage();
  saveCompanyDocumentBrowserState(resolvedStorage, {
    ...BASE,
    state: "RESOLVED",
    documentId: "document-1",
    versionId: "version-1",
    versionNumber: 1,
    replacesVersionId: null,
  });

  assert.equal(enter(resolvedStorage, "/auth/company/register/business-number").businessPostCalls, 1);
  assert.equal(enter(new MemoryStorage(), "/auth/company/register").businessPostCalls, 1);
});

test("another account's pending state is cleared instead of redirecting the current account", () => {
  const storage = new MemoryStorage();
  saveCompanyDocumentBrowserState(storage, {
    ...BASE,
    ownerAccountId: ACCOUNT_ID + 1,
    state: "PENDING",
    kind: "INITIAL",
  });

  const result = enter(storage, "/auth/company/register/business-number");
  assert.equal(result.decision.kind, "ALLOW");
  assert.equal(result.businessPostCalls, 1);
  assert.equal(storage.values.size, 0);
});

test("pending state is allowed only inside its document recovery route", () => {
  const storage = new MemoryStorage();
  saveCompanyDocumentBrowserState(storage, { ...BASE, state: "PENDING", kind: "INITIAL" });
  const result = enter(storage, COMPANY_DOCUMENT_RECOVERY_PATH);
  assert.equal(result.decision.kind, "ALLOW");
  assert.equal(result.businessPostCalls, 1);
});
