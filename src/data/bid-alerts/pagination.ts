import type { AlertCategory, BidAlert, BidAlertPage } from "./client";

export const alertCategories: readonly AlertCategory[] = ["GENERAL", "CORRECTED", "CLOSED", "RESULT_COMPLETED", "CANCELLED"];

export type AlertCursor = { items: BidAlert[]; nextPage: number | null };
export type AlertCursors = Partial<Record<AlertCategory, AlertCursor>>;

export function compareAlerts(a: BidAlert, b: BidAlert) {
  const millis = Date.parse(b.registeredAt) - Date.parse(a.registeredAt);
  if (millis) return millis;
  const fraction = (value: string) => (value.match(/\.(\d+)(?:Z|[+-]\d{2}:?\d{2})$/)?.[1] ?? "").padEnd(9, "0").slice(3);
  return fraction(b.registeredAt).localeCompare(fraction(a.registeredAt)) || b.bidNoticeId - a.bidNoticeId;
}

/** Each category is sorted by the same registration key. Keep its unconsumed
 * head so a later category page can never be placed behind an older card. */
export async function readAlertBatch(
  cursors: AlertCursors,
  categories: readonly AlertCategory[],
  read: (category: AlertCategory, page: number) => Promise<BidAlertPage>,
  seen: ReadonlySet<number> = new Set(),
  size = 20,
) {
  const next: AlertCursors = Object.fromEntries(categories.map(category => [category, {
    items: [...(cursors[category]?.items ?? [])],
    nextPage: cursors[category]?.nextPage === undefined ? 0 : cursors[category]!.nextPage,
  }]));
  const emitted = new Set(seen);
  const items: BidAlert[] = [];
  let counts: BidAlertPage["counts"] | undefined;
  while (items.length < size) {
    await Promise.all(categories.map(async category => {
      const cursor = next[category]!;
      if (cursor.items.length || cursor.nextPage === null) return;
      const page = await read(category, cursor.nextPage);
      counts ??= page.counts;
      cursor.items = [...page.content].sort(compareAlerts);
      cursor.nextPage = page.page + 1 < page.totalPages ? page.page + 1 : null;
    }));
    const category = categories.filter(c => next[c]!.items.length).sort((a, b) => compareAlerts(next[a]!.items[0], next[b]!.items[0]))[0];
    if (!category) break;
    const item = next[category]!.items.shift()!;
    if (!emitted.has(item.bidNoticeId)) { items.push(item); emitted.add(item.bidNoticeId); }
  }
  return { items, cursors: next, counts, hasMore: categories.some(c => next[c]!.items.length > 0 || next[c]!.nextPage !== null) };
}
