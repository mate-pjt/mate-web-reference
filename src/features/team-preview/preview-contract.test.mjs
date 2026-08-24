import assert from "node:assert/strict";
import test from "node:test";

import {
  permissionCodesForPreset,
  resolvePreviewRole,
} from "./preview-contract.ts";

const presets = [
  { role: "VIEWER", permissionCodes: ["VIEW"] },
  { role: "AGENT", permissionCodes: ["VIEW", "EDIT"] },
  { role: "ADMIN", permissionCodes: ["VIEW", "EDIT", "MANAGE"] },
];

test("display role follows the permission threshold instead of a stored role", () => {
  assert.equal(resolvePreviewRole(new Set(["VIEW"]), presets), "VIEWER");
  assert.equal(resolvePreviewRole(new Set(["VIEW", "EDIT"]), presets), "AGENT");
  assert.equal(resolvePreviewRole(new Set(["VIEW", "EDIT", "MANAGE"]), presets), "ADMIN");
});

test("extra permission does not promote a viewer before all agent minimums exist", () => {
  assert.equal(resolvePreviewRole(new Set(["VIEW", "MANAGE"]), presets), "VIEWER");
});

test("preset permissions come only from the Backend definition shape", () => {
  assert.deepEqual(permissionCodesForPreset(presets, "AGENT"), ["VIEW", "EDIT"]);
  assert.deepEqual(permissionCodesForPreset([], "ADMIN"), []);
});
