import { authenticatedFetch } from "../auth/authenticated-fetch.ts";
import type { CommonResponse } from "@/data/auth/api-types";
export type AlertCategory = "GENERAL" | "CORRECTED" | "CLOSED" | "RESULT_COMPLETED" | "CANCELLED";
export type BidAlert = { bidNoticeId: number; bidNtceNo: string; bidNtceOrd: string; noticeName: string; category: AlertCategory; status: string; progressState: string; bidBeginAt: string | null; bidCloseAt: string | null; openAt: string | null; registeredAt: string };
export type AlertCounts = { total: number; general: number; corrected: number; closed: number; resultCompleted: number; cancelled: number };
export type BidAlertPage = { content: BidAlert[]; category: AlertCategory; page: number; size: number; totalElements: number; totalPages: number; counts: AlertCounts };
export type BidAlertStatus = { bidNoticeId: number; active: boolean; registeredAt: string | null };
/** 일괄 해제 범위. SELECTED는 고른 공고 ID(1~1,000개), ALL은 화면에 불러오지 않은 공고까지 계정의 켜진 알림 전체다. */
export type BidAlertReleaseTarget = { scope: "SELECTED"; bidNoticeIds: number[] } | { scope: "ALL" };
/** releasedCount는 이번에 실제로 꺼진 알림 수, counts는 해제 직후 목록의 분류별 건수(목록 조회 counts와 같은 규칙)다. */
export type BidAlertReleaseResult = { releasedCount: number; counts: AlertCounts };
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
/** POST /api/v1/me/bid-notice-alert-releases. 범위 밖 입력(1,000개 초과 등)은 ALERT_HTTP_400으로 실패한다. */
export function releaseBidAlerts(token: string, target: BidAlertReleaseTarget, signal?: AbortSignal): Promise<BidAlertReleaseResult> { return request(token, "bid-notice-alert-releases", "POST", target, signal); }
export type MatchedEmailSetting = { enabled: boolean; changedAt: string | null };
export function getMatchedEmailSetting(token: string): Promise<MatchedEmailSetting> { return request(token, "matched-bid-notice-email-settings"); }
export function setMatchedEmailSetting(token: string, enabled: boolean): Promise<MatchedEmailSetting> { return request(token, "matched-bid-notice-email-settings", "PATCH", { enabled }); }
export type NotificationSetting = {
  detailAlertsEnabled: boolean;
  detailAlertsChangedAt: string | null;
  nightAlertsEnabled: boolean;
  nightAlertsChangedAt: string | null;
};
/** 상세·야간 알림 설정을 읽는다. 설정이 없으면 서버 기본값(상세 ON, 야간 OFF)이 온다. */
export function getNotificationSetting(token: string): Promise<NotificationSetting> { return request(token, "notification-settings"); }
/** 사용자가 선택한 공고의 상세 알림만 바꾸고, 저장 후의 상세·야간 설정을 함께 받는다. */
export function setDetailAlertsEnabled(token: string, enabled: boolean): Promise<NotificationSetting> { return request(token, "notification-settings", "PATCH", { detailAlertsEnabled: enabled }); }
/** 야간 수신 동의만 바꾼다. false→true로 바꾸면 서버가 09:00까지 보류하던 야간 알림을 바로 공개한다. */
export function setNightAlertsEnabled(token: string, enabled: boolean): Promise<NotificationSetting> { return request(token, "notification-settings", "PATCH", { nightAlertsEnabled: enabled }); }
