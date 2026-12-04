import { figmaNotifications, figmaPopoverNotifications } from "@/data/reference-preview/figma-notifications";
import type { AccountNotificationResponse } from "@/data/notifications/api-types";
import type { LiveFixtureHandler } from "@/data/reference-preview/live-transport";

export function createNotificationFixtureHandler(scenario: string): LiveFixtureHandler {
  // 실제 브라우저 E2E에만 쓰는 명시적 opt-in. 기존 목 시나리오는 외부 서버로 전달하지 않는다.
  const backend = /^backend-e2e-([0-9]{4,5})$/.exec(scenario);
  if (backend && Number(backend[1]) >= 1024 && Number(backend[1]) <= 65535) {
    return async (url, init) => {
      if (!/^\/api\/v1\/me\/(?:notifications(?:\/unread-count|\/[1-9]\d*\/read)?|notification-deletions)$/.test(url.pathname)) return null;
      return fetch(`http://localhost:${backend[1]}${url.pathname}${url.search}`, {
        method: init.method, body: init.body, cache: "no-store", credentials: "omit",
        headers: { Accept: "application/json", "Content-Type": "application/json", Authorization: "Bearer mat254-browser-e2e" },
      });
    };
  }
  const popover = scenario.startsWith("popover-");
  const state = scenario.replace(/^(alarms|popover)-/, "");
  const sources = popover ? figmaPopoverNotifications : figmaNotifications;
  const count = state === "empty" || scenario.startsWith("bid-alerts-") ? 0 : ["many", "page-error", "delete-error", "delete-refresh-error"].includes(state) ? 40 : sources.length;
  let items: AccountNotificationResponse[] = Array.from({ length: count }, (_, i) => {
    const source = sources[i % sources.length];
    const bid = source.id < 3;
    return {
      notificationId: i + 1, resourceId: bid ? 2 : 77,
      type: bid ? (source.id === 1 ? "BID_NOTICE_CORRECTED" : "BID_NOTICE_RESULT_COMPLETED") : "ADMIN_DIRECT_NOTIFICATION",
      title: source.title, body: source.body,
      actionPath: bid ? "/bids/2" : "/my",
      createdAt: "2026-05-24T09:00:00+09:00",
      readAt: state === "read-all" || state === "read" && (popover ? i === 1 : i < 2) ? "2026-05-24T10:00:00+09:00" : null,
    };
  });
  let hasFailed = false;
  let deletionRefreshFailures = 0;
  const success = (data: unknown) => Response.json({ isSuccess: true, data });
  return async (url, init) => {
    if (url.pathname === "/api/v1/me/notification-deletions" && init.method === "POST") {
      if (state === "delete-error" && !hasFailed) {
        hasFailed = true;
        return Response.json({ isSuccess: false, code: "FIXTURE_ERROR", message: "삭제에 실패했어요. 다시 시도해 주세요." }, { status: 503 });
      }
      let body;
      try { body = JSON.parse(String(init.body)); } catch { return Response.json({ isSuccess: false }, { status: 400 }); }
      if (body?.scope !== "ALL" && body?.scope !== "SELECTED") return Response.json({ isSuccess: false }, { status: 400 });
      const ids = body.notificationIds;
      if (body.scope === "ALL" ? Object.keys(body).some(key => key !== "scope") : !Array.isArray(ids) || ids.length < 1 || ids.length > 1000 || ids.some(id => !Number.isSafeInteger(id) || id <= 0) || Object.keys(body).some(key => key !== "scope" && key !== "notificationIds")) return Response.json({ isSuccess: false }, { status: 400 });
      const before = items.length;
      if (state === "delete-refresh-error") deletionRefreshFailures = 2;
      items = body.scope === "ALL" ? [] : items.filter(item => !ids.includes(item.notificationId));
      return success({ deletedCount: before - items.length, unreadCount: items.filter(item => !item.readAt).length });
    }
    if (!url.pathname.startsWith("/api/v1/me/notifications")) return null;
    if (url.pathname.endsWith("/unread-count")) return success({ unreadCount: items.filter(item => !item.readAt).length });
    if (url.pathname === "/api/v1/me/notifications" && init.method === "GET") {
      const page = Number(url.searchParams.get("page") ?? 0);
      if (deletionRefreshFailures > 0) {
        deletionRefreshFailures -= 1;
        return Response.json({ isSuccess: false, code: "FIXTURE_ERROR", message: "삭제 후 목록 재조회에 실패했어요." }, { status: 503 });
      }
      const size = Math.min(100, Math.max(1, Number(url.searchParams.get("size") ?? 20)));
      if ((state === "load-error" || (state === "page-error" && page === 1)) && !hasFailed) {
        hasFailed = true;
        return Response.json({ isSuccess: false, code: "FIXTURE_ERROR", message: "알림을 불러오지 못했어요. 다시 시도해 주세요." }, { status: 503 });
      }
      const filtered = url.searchParams.get("unreadOnly") === "true" ? items.filter(item => !item.readAt) : items;
      return success({ content: filtered.slice(page * size, (page + 1) * size), page, size, totalElements: filtered.length, totalPages: Math.ceil(filtered.length / size), unreadCount: items.filter(item => !item.readAt).length });
    }
    const match = /^\/api\/v1\/me\/notifications\/(\d+)\/read$/.exec(url.pathname);
    if (match && init.method === "PATCH") {
      if (state === "read-error" && !hasFailed) {
        hasFailed = true;
        return Response.json({ isSuccess: false, code: "FIXTURE_ERROR", message: "읽음 처리에 실패했어요." }, { status: 503 });
      }
      const found = items.find(item => item.notificationId === Number(match[1]));
      if (!found) return Response.json({ isSuccess: false }, { status: 404 });
      const updated = { ...found, readAt: "2026-05-24T10:00:00+09:00" };
      items = items.map(item => item.notificationId === updated.notificationId ? updated : item);
      return success(updated);
    }
    return null;
  };
}
