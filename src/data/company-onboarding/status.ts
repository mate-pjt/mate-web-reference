import type {
  AccountBusinessConnectionResponse,
  CompanyDocumentStatus,
} from "./api-types";

const POLLING_STATUSES = new Set<CompanyDocumentStatus>([
  "UPLOAD_READY",
  "OCR_PENDING",
  "OCR_PROCESSING",
  "OCR_RETRY_WAIT",
  "OCR_SUCCEEDED",
  "VERIFICATION_PENDING",
]);

const REUPLOAD_STATUSES = new Set<CompanyDocumentStatus>([
  "OCR_FAILED",
  "REUPLOAD_REQUIRED",
  "VERIFICATION_REJECTED",
]);

export function isCompanyDocumentPollingStatus(status: CompanyDocumentStatus): boolean {
  return POLLING_STATUSES.has(status);
}

export function requiresCompanyDocumentReupload(status: CompanyDocumentStatus): boolean {
  return REUPLOAD_STATUSES.has(status);
}

export function normalizeBusinessNumber(value: string): string {
  return value.replaceAll("-", "");
}

export function isValidBusinessNumber(value: string): boolean {
  return getBusinessNumberValidationError(value) === null;
}

export type BusinessNumberValidationError = "FORMAT" | "CHECKSUM";

export function getBusinessConnectionCreationErrorMessage(status?: number): string {
  if (status === 400) {
    return "Backend가 사업자등록번호를 유효하지 않은 값으로 판단했어요. 번호를 다시 확인해 주세요.";
  }
  if (status === 409) {
    return "이미 진행 중인 사업자번호 연결이 있어요. 현재 조회를 먼저 확인해 주세요.";
  }
  return "사업자번호 연결을 시작하지 못했어요. 잠시 후 다시 시도해 주세요.";
}

/** Backend BusinessNumber와 같은 modulus-10 규칙으로 브라우저의 명백한 400 요청을 선차단한다. */
export function getBusinessNumberValidationError(value: string): BusinessNumberValidationError | null {
  const normalized = normalizeBusinessNumber(value);
  if (!/^\d{10}$/.test(normalized)) return "FORMAT";
  const weights = [1, 3, 7, 1, 3, 7, 1, 3, 5] as const;
  let sum = 0;
  for (let index = 0; index <= 8; index += 1) {
    sum += Number(normalized[index]) * weights[index];
  }
  sum += Math.floor((Number(normalized[8]) * 5) / 10);
  const checkDigit = (10 - (sum % 10)) % 10;
  return checkDigit === Number(normalized[9]) ? null : "CHECKSUM";
}

export type BusinessEnrichmentOutcome =
  | "POLLING"
  | "COMPLETE"
  | "PARTIAL"
  | "IDENTITY_MISMATCH"
  | "CANCELLED";

export function resolveBusinessEnrichmentOutcome(
  connection: AccountBusinessConnectionResponse,
): BusinessEnrichmentOutcome {
  const { enrichmentRun } = connection;
  if (enrichmentRun.status === "CANCELLED") return "CANCELLED";
  if (enrichmentRun.status !== "COMPLETED") return "POLLING";
  if (enrichmentRun.steps.some(({ status }) => status === "IDENTITY_MISMATCH")) {
    return "IDENTITY_MISMATCH";
  }
  if (
    !connection.primaryIndustry ||
    enrichmentRun.steps.some(({ status }) =>
      ["NO_DATA", "PERMANENT_FAILURE", "CANCELLED"].includes(status),
    )
  ) {
    return "PARTIAL";
  }
  return "COMPLETE";
}
