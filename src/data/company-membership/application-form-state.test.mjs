import assert from "node:assert/strict";
import test from "node:test";

import {
  buildCompanyMembershipRequest,
  normalizeCompanySearchQuery,
} from "./application-form-state.ts";

test("company search accepts a 2+ character name or a normalized 10 digit business number", () => {
  assert.deepEqual(normalizeCompanySearchQuery("  파인엠이에스  "), {
    valid: true,
    query: "파인엠이에스",
  });
  assert.deepEqual(normalizeCompanySearchQuery("305-81-78663"), {
    valid: true,
    query: "3058178663",
  });
  assert.deepEqual(normalizeCompanySearchQuery(""), { valid: false, reason: "REQUIRED" });
  assert.deepEqual(normalizeCompanySearchQuery("파"), { valid: false, reason: "FORMAT" });
  assert.deepEqual(normalizeCompanySearchQuery("305-81"), { valid: false, reason: "FORMAT" });
});

test("representative request drops position while normal request requires exactly one position source", () => {
  assert.deepEqual(buildCompanyMembershipRequest({
    companyId: 77,
    representative: true,
    position: { kind: "PROPOSED", name: "섞이면 안 되는 직급" },
    message: "  공동 대표입니다.  ",
  }), {
    companyId: 77,
    representative: true,
    message: "공동 대표입니다.",
  });

  assert.deepEqual(buildCompanyMembershipRequest({
    companyId: 77,
    representative: false,
    position: { kind: "EXISTING", positionId: 8 },
    message: "",
  }), {
    companyId: 77,
    representative: false,
    positionId: 8,
    message: undefined,
  });

  assert.deepEqual(buildCompanyMembershipRequest({
    companyId: 77,
    representative: false,
    position: { kind: "PROPOSED", name: "  안전관리자  " },
    message: "합류를 신청합니다.",
  }), {
    companyId: 77,
    representative: false,
    proposedPositionName: "안전관리자",
    message: "합류를 신청합니다.",
  });

  assert.equal(buildCompanyMembershipRequest({
    companyId: 77,
    representative: false,
    position: { kind: "NONE" },
    message: "",
  }), null);
});

test("application command rejects an unselected representative state and an oversized message", () => {
  assert.equal(buildCompanyMembershipRequest({
    companyId: 77,
    representative: null,
    position: { kind: "NONE" },
    message: "",
  }), null);
  assert.equal(buildCompanyMembershipRequest({
    companyId: 77,
    representative: true,
    position: { kind: "NONE" },
    message: "가".repeat(501),
  }), null);
});
