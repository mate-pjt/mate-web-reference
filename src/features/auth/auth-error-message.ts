const AUTH_ERROR_MESSAGES: Readonly<Record<string, string>> = {
  OAUTH_REQUEST_INVALID: "올바르지 않은 로그인 요청이에요. 다시 시작해 주세요.",
  OAUTH_REQUEST_EXPIRED: "로그인 시간이 만료됐어요. 다시 시작해 주세요.",
  OAUTH_AUTHORIZATION_DECLINED: "Google 로그인이 취소됐어요. 다시 시도할 수 있어요.",
  OAUTH_PROVIDER_UNAVAILABLE: "Google 인증 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.",
  OAUTH_ID_TOKEN_INVALID: "Google 계정 정보를 확인하지 못했어요. 다시 시작해 주세요.",
  OAUTH_CALLBACK_FAILED: "Google 로그인을 완료하지 못했어요. 다시 시도해 주세요.",
  AUTHENTICATION_ACCOUNT_NOT_ACTIVE: "현재 사용할 수 없는 Mate 계정이에요.",
  SOCIAL_SIGNUP_INVALID: "회원가입 요청을 확인할 수 없어요. 다시 시작해 주세요.",
  SOCIAL_SIGNUP_EXPIRED: "회원가입 시간이 만료됐어요. 다시 시작해 주세요.",
  SOCIAL_SIGNUP_VERIFIED_EMAIL_REQUIRED: "Google에서 확인된 이메일이 필요해요. 다른 계정으로 다시 시도해 주세요.",
  SOCIAL_SIGNUP_AGREEMENT_MISMATCH: "필수 약관이 변경됐어요. 다시 확인해 주세요.",
  SOCIAL_IDENTITY_ALREADY_REGISTERED: "이미 가입된 Google 계정이에요. 로그인부터 다시 시작해 주세요.",
};

export function getAuthErrorMessage(code?: string): string {
  if (!code) {
    return "인증을 완료하지 못했어요. 잠시 후 다시 시도해 주세요.";
  }

  return AUTH_ERROR_MESSAGES[code] ?? "인증을 완료하지 못했어요. 다시 시도해 주세요.";
}
