import assert from "node:assert/strict";
import test from "node:test";

import { takeInvitationTokenFromFragment } from "./fragment-token.ts";

test("takes the raw token from the fragment and removes it from the visible URL immediately", () => {
  const replacements = [];
  const location = {
    hash: "#token=secret%2Bvalue",
    pathname: "/auth/company/invitations",
    search: "?from=mail",
  };
  const history = {
    state: { navigation: 1 },
    replaceState: (...args) => replacements.push(args),
  };

  assert.deepEqual(takeInvitationTokenFromFragment(location, history), {
    kind: "TOKEN",
    token: "secret+value",
  });
  assert.deepEqual(replacements, [[{ navigation: 1 }, "", "/auth/company/invitations?from=mail"]]);
});

test("still strips an empty or unrelated fragment and reports no token", () => {
  const replacements = [];
  const location = { hash: "#screen=invite", pathname: "/auth/company/invitations", search: "" };
  const history = { state: null, replaceState: (...args) => replacements.push(args) };

  assert.deepEqual(takeInvitationTokenFromFragment(location, history), { kind: "MISSING" });
  assert.equal(replacements[0][2], "/auth/company/invitations");
});
