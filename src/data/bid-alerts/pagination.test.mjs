import assert from "node:assert/strict";
import test from "node:test";
import { alertCategories, compareAlerts, readAlertBatch } from "./pagination.ts";

const item = (id, time, category = "GENERAL") => ({ bidNoticeId: id, registeredAt: time, category });
function reader(groups, fail = () => false) {
  return async (category, page) => {
    if (fail(category, page)) throw new Error("unavailable");
    const content = groups[category]?.[page] ?? [];
    return { category, page, content, totalPages: groups[category]?.length ?? 0, counts: { total: 5 } };
  };
}
test("global pagination refills a newer category before emitting older cards", async () => {
  const groups = { GENERAL: [[item(5, "2026-10-19T05:00:00Z"), item(4, "2026-10-19T04:00:00Z")], [item(3, "2026-10-19T03:00:00Z")]], CORRECTED: [[item(2, "2026-10-19T02:00:00Z", "CORRECTED"), item(1, "2026-10-19T01:00:00Z", "CORRECTED")]] };
  const first = await readAlertBatch({}, ["GENERAL", "CORRECTED"], reader(groups), new Set(), 3);
  assert.deepEqual(first.items.map(i => i.bidNoticeId), [5, 4, 3]);
  const second = await readAlertBatch(first.cursors, ["GENERAL", "CORRECTED"], reader(groups), new Set([5, 4, 3]), 3);
  assert.deepEqual(second.items.map(i => i.bidNoticeId), [2, 1]);
  assert.equal(second.hasMore, false);
});
test("failed batch does not consume cursor; retry preserves missing page and deduplicates moved notices", async () => {
  const groups = { GENERAL: [[item(3, "2026-10-19T03:00:00Z")], [item(2, "2026-10-19T02:00:00Z")]], CORRECTED: [[item(3, "2026-10-19T03:00:00Z", "CORRECTED"), item(1, "2026-10-19T01:00:00Z", "CORRECTED")]] };
  const first = await readAlertBatch({}, ["GENERAL", "CORRECTED"], reader(groups), new Set(), 1);
  const snapshot = structuredClone(first.cursors);
  await assert.rejects(readAlertBatch(first.cursors, ["GENERAL", "CORRECTED"], reader(groups, (c, p) => c === "GENERAL" && p === 1), new Set([3])));
  assert.deepEqual(first.cursors, snapshot);
  const next = await readAlertBatch(first.cursors, ["GENERAL", "CORRECTED"], reader(groups), new Set([3]));
  assert.deepEqual(next.items.map(i => i.bidNoticeId), [2, 1]);
});
test("sorting preserves PostgreSQL microseconds and normalizes time-zone offsets", () => {
  const cards = [item(9, "2026-10-19T10:00:00.123001+09:00"), item(1, "2026-10-19T01:00:00.123999Z"), item(4, "2026-10-19T10:00:00.123999+09:00")];
  assert.deepEqual(cards.sort(compareAlerts).map(i => i.bidNoticeId), [4, 1, 9]);
});

test("전체에서 취소 공고의 다음 페이지까지 읽고 분류가 옮겨진 공고를 한 번만 표시한다", async () => {
  const row = (id, category) => item(id, `2026-10-19T0${id}:00:00Z`, category);
  const read = reader({
    GENERAL: [[row(6, "GENERAL")]],
    CORRECTED: [[row(4, "CORRECTED")]],
    CLOSED: [[row(5, "CLOSED"), row(2, "CLOSED")]],
    RESULT_COMPLETED: [[row(1, "RESULT_COMPLETED")]],
    CANCELLED: [[row(5, "CANCELLED")], [row(3, "CANCELLED")]],
  });
  const first = await readAlertBatch({}, alertCategories, read, new Set(), 2);
  assert.deepEqual(first.items.map(i => i.bidNoticeId), [6, 5]);
  assert.equal(first.hasMore, true);
  const second = await readAlertBatch(first.cursors, alertCategories, read, new Set([6, 5]));
  assert.deepEqual(second.items.map(i => i.bidNoticeId), [4, 3, 2, 1]);
  assert.equal(second.hasMore, false);
});
