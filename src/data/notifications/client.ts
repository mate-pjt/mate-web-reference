import { authenticatedFetch } from "../auth/authenticated-fetch.ts";
import type { CommonResponse } from "@/data/auth/api-types";

import type {
  AccountNotificationDeletionRequest,
  AccountNotificationDeletionResponse,
  AccountNotificationPageResponse,
  AccountNotificationResponse,
  AccountNotificationUnreadCountResponse,
} from "./api-types";

const DEFAULT_API_BASE_URL = "http://localhost:8080";

export class AccountNotificationApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(status: number, code?: string, message?: string) {
    super(message ?? code ?? `ACCOUNT_NOTIFICATION_HTTP_${status}`);
    this.name = "AccountNotificationApiError";
    this.status = status;
    this.code = code;
  }
}

export function getMyNotifications(
  accessToken: string,
  page: number,
  size: number,
  unreadOnly = false,
): Promise<AccountNotificationPageResponse> {
  const query = new URLSearchParams({
    page: String(page),
    size: String(size),
    unreadOnly: String(unreadOnly),
  });
  return request(accessToken, `/api/v1/me/notifications?${query.toString()}`);
}

export function markMyNotificationRead(
  accessToken: string,
  notificationId: number,
): Promise<AccountNotificationResponse> {
  return request(accessToken, `/api/v1/me/notifications/${notificationId}/read`, { method: "PATCH" });
}

/** 삭제 상태와 개수는 서버 응답으로 확인하며 같은 요청을 재시도해도 복원되지 않는다. */
export function deleteMyNotifications(
  accessToken: string,
  deletion: AccountNotificationDeletionRequest,
): Promise<AccountNotificationDeletionResponse> {
  return request(accessToken, "/api/v1/me/notification-deletions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(deletion),
  });
}

/** WebSocket 신호를 화면 데이터로 사용하지 않고 DB 원본의 현재 미확인 수를 다시 조회한다. */
export function getMyNotificationUnreadCount(
  accessToken: string,
): Promise<AccountNotificationUnreadCountResponse> {
  return request(accessToken, "/api/v1/me/notifications/unread-count");
}

async function request<T>(accessToken: string, path: string, init?: RequestInit): Promise<T> {
  const response = await authenticatedFetch(apiUrl(path), {
    ...init,
    cache: "no-store",
    credentials: "include",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${accessToken}`,
      ...init?.headers,
    },
  });
  const body = (await response.json()) as CommonResponse<T>;
  if (!response.ok || !body.isSuccess || body.data === undefined) {
    throw new AccountNotificationApiError(response.status, body.code, body.message);
  }
  return body.data;
}

function apiUrl(path: string): string {
  const baseUrl = process.env.NEXT_PUBLIC_MATE_API_BASE_URL ?? DEFAULT_API_BASE_URL;
  return `${baseUrl.replace(/\/$/, "")}${path}`;
}
