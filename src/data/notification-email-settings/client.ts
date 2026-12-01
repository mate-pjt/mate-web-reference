import { authenticatedFetch } from "../auth/authenticated-fetch.ts";
import type { CommonResponse } from "@/data/auth/api-types";

import type {
  NotificationEmailRecipientType,
  NotificationEmailSettingResponse,
  NotificationEmailVerificationResponse,
} from "./api-types";

const DEFAULT_API_BASE_URL = "http://localhost:8080";
const SETTINGS_PATH = "/api/v1/me/notification-email-settings";
const VERIFICATIONS_PATH = "/api/v1/me/notification-email-verifications";

export class NotificationEmailApiError extends Error {
  constructor(
    readonly status: number,
    readonly code?: string,
    readonly retryAfterSeconds?: number,
    message?: string,
  ) {
    super(message ?? code ?? `NOTIFICATION_EMAIL_HTTP_${status}`);
    this.name = "NotificationEmailApiError";
  }
}

export function getNotificationEmailSetting(
  accessToken: string,
): Promise<NotificationEmailSettingResponse> {
  return request(accessToken, SETTINGS_PATH);
}

export function changeNotificationEmailRecipient(
  accessToken: string,
  recipientType: NotificationEmailRecipientType,
): Promise<NotificationEmailSettingResponse> {
  return request(accessToken, SETTINGS_PATH, jsonRequest("PATCH", { recipientType }));
}

export function startNotificationEmailVerification(
  accessToken: string,
  email: string,
): Promise<NotificationEmailVerificationResponse> {
  return request(accessToken, VERIFICATIONS_PATH, jsonRequest("POST", { email }));
}

export function resendNotificationEmailVerification(
  accessToken: string,
  verificationId: string,
): Promise<NotificationEmailVerificationResponse> {
  return request(accessToken, `${VERIFICATIONS_PATH}/${verificationId}/resend`, { method: "POST" });
}

export function confirmNotificationEmailVerification(
  accessToken: string,
  verificationId: string,
  code: string,
): Promise<NotificationEmailSettingResponse> {
  return request(
    accessToken,
    `${VERIFICATIONS_PATH}/${verificationId}/confirm`,
    jsonRequest("POST", { code }),
  );
}

function jsonRequest(method: "PATCH" | "POST", body: object): RequestInit {
  return {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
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
    throw new NotificationEmailApiError(
      response.status,
      body.code,
      body.retryAfterSeconds,
      body.message,
    );
  }
  return body.data;
}

function apiUrl(path: string): string {
  const baseUrl = process.env.NEXT_PUBLIC_MATE_API_BASE_URL ?? DEFAULT_API_BASE_URL;
  return `${baseUrl.replace(/\/$/, "")}${path}`;
}
