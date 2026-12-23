import type {
  AccountBusinessConnectionResponse,
  CompanyDocumentProcessingResponse,
  CompanyRegistrationProposalResponse,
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

export type CompanyDocumentFailureRecovery = "SAME_FILE_RETRY" | "REUPLOAD";

/**
 * Backend가 같은 version 재시도를 허용한 실패는 파일 내용 문제가 아니라 일시적인 처리 실패다.
 * 화면은 status 이름을 다시 해석하지 않고 canRetry를 기준으로 사용자 행동을 구분한다.
 */
export function resolveCompanyDocumentFailureRecovery(
  processing: Pick<CompanyDocumentProcessingResponse, "canRetry">,
): CompanyDocumentFailureRecovery {
  return processing.canRetry ? "SAME_FILE_RETRY" : "REUPLOAD";
}

/** 국세청이 휴업 또는 폐업으로 답한 사업자다. 서버는 둘을 한 코드로 알려 준다. */
export function isInactiveBusiness(document: { readonly failureCode: string | null } | null): boolean {
  return document?.failureCode === "BUSINESS_NOT_ACTIVE";
}

export const inactiveBusinessMessage = "국세청에 휴업 또는 폐업으로 등록되어 있어요.";

export function getPublicInformationComparisonNotice(
  comparison: CompanyRegistrationProposalResponse["publicInformationComparison"],
): string | null {
  if (!comparison) {
    return "나라장터 회사 기본정보를 확인하지 못했지만, 사업자등록증명 정보로 가입을 계속할 수 있어요.";
  }

  const differences = [
    comparison.companyNameDiffers ? "회사명" : null,
    comparison.businessAddressDiffers ? "사업장 주소" : null,
  ].filter(Boolean);
  if (differences.length > 0) {
    return `나라장터의 ${differences.join("과 ")}가 사업자등록증명과 달라요. 등록에는 사업자등록증명 값을 사용합니다.`;
  }
  if (
    comparison.companyNameDiffers === null
    || comparison.businessAddressDiffers === null
  ) {
    return "나라장터의 일부 기본정보를 비교할 수 없지만, 사업자등록증명 정보로 가입을 계속할 수 있어요.";
  }
  return null;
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
