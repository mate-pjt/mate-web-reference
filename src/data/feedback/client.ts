import type { CommonResponse } from "../auth/api-types";
import { authenticatedFetch } from "../auth/authenticated-fetch.ts";

export type FeedbackResult = "accepted" | "invalid" | "unauthorized" | "forbidden" | "conflict" | "unknown";

export async function sendFeedback(accessToken: string, message: string, key: string): Promise<FeedbackResult> {
  const base = process.env.NEXT_PUBLIC_MATE_API_BASE_URL ?? "http://localhost:8080";
  try {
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
      signal: AbortSignal.timeout(15_000),
    });
    if (response.status === 401) return "unauthorized";
    if (response.status === 403) return "forbidden";
    const body: CommonResponse<void> = await response.json();
    if (response.status === 201 && body?.isSuccess === true) return "accepted";
    if (response.status === 400 && body?.code === "C001") return "invalid";
    if (response.status === 409 && body?.code === "C007") return "conflict";
  } catch {
    // 응답이 끊겨도 서버가 이미 접수했을 수 있다.
  }
  return "unknown";
}
