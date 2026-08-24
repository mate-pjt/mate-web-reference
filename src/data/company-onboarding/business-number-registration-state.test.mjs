import assert from "node:assert/strict";
import test from "node:test";

import { resolveBusinessNumberRegistrationView } from "./business-number-registration-state.ts";

test("only current restore failure replaces the input form with a full error panel", () => {
  assert.equal(resolveBusinessNumberRegistrationView({
    hasConnection: false,
    loadingCurrent: false,
    restoreFailed: true,
  }), "RESTORE_ERROR");
  assert.equal(resolveBusinessNumberRegistrationView({
    hasConnection: false,
    loadingCurrent: false,
    restoreFailed: false,
  }), "INPUT");
});

test("loading and a restored connection take precedence over input state", () => {
  assert.equal(resolveBusinessNumberRegistrationView({
    hasConnection: false,
    loadingCurrent: true,
    restoreFailed: true,
  }), "LOADING_CURRENT");
  assert.equal(resolveBusinessNumberRegistrationView({
    hasConnection: true,
    loadingCurrent: false,
    restoreFailed: true,
  }), "CONNECTION");
});
