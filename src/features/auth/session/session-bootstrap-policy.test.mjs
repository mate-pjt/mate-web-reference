import assert from "node:assert/strict";
import test from "node:test";

import { shouldBootstrapBrowserSession } from "./session-bootstrap-policy.ts";

test("callback and signup routes skip the ordinary refresh bootstrap", () => {
  assert.equal(shouldBootstrapBrowserSession("/auth/callback"), false);
  assert.equal(shouldBootstrapBrowserSession("/auth/signup"), false);
  assert.equal(shouldBootstrapBrowserSession("/auth"), true);
  assert.equal(shouldBootstrapBrowserSession("/bids"), true);
  assert.equal(shouldBootstrapBrowserSession("/preview"), false);
  assert.equal(shouldBootstrapBrowserSession("/preview/my/team"), false);
  assert.equal(shouldBootstrapBrowserSession("/preview/auth/signup"), false);
  assert.equal(shouldBootstrapBrowserSession("/preview-other"), true);
});
