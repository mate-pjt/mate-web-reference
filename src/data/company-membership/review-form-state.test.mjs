import assert from "node:assert/strict";
import test from "node:test";

import {
  buildMembershipApprovalCommand,
  buildMembershipRejectionCommand,
  initialMembershipApprovalDraft,
} from "./review-form-state.ts";

const definitions = {
  catalogVersion: "v1",
  categories: [{
    code: "TEAM",
    name: "직원 관리",
    permissions: [
      { code: "VIEW", name: "조회", description: "조회" },
      { code: "REVIEW", name: "검토", description: "검토" },
      { code: "MANAGE", name: "관리", description: "관리" },
      { code: "EXTRA", name: "추가", description: "추가" },
    ],
  }],
  presets: [
    { role: "VIEWER", permissionCodes: ["VIEW"] },
    { role: "AGENT", permissionCodes: ["VIEW", "REVIEW"] },
    { role: "ADMIN", permissionCodes: ["VIEW", "REVIEW", "MANAGE"] },
  ],
};

test("normal application stays normal and keeps its requested position with VIEWER minimum", () => {
  const request = reviewRequest({ requestedRepresentative: false, requestedPositionId: 8, requestedPositionName: "사원" });
  const draft = initialMembershipApprovalDraft(request);
  assert.deepEqual(draft.position, { kind: "EXISTING", positionId: 8 });
  assert.deepEqual(buildMembershipApprovalCommand(request, definitions, draft), {
    expectedVersion: 3,
    representative: false,
    positionId: 8,
    preset: "VIEWER",
    extraPermissionCodes: [],
  });
  assert.equal(buildMembershipApprovalCommand(request, definitions, { ...draft, representative: true }), null);
});

test("representative approval strips position and permissions while conversion to normal requires representative authority", () => {
  const request = reviewRequest({
    requestedRepresentative: true,
    capabilities: capabilities({ canApproveRepresentative: true }),
  });
  const draft = initialMembershipApprovalDraft(request);
  assert.deepEqual(buildMembershipApprovalCommand(request, definitions, draft), {
    expectedVersion: 3,
    representative: true,
    extraPermissionCodes: [],
  });

  const converted = {
    ...draft,
    representative: false,
    position: { kind: "NEW", name: " 부장 " },
    preset: "AGENT",
    extraPermissionCodes: new Set(["EXTRA"]),
  };
  assert.deepEqual(buildMembershipApprovalCommand(request, definitions, converted), {
    expectedVersion: 3,
    representative: false,
    positionName: "부장",
    preset: "AGENT",
    extraPermissionCodes: ["EXTRA"],
  });

  const forbidden = { ...request, capabilities: capabilities({ canApproveRepresentative: false }) };
  assert.equal(buildMembershipApprovalCommand(forbidden, definitions, converted), null);
});

test("position and permission capabilities only allow their own approved edits", () => {
  const request = reviewRequest({
    requestedPositionId: 8,
    requestedPositionName: "사원",
    capabilities: capabilities({ canEditPosition: false, canManagePermissions: false }),
  });
  const initial = initialMembershipApprovalDraft(request);
  assert.ok(buildMembershipApprovalCommand(request, definitions, initial));
  assert.equal(buildMembershipApprovalCommand(request, definitions, {
    ...initial,
    position: { kind: "EXISTING", positionId: 9 },
  }), null);
  assert.equal(buildMembershipApprovalCommand(request, definitions, { ...initial, preset: "AGENT" }), null);
  assert.equal(buildMembershipApprovalCommand(request, definitions, {
    ...initial,
    extraPermissionCodes: new Set(["EXTRA"]),
  }), null);
});

test("rejection requires a trimmed reason no longer than 300 characters", () => {
  assert.deepEqual(buildMembershipRejectionCommand(3, "  회사 확인이 필요합니다.  "), {
    expectedVersion: 3,
    reason: "회사 확인이 필요합니다.",
  });
  assert.equal(buildMembershipRejectionCommand(3, "   "), null);
  assert.equal(buildMembershipRejectionCommand(3, "가".repeat(301)), null);
});

function capabilities(overrides = {}) {
  return {
    canReview: true,
    canEditPosition: true,
    canManagePermissions: true,
    canApproveRepresentative: false,
    ...overrides,
  };
}

function reviewRequest(overrides = {}) {
  return {
    requestId: 101,
    accountId: 42,
    accountName: "홍길동",
    googleVerifiedEmail: "hong@example.com",
    companyId: 77,
    requestedRepresentative: false,
    requestedPositionId: null,
    requestedPositionName: null,
    proposedPositionName: null,
    message: null,
    status: "PENDING",
    version: 3,
    rejectionReason: null,
    appliedRepresentative: null,
    appliedPositionId: null,
    appliedPositionName: null,
    appliedMembershipId: null,
    appliedRole: null,
    appliedPermissions: [],
    capabilities: capabilities(),
    createdAt: "2026-08-26T10:00:00+09:00",
    updatedAt: "2026-08-26T10:00:00+09:00",
    completedAt: null,
    ...overrides,
  };
}
