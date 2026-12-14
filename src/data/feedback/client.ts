import type { CommonResponse } from "../auth/api-types";
import { authenticatedFetch } from "../auth/authenticated-fetch.ts";

export type FeedbackResult = "accepted" | "invalid" | "unauthorized" | "forbidden" | "conflict" | "unknown";

export async function sendFeedback(accessToken: string, message: string, key: string): Promise<FeedbackResult> {
  try {
    const signal = AbortSignal.timeout(15_000);
    // 공용 인증 갱신은 계속되더라도 이 의견의 대기와 갱신 후 재전송은 함께 중단한다.
    const timeout = new Promise<"unknown">(resolve => {
      signal.addEventListener("abort", () => resolve("unknown"), { once: true });
    });
    return await Promise.race([postFeedback(accessToken, message, key, signal), timeout]);
  } catch {
    // 응답이 끊겨도 서버가 이미 접수했을 수 있다.
    return "unknown";
  }
}

async function postFeedback(accessToken: string, message: string, key: string, signal: AbortSignal): Promise<FeedbackResult> {
  const base = process.env.NEXT_PUBLIC_MATE_API_BASE_URL ?? "http://localhost:8080";
  const response = await authenticatedFetch(`${base.replace(/\/$/, "")}/api/v1/feedback`, {
    method: "POST",
    credentials: "include",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      "Idempotency-Key": key,
    },
    body: JSON.stringify({ message }),
    signal,
  });
  if (response.status === 401) return "unauthorized";
  if (response.status === 403) return "forbidden";
  const body: CommonResponse<void> = await response.json();
  if (response.status === 201 && body?.isSuccess === true) return "accepted";
  if (response.status === 400 && body?.code === "C001") return "invalid";
  if (response.status === 409 && body?.code === "C007") return "conflict";
  return "unknown";
}
