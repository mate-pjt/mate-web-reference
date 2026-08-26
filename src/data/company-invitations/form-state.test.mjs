import assert from "node:assert/strict";
import test from "node:test";

import {
  buildCreateCompanyInvitationRequest,
  buildUpdateCompanyInvitationRequest,
  emptyCompanyInvitationDraft,
  invitationDraftFromResponse,
} from "./form-state.ts";

const definitions = {
  catalogVersion: "v1",
  categories: [{
    code: "TEAM",
    name: "직원 관리",
    permissions: [
      { code: "TEAM_VIEW", name: "조회", description: "" },
      { code: "TEAM_INVITE", name: "초대", description: "" },
      { code: "TEAM_MANAGE", name: "관리", description: "" },
    ],
  }],
  presets: [
    { role: "VIEWER", permissionCodes: ["TEAM_VIEW"] },
    { role: "AGENT", permissionCodes: ["TEAM_VIEW", "TEAM_INVITE"] },
    { role: "ADMIN", permissionCodes: ["TEAM_VIEW", "TEAM_INVITE", "TEAM_MANAGE"] },
  ],
};

test("normal invitation requires one position source and sends normalized permissions", () => {
  const command = buildCreateCompanyInvitationRequest({
    ...emptyCompanyInvitationDraft(),
    email: " member@example.com ",
    displayName: " 홍길동 ",
    position: { kind: "NEW", name: " 대리 " },
    preset: "AGENT",
    extraPermissionCodes: new Set(["TEAM_VIEW", "TEAM_MANAGE"]),
    message: " 함께해 주세요. ",
  }, definitions);

  assert.deepEqual(command, {
    email: "member@example.com",
    inviteeDisplayName: "홍길동",
    representative: false,
    proposedPositionName: "대리",
    preset: "AGENT",
    extraPermissionCodes: ["TEAM_MANAGE"],
    message: "함께해 주세요.",
  });
  assert.equal(buildCreateCompanyInvitationRequest({
    ...emptyCompanyInvitationDraft(),
    email: "member@example.com",
    displayName: "홍길동",
  }, definitions), null);
});

test("representative invitation discards position and permissions instead of sending stale UI values", () => {
  const command = buildCreateCompanyInvitationRequest({
    ...emptyCompanyInvitationDraft(),
    email: "owner@example.com",
    displayName: "대표자",
    representative: true,
    position: { kind: "EXISTING", positionId: 77 },
    preset: "VIEWER",
    extraPermissionCodes: new Set(["TEAM_MANAGE"]),
  }, definitions);

  assert.deepEqual(command, {
    email: "owner@example.com",
    inviteeDisplayName: "대표자",
    representative: true,
    extraPermissionCodes: [],
    message: undefined,
  });
});

test("edit command never contains email and carries the current version", () => {
  const invitation = {
    invitationId: 31,
    invitedEmail: "fixed@example.com",
    inviteeDisplayName: "초대 대상",
    registeredAccount: false,
    representative: false,
    position: { positionId: 8, name: "사원" },
    role: "AGENT",
    permissions: ["TEAM_VIEW", "TEAM_INVITE", "TEAM_MANAGE"],
    message: null,
  };
  const draft = invitationDraftFromResponse(invitation, definitions);
  const command = buildUpdateCompanyInvitationRequest(draft, definitions, 4);

  assert.equal("email" in command, false);
  assert.deepEqual(command, {
    expectedVersion: 4,
    inviteeDisplayName: "초대 대상",
    representative: false,
    positionId: 8,
    preset: "AGENT",
    extraPermissionCodes: ["TEAM_MANAGE"],
    message: undefined,
  });
  assert.equal(buildUpdateCompanyInvitationRequest(draft, definitions, 0), null);
});

test("invalid email and oversized message are rejected before the API call", () => {
  const base = {
    ...emptyCompanyInvitationDraft(),
    email: "not-an-email",
    displayName: "초대 대상",
    position: { kind: "NEW", name: "사원" },
  };
  assert.equal(buildCreateCompanyInvitationRequest(base, definitions), null);
  assert.equal(buildCreateCompanyInvitationRequest({
    ...base,
    email: "member@example.com",
    message: "가".repeat(501),
  }, definitions), null);
});
