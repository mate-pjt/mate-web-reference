import type { CompanyDocumentBrowserState } from "./document-session";

export type PendingDocumentRecoveryUi = {
  readonly preservesPendingRequest: true;
  readonly primaryAction: "REPLAY_SAME_REQUEST";
  readonly primaryLabel: "같은 요청 다시 확인";
  readonly secondaryAction: "RETRY_LATER";
  readonly secondaryLabel: "나중에 재시도";
};

const PENDING_RECOVERY_UI: PendingDocumentRecoveryUi = {
  preservesPendingRequest: true,
  primaryAction: "REPLAY_SAME_REQUEST",
  primaryLabel: "같은 요청 다시 확인",
  secondaryAction: "RETRY_LATER",
  secondaryLabel: "나중에 재시도",
};

/**
 * initial/replacement와 실패 원인에 관계없이 pending request를 버리는 UI는 제공하지 않는다.
 * 서버가 확실히 거절한 요청은 `openCompanyDocumentUploadSession`이 pending을 먼저 풀어 여기까지 오지 않는다.
 */
export function resolvePendingDocumentRecoveryUi(
  state: CompanyDocumentBrowserState | null,
  reason: "RESPONSE_LOSS" | "METADATA_MISMATCH" | "REQUEST_FAILED",
): PendingDocumentRecoveryUi | null {
  void reason; // 현재 세 실패 모두 동일한 pending 보존 계약을 사용한다.
  return state?.state === "PENDING" ? PENDING_RECOVERY_UI : null;
}
