import type { AuthenticationResponse, SocialSignupContextResponse } from "@/data/auth/api-types";
import type { NotificationEmailSettingResponse, NotificationEmailVerificationResponse } from "@/data/notification-email-settings/api-types";
import { LIVE_FIXTURE_TOKEN, type LiveFixtureHandler } from "@/data/reference-preview/live-transport";
import { signupInputError } from "@/features/auth/signup-validation";

const SIGNUP_EMAIL = "mate@pinemes.com";
const FLOW_ID = "00000000-0000-4000-8000-000000000123";
const SETTINGS = "/api/v1/me/notification-email-settings";
const VERIFICATIONS = "/api/v1/me/notification-email-verifications";
const MATCHED = "/api/v1/me/matched-bid-notice-email-settings";
const NOTIFICATION_SETTINGS = "/api/v1/me/notification-settings";
const FEEDBACK = "/api/v1/feedback";
const WITHDRAWAL = "/api/v1/me/withdrawal";
const SIGNUP = "/api/v1/auth/social-signups";

/** Isolated visual/interaction fixtures. No network, storage, real mail, or missing-API success. */
export function createAccountFixtureHandler(scenario: string, requiresManagerTransfer: () => boolean = () => false): LiveFixtureHandler {
  let alternateEmail = scenario === "email-alternate" ? "alternate@example.com" : null;
  let recipientType: NotificationEmailSettingResponse["recipientType"] = alternateEmail ? "ALTERNATE_EMAIL" : "SIGNUP_EMAIL";
  let matched = scenario !== "matched-off";
  let changedAt: string | null = null;
  let detailAlertsChangedAt: string | null = null;
  let nightAlertsChangedAt: string | null = null;
  let detailAlertsEnabled = true;
  let nightAlertsEnabled = false;
  let verification: (NotificationEmailVerificationResponse & { email: string; failedAttempts: number }) | null = null;
  let verificationSequence = 0;
  const opinions = new Map<string, string>();
  let failedOnce = false;
  let agreementVersion = "fixture-v1";
  let signupCompleted = false;
  const expiresAt = new Date(Date.now() + 30 * 60_000).toISOString();
  const success = (data: unknown) => Response.json({ isSuccess: true, data });
  const error = (status: number, code: string, message: string, retryAfterSeconds?: number) =>
    Response.json({ isSuccess: false, code, message, ...(retryAfterSeconds === undefined ? {} : { retryAfterSeconds }) }, { status });
  const setting = (): NotificationEmailSettingResponse => ({
    signupEmail: SIGNUP_EMAIL, alternateEmail, recipientType,
    recipientEmail: recipientType === "ALTERNATE_EMAIL" && alternateEmail ? alternateEmail : SIGNUP_EMAIL,
  });
  const createVerification = (email: string): NotificationEmailVerificationResponse => {
    verificationSequence++;
    verification = {
      verificationId: `00000000-0000-4000-8000-${String(verificationSequence).padStart(12, "0")}`,
      expiresAt: new Date(Date.now() + (scenario === "otp-expired" ? -1 : 180_000)).toISOString(),
      resendAvailableAt: new Date(Date.now() + (scenario === "otp-resend" ? 0 : 60_000)).toISOString(),
      email, failedAttempts: 0,
    };
    return { verificationId: verification.verificationId, expiresAt: verification.expiresAt, resendAvailableAt: verification.resendAvailableAt };
  };
  return async (url, init) => {
    const method = (init.method ?? "GET").toUpperCase();
    if (![SETTINGS, VERIFICATIONS, MATCHED, NOTIFICATION_SETTINGS, FEEDBACK, WITHDRAWAL, SIGNUP, `${SIGNUP}/current`].includes(url.pathname) && !url.pathname.startsWith(`${VERIFICATIONS}/`)) return null;
    let body: Record<string, unknown> = {};
    if (init.body !== undefined && init.body !== null) {
      if (typeof init.body !== "string") return error(400, "C001", "JSON 요청 본문이 필요합니다.");
      try { body = JSON.parse(init.body) as Record<string, unknown>; }
      catch { return error(400, "C001", "JSON 요청 본문이 올바르지 않습니다."); }
      if (!body || typeof body !== "object" || Array.isArray(body)) return error(400, "C001", "JSON 객체가 필요합니다.");
    }
    if (url.pathname === FEEDBACK && method === "POST") {
      const message = typeof body.message === "string" ? body.message.trim() : "";
      if (!message || Array.from(message).length > 2000 || message.includes("\0") || !message.isWellFormed()) return error(400, "C001", "의견 내용을 확인해 주세요.");
      const key = new Headers(init.headers).get("Idempotency-Key");
      if (key) {
        if (opinions.has(key) && opinions.get(key) !== message) return error(409, "C007", "같은 요청 키로 보낸 의견이 다릅니다.");
        opinions.set(key, message);
      }
      return Response.json({ isSuccess: true }, { status: 201 });
    }
    if (url.pathname === WITHDRAWAL && method === "POST") {
      if (Object.keys(body).length !== 2 || body.acknowledged !== true || body.confirmation !== "확인했어요") return error(400, "C001", "탈퇴 확인 문구를 확인해 주세요.");
      if (requiresManagerTransfer()) return error(409, "CM006", "다른 팀원에게 관리자 권한을 넘겨 주세요.");
      return Response.json({ isSuccess: true });
    }
    if (url.pathname === SETTINGS) {
      if (method === "GET") {
        if (scenario === "email-load-error" && !failedOnce) { failedOnce = true; return error(503, "FIXTURE_ERROR", "이메일 설정 조회 실패를 재현합니다."); }
        return success(setting());
      }
      if (method === "PATCH") {
        if (scenario === "email-save-error") return error(503, "FIXTURE_ERROR", "설정 저장 실패를 재현합니다.");
        if (!["SIGNUP_EMAIL", "ALTERNATE_EMAIL"].includes(String(body.recipientType))) return error(400, "C001", "수신 이메일 종류가 올바르지 않습니다.");
        if (body.recipientType === "ALTERNATE_EMAIL" && !alternateEmail) return error(409, "NE001", "인증된 다른 이메일이 필요합니다.");
        recipientType = body.recipientType as NotificationEmailSettingResponse["recipientType"];
        return success(setting());
      }
      return null;
    }
    if (url.pathname === MATCHED) {
      if (method === "GET") return success({ enabled: matched, changedAt });
      if (method !== "PATCH") return null;
      if (typeof body.enabled !== "boolean") return error(400, "C001", "수신 여부가 필요합니다.");
      if (scenario === "matched-save-error") return error(503, "FIXTURE_ERROR", "설정 저장 실패를 재현합니다.");
      if (matched !== body.enabled) changedAt = new Date().toISOString();
      matched = body.enabled;
      return success({ enabled: matched, changedAt });
    }
    if (url.pathname === NOTIFICATION_SETTINGS) {
      if (method === "GET") return success({ detailAlertsEnabled, nightAlertsEnabled, detailAlertsChangedAt, nightAlertsChangedAt });
      if (method !== "PATCH") return null;
      const { detailAlertsEnabled: detail, nightAlertsEnabled: night } = body;
      if ((detail === undefined && night === undefined) ||
          (detail !== undefined && typeof detail !== "boolean") ||
          (night !== undefined && typeof night !== "boolean")) {
        return error(400, "C001", "상세 또는 야간 알림 수신 여부를 선택해 주세요.");
      }
      const now = new Date().toISOString();
      if (detail !== undefined && detail !== detailAlertsEnabled) detailAlertsChangedAt = now;
      if (night !== undefined && night !== nightAlertsEnabled) nightAlertsChangedAt = now;
      detailAlertsEnabled = detail ?? detailAlertsEnabled;
      nightAlertsEnabled = night ?? nightAlertsEnabled;
      return success({ detailAlertsEnabled, nightAlertsEnabled, detailAlertsChangedAt, nightAlertsChangedAt });
    }
    if (url.pathname === VERIFICATIONS && method === "POST") {
      if (typeof body.email !== "string" || body.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email)) return error(400, "C001", "이메일 주소가 올바르지 않습니다.");
      if (body.email.toLowerCase() === SIGNUP_EMAIL) return error(400, "NE002", "가입 이메일과 다른 이메일을 입력해 주세요.");
      const seconds = verification ? Math.ceil((Date.parse(verification.resendAvailableAt) - Date.now()) / 1000) : 0;
      if (seconds > 0) return error(429, "NE003", "잠시 후 인증번호를 다시 요청해 주세요.", seconds);
      return success(createVerification(body.email));
    }
    const action = new RegExp(`^${VERIFICATIONS}/([^/]+)/(resend|confirm)$`).exec(url.pathname);
    if (action && method === "POST") {
      if (!verification || verification.verificationId !== action[1]) return error(400, "NE004", "이메일 인증 요청 또는 인증번호가 올바르지 않습니다.");
      if (action[2] === "resend") {
        const seconds = Math.ceil((Date.parse(verification.resendAvailableAt) - Date.now()) / 1000);
        if (seconds > 0) return error(429, "NE003", "잠시 후 인증번호를 다시 요청해 주세요.", seconds);
        return success(createVerification(verification.email));
      }
      if (typeof body.code !== "string" || !/^[0-9]{4}$/.test(body.code)) return error(400, "C001", "인증번호 네 자리가 필요합니다.");
      if (Date.parse(verification.expiresAt) <= Date.now()) return error(410, "NE005", "이메일 인증번호가 만료되었습니다.");
      if (scenario === "otp-attempts" || verification.failedAttempts >= 5) return error(429, "NE006", "인증번호 입력 횟수를 초과했습니다.");
      if (body.code !== "1234" || scenario === "otp-error") {
        verification.failedAttempts++;
        return verification.failedAttempts >= 5 ? error(429, "NE006", "인증번호 입력 횟수를 초과했습니다.") : error(400, "NE004", "이메일 인증 요청 또는 인증번호가 올바르지 않습니다.");
      }
      alternateEmail = verification.email;
      recipientType = "ALTERNATE_EMAIL";
      verification = null;
      return success(setting());
    }
    if (url.pathname === `${SIGNUP}/current` && method === "GET") {
      if (url.searchParams.get("flowId") !== FLOW_ID || signupCompleted) return error(410, "SOCIAL_SIGNUP_INVALID", "가입 시도를 확인할 수 없습니다.");
      if (scenario === "signup-expired") return error(410, "SOCIAL_SIGNUP_EXPIRED", "가입 시도가 만료되었습니다.");
      const context: SocialSignupContextResponse = {
        verifiedEmail: SIGNUP_EMAIL, suggestedName: scenario === "signup-empty" ? null : "김용찬", profileImageUrl: null, expiresAt,
        requiredAgreements: [
          { code: "TERMS_OF_SERVICE", version: agreementVersion, title: "서비스 이용약관", content: null },
          { code: "PRIVACY_POLICY", version: agreementVersion, title: "개인정보처리방침", content: null },
        ],
      };
      return success(context);
    }
    if (url.pathname === SIGNUP && method === "POST") {
      if (url.searchParams.get("flowId") !== FLOW_ID || signupCompleted) return error(410, "SOCIAL_SIGNUP_INVALID", "가입 시도를 확인할 수 없습니다.");
      if (scenario === "signup-expired") return error(410, "SOCIAL_SIGNUP_EXPIRED", "가입 시도가 만료되었습니다.");
      if (scenario === "signup-agreement-mismatch" && !failedOnce) { failedOnce = true; agreementVersion = "fixture-v2"; return error(409, "SOCIAL_SIGNUP_AGREEMENT_MISMATCH", "필수 약관이 변경되었습니다."); }
      if (typeof body.name !== "string" || !body.name.trim() || body.name.trim().length > 50) return error(400, "C001", "이름을 확인해 주세요.");
      if ((body.birthDate !== undefined && typeof body.birthDate !== "string") || (body.mobilePhone !== undefined && typeof body.mobilePhone !== "string")) return error(400, "C001", "가입 정보 형식이 올바르지 않습니다.");
      const profileError = signupInputError(body.name, body.birthDate as string | undefined ?? "", body.mobilePhone as string | undefined ?? "");
      if (profileError) return error(400, "C001", profileError);
      const agreements = body.agreementAcceptances;
      if (!Array.isArray(agreements) || agreements.length !== 2 || !["TERMS_OF_SERVICE", "PRIVACY_POLICY"].every(code => agreements.some(item => item && item.code === code && item.version === agreementVersion))) return error(409, "SOCIAL_SIGNUP_AGREEMENT_MISMATCH", "필수 약관을 확인해 주세요.");
      signupCompleted = true;
      const authentication: AuthenticationResponse = {
        accessToken: LIVE_FIXTURE_TOKEN, tokenType: "Bearer", expiresInSeconds: 3600,
        account: { id: 42, email: SIGNUP_EMAIL }, companyContext: null,
        companyOnboarding: { status: "NOT_STARTED", availableActions: ["START_NOW", "FIND_COMPANY", "REGISTER_COMPANY"] },
      };
      return success(authentication);
    }
    return null;
  };
}
