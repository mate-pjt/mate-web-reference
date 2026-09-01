import assert from "node:assert/strict";
import test from "node:test";

import { createNotificationResyncCoordinator } from "./resync-coordinator.ts";

test("same-turn notification signals collapse into one REST synchronization", async () => {
  let runs = 0;
  const coordinator = createNotificationResyncCoordinator(async () => { runs += 1; });

  coordinator.request();
  coordinator.request();
  coordinator.request();
  await flushMicrotasks();

  assert.equal(runs, 1);
});

test("signals received during a request produce exactly one trailing synchronization", async () => {
  let releaseFirst;
  const first = new Promise((resolve) => { releaseFirst = resolve; });
  let runs = 0;
  const coordinator = createNotificationResyncCoordinator(async () => {
    runs += 1;
    if (runs === 1) await first;
  });

  coordinator.request();
  await flushMicrotasks();
  coordinator.request();
  coordinator.request();
  releaseFirst();
  await flushMicrotasks(6);

  assert.equal(runs, 2);
  coordinator.dispose();
  coordinator.request();
  await flushMicrotasks();
  assert.equal(runs, 2);
});

async function flushMicrotasks(count = 3) {
  for (let index = 0; index < count; index += 1) await Promise.resolve();
}
