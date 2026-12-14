import { CompanyOnboardingApiError } from "@/data/company-onboarding/client";

const correctionErrorMessages: Readonly<Record<string, string>> = {
  COMPANY_REGISTRATION_CHOICES_MUTUALLY_EXCLUSIVE:
    "회사 등록 선택이 서로 충돌했어요. 이전 단계로 돌아가 한 가지 방식만 다시 선택해 주세요.",
  COMPANY_REGISTRATION_BUSINESS_NUMBER_CORRECTION_CHOICE_REQUIRED:
    "현재 회사의 사업자등록번호를 바로잡을지 먼저 확인해 주세요.",
  COMPANY_REGISTRATION_BUSINESS_NUMBER_CORRECTION_CHOICE_NOT_ALLOWED:
    "지금 등록 요청에는 사업자등록번호 정정을 적용할 수 없어요. 이전 단계에서 회사 정보를 다시 확인해 주세요.",
  COMPANY_REGISTRATION_BUSINESS_NUMBER_CORRECTION_CONFLICT:
    "회사 번호나 합치기 상태가 변경되어 사업자등록번호를 바로잡을 수 없어요. 최신 상태를 다시 확인해 주세요.",
};

export function isRegistrationIndustryLimitError(caught: unknown): boolean {
  return caught instanceof CompanyOnboardingApiError
    && caught.status === 400 && caught.code === "COMPANY_REGISTRATION_INDUSTRY_LIMIT_EXCEEDED";
}

export function getCompanyRegistrationErrorMessage(
  caught: unknown,
  industrySelection: "multiple" | "primary" | "fixed" = "multiple",
): string {
  if (!(caught instanceof CompanyOnboardingApiError)) {
    return "회사를 등록하지 못했어요. 잠시 후 다시 시도해 주세요.";
  }

  if (isRegistrationIndustryLimitError(caught)) {
    if (industrySelection === "primary") {
      return "업종은 100개까지 등록할 수 있어요. 기존에 보유한 업종 중에서 주력 업종을 선택해 주세요.";
    }
    if (industrySelection === "fixed") {
      return "업종은 100개까지 등록할 수 있어요. 회사 관리자에게 등록된 업종을 확인해 달라고 요청해 주세요.";
    }
    return "기존 업종을 포함해 100개까지 등록할 수 있어요. 이전 단계에서 새로 추가한 업종을 줄여 주세요.";
  }
  if (caught.code === "CM005") {
    return "사업자등록증명을 관리할 권한이 없어요. 회사 관리자에게 권한을 요청한 뒤 다시 확인해 주세요.";
  }
  const manualMessage = getManualProfileRegistrationErrorMessage(caught);
  if (manualMessage) return manualMessage;
  if (caught.code && correctionErrorMessages[caught.code]) {
    return correctionErrorMessages[caught.code];
  }
  if (caught.status === 403) {
    return "이 회사를 인증할 권한이 없어요.";
  }
  if (caught.status === 409) {
    return "회사 상태나 인증 정보가 변경됐어요. 최신 상태를 다시 확인해 주세요.";
  }
  if (caught.status === 422) {
    return "사업자등록증명 확인 정보가 오래됐거나 등록 조건을 충족하지 못했어요.";
  }
  return "회사를 등록하지 못했어요. 잠시 후 다시 시도해 주세요.";
}

const manualProfileErrorMessages: Readonly<Record<string, string>> = {
  COMPANY_PROFILE_MANUAL_INVALID_CAPABILITY:
    "직접 입력한 시공능력평가 값이 올바르지 않아 회사를 등록하지 않았어요. 이전 단계에서 입력값을 확인해 주세요.",
  COMPANY_PROFILE_MANUAL_INVALID_CERTIFICATION:
    "직접 입력한 인증 값이 올바르지 않아 회사를 등록하지 않았어요. 이전 단계에서 입력값을 확인해 주세요.",
  COMPANY_PROFILE_MANUAL_INDUSTRY_NOT_FOUND:
    "직접 입력한 실적의 업종을 찾지 못해 회사를 등록하지 않았어요. 이전 단계에서 업종을 다시 선택해 주세요.",
  COMPANY_PROFILE_MANUAL_CAPABILITY_DUPLICATE:
    "같은 업종의 시공능력평가가 이미 있어 회사를 등록하지 않았어요. 입력값을 확인해 주세요.",
};

/** 등록 요청에 함께 보낸 직접 입력 값이 거절되면 회사도 만들어지지 않았다는 안내를 돌려준다. 해당 오류가 아니면 null이다. */
export function getManualProfileRegistrationErrorMessage(caught: unknown): string | null {
  if (!(caught instanceof CompanyOnboardingApiError) || !caught.code) return null;
  return manualProfileErrorMessages[caught.code] ?? null;
}
