import assert from "node:assert/strict";
import test from "node:test";

import { readOAuthFlowId, resolvePostAuthPath, sanitizeLocalNextPath } from "./auth-redirect.ts";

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


test("only a single canonical flow ID can select a login or signup attempt", () => {
  const flow = "abcdef12-3456-4789-8abc-def012345678";
  assert.equal(readOAuthFlowId(flow), flow);
  for (const value of [undefined, "", [flow], [flow, flow], flow.toUpperCase(), "1-2-3-4-5", ` ${flow}`]) {
    assert.equal(readOAuthFlowId(value), undefined);
  }
});
