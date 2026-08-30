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

export function getCompanyRegistrationErrorMessage(caught: unknown): string {
  if (!(caught instanceof CompanyOnboardingApiError)) {
    return "회사를 등록하지 못했어요. 잠시 후 다시 시도해 주세요.";
  }

  if (caught.code === "CM005") {
    return "사업자등록증명을 관리할 권한이 없어요. 회사 관리자에게 권한을 요청한 뒤 다시 확인해 주세요.";
  }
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
