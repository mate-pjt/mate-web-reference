import assert from "node:assert/strict";
import test from "node:test";

import {
  deleteMyNotifications,
  getMyNotificationUnreadCount,
  getMyNotifications,
  markMyNotificationRead,
} from "./client.ts";

async function withFetchMock(implementation, run) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "fetch");
  Object.defineProperty(globalThis, "fetch", { configurable: true, value: implementation });
  try {
    await run();
  } finally {
    if (descriptor) Object.defineProperty(globalThis, "fetch", descriptor);
    else delete globalThis.fetch;
  }
}

test("notification REST client uses the authenticated no-store source contracts", async () => {
  const calls = [];
  await withFetchMock(async (url, init = {}) => {
    calls.push({ url: String(url), init });
    const pathname = new URL(url).pathname;
    if (pathname.endsWith("/unread-count")) {
      return success({ unreadCount: 4 });
    }
    if (init.method === "PATCH") {
      return success(notification(11, "2026-09-01T08:00:00Z"));
    }
    return success({
      content: [notification(11, null)],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
      unreadCount: 1,
    });
  }, async () => {
    assert.equal((await getMyNotificationUnreadCount("mate-token")).unreadCount, 4);
    assert.equal((await getMyNotifications("mate-token", 0, 20)).content.length, 1);
    assert.equal((await markMyNotificationRead("mate-token", 11)).readAt, "2026-09-01T08:00:00Z");
  });

  assert.deepEqual(calls.map(({ url, init }) => [new URL(url).pathname, init.method ?? "GET"]), [
    ["/api/v1/me/notifications/unread-count", "GET"],
    ["/api/v1/me/notifications", "GET"],
    ["/api/v1/me/notifications/11/read", "PATCH"],
  ]);
  assert.equal(new URL(calls[1].url).searchParams.get("unreadOnly"), "false");
  assert.ok(calls.every(({ init }) => new Headers(init.headers).get("Authorization") === "Bearer mate-token"));
  assert.ok(calls.every(({ init }) => init.credentials === "include" && init.cache === "no-store"));
});

function success(data) {
  return { ok: true, status: 200, json: async () => ({ isSuccess: true, data }) };
}

function notification(notificationId, readAt) {
  return {
    notificationId,
    type: "COMPANY_MEMBERSHIP_REQUEST_RECEIVED",
    resourceId: 7,
    title: null,
    body: null,
    actionPath: null,
    createdAt: "2026-09-01T07:00:00Z",
    readAt,
  };
}


test("deletion client sends selected or account ALL body to the authenticated no-store endpoint", async () => {
  const calls = [];
  await withFetchMock(async (url, init) => { calls.push({ url, init }); return success({ deletedCount: 2, unreadCount: 3 }); }, async () => {
    assert.deepEqual(await deleteMyNotifications("mate-token", { scope: "SELECTED", notificationIds: [11, 12] }), { deletedCount: 2, unreadCount: 3 });
    await deleteMyNotifications("mate-token", { scope: "ALL" });
  });
  assert.deepEqual(calls.map(call => JSON.parse(call.init.body)), [{ scope: "SELECTED", notificationIds: [11, 12] }, { scope: "ALL" }]);
  assert.ok(calls.every(({ url, init }) => new URL(url).pathname === "/api/v1/me/notification-deletions" && init.method === "POST" && init.cache === "no-store" && init.credentials === "include" && new Headers(init.headers).get("Content-Type") === "application/json" && new Headers(init.headers).get("Authorization") === "Bearer mate-token"));
});
