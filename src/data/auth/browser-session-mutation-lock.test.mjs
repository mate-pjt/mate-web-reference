import assert from "node:assert/strict";
import test from "node:test";

import {
  BROWSER_SESSION_MUTATION_LOCK_NAME,
  withBrowserSessionMutationLock,
} from "./browser-session-mutation-lock.ts";

class ExclusiveLockManager {
  #queue = Promise.resolve();
  requests = [];

  request(name, options, callback) {
    this.requests.push({ name, mode: options.mode });
    const result = this.#queue.then(callback, callback);
    this.#queue = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }
}

function deferred() {
  let resolve;
  const promise = new Promise((complete) => {
    resolve = complete;
  });
  return { promise, resolve };
}

async function verifySerialized(runLocked) {
  const firstGate = deferred();
  const events = [];
  let active = 0;
  let maxConcurrency = 0;

  const first = runLocked(async () => {
    active += 1;
    maxConcurrency = Math.max(maxConcurrency, active);
    events.push("first:start");
    await firstGate.promise;
    events.push("first:end");
    active -= 1;
  });

  await Promise.resolve();

  const second = runLocked(async () => {
    active += 1;
    maxConcurrency = Math.max(maxConcurrency, active);
    events.push("second:start");
    active -= 1;
  });

  await Promise.resolve();
  assert.deepEqual(events, ["first:start"]);

  firstGate.resolve();
  await Promise.all([first, second]);

  assert.equal(maxConcurrency, 1);
  assert.deepEqual(events, ["first:start", "first:end", "second:start"]);
}

test("same-origin Web Lock serializes two browser session mutations", async () => {
  const lockManager = new ExclusiveLockManager();

  await verifySerialized((mutation) =>
    withBrowserSessionMutationLock(mutation, lockManager),
  );

  assert.deepEqual(lockManager.requests, [
    { name: BROWSER_SESSION_MUTATION_LOCK_NAME, mode: "exclusive" },
    { name: BROWSER_SESSION_MUTATION_LOCK_NAME, mode: "exclusive" },
  ]);
});

test("missing Web Locks falls back to in-tab serialization", async () => {
  await verifySerialized((mutation) =>
    withBrowserSessionMutationLock(mutation, undefined),
  );
});
