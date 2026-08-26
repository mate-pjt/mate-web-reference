import assert from "node:assert/strict";
import test from "node:test";

import { resolveBidFilterInteraction } from "./bid-filter-interaction.ts";

test("authenticated personal GET failure keeps public URL filtering enabled", () => {
  assert.deepEqual(resolveBidFilterInteraction({
    sessionStatus: "authenticated",
    personalStatus: "error",
    pendingOperation: null,
  }), {
    inputDisabled: false,
    persistsPersonalFilter: false,
  });
});

test("bootstrap and a committed mutation disable concurrent filter input", () => {
  assert.equal(resolveBidFilterInteraction({
    sessionStatus: "loading",
    personalStatus: "idle",
    pendingOperation: null,
  }).inputDisabled, true);
  assert.equal(resolveBidFilterInteraction({
    sessionStatus: "authenticated",
    personalStatus: "loading",
    pendingOperation: null,
  }).inputDisabled, true);
  assert.equal(resolveBidFilterInteraction({
    sessionStatus: "authenticated",
    personalStatus: "ready",
    pendingOperation: "save",
  }).inputDisabled, true);
});
