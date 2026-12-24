import type { CompanyDocumentStatus } from "@/data/company-documents/api-types";
import { formatCompanyDate } from "@/data/shared/company-date";

const statusLabels: Readonly<Record<CompanyDocumentStatus, string>> = {
  UPLOAD_READY: "업로드 대기",
  OCR_PENDING: "OCR 대기",
  OCR_PROCESSING: "OCR 처리 중",
  OCR_RETRY_WAIT: "OCR 재시도 대기",
  OCR_FAILED: "OCR 실패",
  REUPLOAD_REQUIRED: "재업로드 필요",
  OCR_SUCCEEDED: "OCR 완료",
  VERIFICATION_PENDING: "검증 대기",
  VERIFICATION_FAILED: "검증 실패",
  VERIFICATION_REJECTED: "검증 반려",
  COMPANY_CONFIRMATION_REQUIRED: "회사 확인 필요",
  VERIFIED: "검증 완료",
  REPLACED: "교체됨",
  DELETED: "삭제됨",
  PURGED: "폐기됨",
};

export function companyDocumentTypeLabel(documentType: string): string {
  return documentType === "BUSINESS_REGISTRATION" ? "사업자등록증명서" : documentType;
}

export function companyDocumentStatusLabel(status: CompanyDocumentStatus): string {
  return statusLabels[status] ?? status;
}

export function companyDocumentStatusClass(status: CompanyDocumentStatus): string {
  if (["VERIFIED", "OCR_SUCCEEDED"].includes(status)) return "bg-[#eeffeb] text-[#24c304]";
  if (["OCR_FAILED", "REUPLOAD_REQUIRED", "VERIFICATION_FAILED", "VERIFICATION_REJECTED"].includes(status)) {
    return "bg-danger-surface text-danger";
  }
  if (["UPLOAD_READY", "REPLACED", "DELETED", "PURGED"].includes(status)) {
    return "bg-grayscale-100 text-grayscale-600";
  }
  return "bg-primary-100 text-primary-700";
}

export function formatCompanyDocumentSize(sizeBytes: number | null): string {
  if (sizeBytes === null) return "미제공";
  if (sizeBytes < 1024) return `${sizeBytes} B`;
  if (sizeBytes < 1024 ** 2) return `${(sizeBytes / 1024).toFixed(1)} KB`;
  return `${(sizeBytes / 1024 ** 2).toFixed(1)} MB`;
}

export function formatCompanyDocumentDate(value: string | null): string {
  return formatCompanyDate(value).replaceAll("-", ".");
}

/** 사업자등록증명서에는 만료일이 없다. 서버는 기간이 있을 때만 시작일과 종료일을 함께 준다. */
export function companyDocumentValidityLabel(validFrom: string | null, validUntil: string | null): string {
  if (!validUntil) return "무기한";
  return `${validFrom ?? "시작일 미제공"} ~ ${validUntil}`;
}
