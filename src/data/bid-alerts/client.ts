import { authenticatedFetch } from "../auth/authenticated-fetch.ts";
import type { CommonResponse } from "@/data/auth/api-types";
export type AlertCategory = "GENERAL" | "CORRECTED" | "CLOSED" | "RESULT_COMPLETED";
export type BidAlert = { bidNoticeId: number; bidNtceNo: string; bidNtceOrd: string; noticeName: string; category: AlertCategory; status: string; progressState: string; bidBeginAt: string | null; bidCloseAt: string | null; openAt: string | null; registeredAt: string };
export type AlertCounts = { total: number; general: number; corrected: number; closed: number; resultCompleted: number };
export type BidAlertPage = { content: BidAlert[]; category: AlertCategory; page: number; size: number; totalElements: number; totalPages: number; counts: AlertCounts };
export type BidAlertStatus = { bidNoticeId: number; active: boolean; registeredAt: string | null };
async function request<T>(accessToken: string, path: string, method = "GET", body?: unknown, signal?: AbortSignal): Promise<T> {
  const base = process.env.NEXT_PUBLIC_MATE_API_BASE_URL ?? "http://localhost:8080";
  const response = await authenticatedFetch(`${base.replace(/\/$/, "")}/api/v1/me/${path}`, { method, signal, credentials: "include", cache: "no-store", headers: { Accept: "application/json", Authorization: `Bearer ${accessToken}`, ...(body === undefined ? {} : { "Content-Type": "application/json" }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const result = await response.json() as CommonResponse<T>;
  if (!response.ok || !result.isSuccess || result.data === undefined) throw new Error(`ALERT_HTTP_${response.status}`);
  return result.data;
}
export function getBidAlerts(token: string, category: AlertCategory, page = 0, signal?: AbortSignal): Promise<BidAlertPage> { return request(token, `bid-notice-alerts?category=${category}&page=${page}&size=20`, "GET", undefined, signal); }
export function getBidAlertStatus(token: string, id: number, signal?: AbortSignal): Promise<BidAlertStatus> { return request(token, `bid-notice-alerts/${id}`, "GET", undefined, signal); }
export function setBidAlert(token: string, id: number, active: boolean, signal?: AbortSignal): Promise<BidAlertStatus> { return request(token, `bid-notice-alerts/${id}`, active ? "PUT" : "DELETE", undefined, signal); }
export function getMatchedEmailSetting(token: string): Promise<{ enabled: boolean }> { return request(token, "matched-bid-notice-email-settings"); }
export function setMatchedEmailSetting(token: string, enabled: boolean): Promise<{ enabled: boolean }> { return request(token, "matched-bid-notice-email-settings", "PATCH", { enabled }); }
export type NotificationSetting = { detailAlertsEnabled: boolean; nightAlertsEnabled: boolean };
/** 상세·야간 알림 설정을 읽는다. 설정이 없으면 서버 기본값(상세 ON, 야간 OFF)이 온다. */
export function getNotificationSetting(token: string): Promise<NotificationSetting> { return request(token, "notification-settings"); }
/** 야간 수신 동의만 바꾼다. false→true로 바꾸면 서버가 09:00까지 보류하던 야간 알림을 바로 공개한다. */
export function setNightAlertsEnabled(token: string, enabled: boolean): Promise<NotificationSetting> { return request(token, "notification-settings", "PATCH", { nightAlertsEnabled: enabled }); }
