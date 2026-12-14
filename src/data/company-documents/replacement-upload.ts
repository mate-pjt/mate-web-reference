import type { CreateCompanyDocumentResponse, CreateCompanyDocumentVersionRequest } from "../company-onboarding/api-types.ts";
import { CompanyOnboardingApiError, completeCompanyDocumentUpload, createCompanyDocumentVersion, uploadCompanyDocumentObject } from "../company-onboarding/client.ts";
import { getCompanyDocument, getCompanyDocumentVersions } from "./client.ts";
export type ReplacementAttempt = { expired?: boolean; key: string; metadata: CreateCompanyDocumentVersionRequest; session?: CreateCompanyDocumentResponse; uploaded?: boolean };
export async function executeReplacementUpload(token: string, documentId: string, file: File, attempt: ReplacementAttempt): Promise<string> {
  if (attempt.expired) throw new Error("업로드 세션이 만료됐어요. 상태를 확인하고 새 업로드를 시작해 주세요.");
  try {
  if (!attempt.uploaded) {
    // Same idempotency key + unchanged full metadata renews an expired presign
    // within its session, including an earlier response that never arrived.
    attempt.session = await createCompanyDocumentVersion(token, attempt.key, documentId, attempt.metadata);
    await uploadCompanyDocumentObject(attempt.session.upload, file);
    attempt.uploaded = true;
  }
  if (!attempt.session) throw new Error("업로드 세션을 확인할 수 없어요. 문서 상태를 다시 확인해 주세요.");
  await completeCompanyDocumentUpload(token, documentId, attempt.session.versionId);
  return attempt.session.versionId;
  } catch (cause) {
    if (cause instanceof CompanyOnboardingApiError && cause.code === "COMPANY_DOCUMENT_UPLOAD_SESSION_EXPIRED") attempt.expired = true;
    throw cause;
  }
}

/** Explicit user restart, only after reading the current and candidate versions again. */
export async function restartReplacementAttempt(token: string, documentId: string, attempt: ReplacementAttempt): Promise<ReplacementAttempt> {
  if (!attempt.expired) throw new Error("먼저 기존 업로드 결과를 확인해 주세요.");
  const [processing, versions] = await Promise.all([getCompanyDocument(token, documentId), getCompanyDocumentVersions(token, documentId)]);
  const current = versions.find(v => v.current);
  if (!current || current.versionId !== attempt.metadata.replacesVersionId) throw new Error("현재 서류가 변경됐어요. 상세 화면을 새로 불러온 뒤 교체할 서류를 확인해 주세요.");
  if (!["UPLOAD_READY", "OCR_FAILED", "REUPLOAD_REQUIRED", "VERIFICATION_REJECTED", "VERIFICATION_FAILED"].includes(processing.status) || processing.status === "VERIFICATION_FAILED" && processing.canRetry) throw new Error("서류가 처리 중이거나 검증 재시도가 가능한 상태예요. 상세 화면에서 최신 상태를 확인해 주세요.");
  if (attempt.session && processing.versionId !== attempt.session.versionId) throw new Error("다른 업로드가 진행됐어요. 상세 화면을 새로 불러와 주세요.");
  return { key: crypto.randomUUID(), metadata: { ...attempt.metadata, replacesVersionId: current.versionId } };
}
