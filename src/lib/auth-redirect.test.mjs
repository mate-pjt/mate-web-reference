import assert from "node:assert/strict";
import test from "node:test";

import { resolvePostAuthPath, sanitizeLocalNextPath } from "./auth-redirect.ts";

test("keeps an internal path with query and hash", () => {
  assert.equal(
    sanitizeLocalNextPath("/bids?view=recommended&page=2#results"),
    "/bids?view=recommended&page=2#results",
  );
});

test("falls back for missing or external redirect targets", () => {
  assert.equal(sanitizeLocalNextPath(), "/bids");
  assert.equal(sanitizeLocalNextPath("https://evil.example/bids"), "/bids");
  assert.equal(sanitizeLocalNextPath("//evil.example/bids"), "/bids");
});

test("falls back for backslash and control character targets", () => {
  assert.equal(sanitizeLocalNextPath("/\\evil.example"), "/bids");
  assert.equal(sanitizeLocalNextPath("/bids\u0000?view=recommended"), "/bids");
});

test("post-auth navigation permits only the fixed invitation handoff among auth routes", () => {
  assert.equal(resolvePostAuthPath("/auth/company/invitations"), "/auth/company/invitations");
  assert.equal(resolvePostAuthPath("/auth/company/invitations?token=secret"), "/bids");
  assert.equal(resolvePostAuthPath("/auth/signup"), "/bids");
  assert.equal(resolvePostAuthPath("/bids?page=2"), "/bids?page=2");
});
