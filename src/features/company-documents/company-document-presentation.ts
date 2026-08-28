import type { CompanyDocumentStatus } from "@/data/company-documents/api-types";

const dateTimeFormatter = new Intl.DateTimeFormat("ko-KR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Seoul",
});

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
  return documentType === "BUSINESS_REGISTRATION" ? "사업자등록증명" : documentType;
}

export function companyDocumentStatusLabel(status: CompanyDocumentStatus): string {
  return statusLabels[status] ?? status;
}

export function companyDocumentStatusClass(status: CompanyDocumentStatus): string {
  if (["VERIFIED", "OCR_SUCCEEDED"].includes(status)) return "bg-[#eaf8ed] text-[#17803d]";
  if (["OCR_FAILED", "REUPLOAD_REQUIRED", "VERIFICATION_FAILED", "VERIFICATION_REJECTED"].includes(status)) {
    return "bg-danger-surface text-danger";
  }
  if (["UPLOAD_READY", "REPLACED", "DELETED", "PURGED"].includes(status)) {
    return "bg-grayscale-100 text-grayscale-600";
  }
  return "bg-primary-100 text-primary-700";
}

export function formatCompanyDocumentDateTime(value: string | null): string {
  if (!value) return "미제공";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : dateTimeFormatter.format(date);
}

export function formatCompanyDocumentSize(sizeBytes: number | null): string {
  if (sizeBytes === null) return "미제공";
  if (sizeBytes < 1024) return `${sizeBytes} B`;
  if (sizeBytes < 1024 ** 2) return `${(sizeBytes / 1024).toFixed(1)} KB`;
  return `${(sizeBytes / 1024 ** 2).toFixed(1)} MB`;
}
