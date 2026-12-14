"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { NotificationPreferences } from "./notification-preferences";
import Link from "@/components/ui/fixture-link";
import { RightArrowIcon } from "@/components/icons";
import { FigmaToast } from "@/components/ui/figma-page";

import { Button, ButtonLink } from "@/components/ui/button";
import { CheckboxSquare } from "@/components/ui/checkbox";
import { EmailVerificationPopup } from "@/components/ui/popup";
import { showToast } from "@/components/ui/toast";
import type {
  NotificationEmailRecipientType,
  NotificationEmailSettingResponse,
  NotificationEmailVerificationResponse,
} from "@/data/notification-email-settings/api-types";
import {
  changeNotificationEmailRecipient,
  confirmNotificationEmailVerification,
  getNotificationEmailSetting,
  NotificationEmailApiError,
  resendNotificationEmailVerification,
  startNotificationEmailVerification,
} from "@/data/notification-email-settings/client";
import { useAuthSession } from "@/features/auth/session/auth-session-provider";

export const codeMismatch = "인증번호를 다시 확인해 주세요.";
export const codeMismatchPanelClassName = "lg:-translate-x-[3px]";
export const verificationComplete = "인증이 완료되었어요!";
export const resendComplete = "인증번호 재전송 완료!";
export const verificationToastClassName = "pointer-events-none z-[80]! w-max max-w-[calc(100%-24px)] bg-[#212529]! leading-[25px]! [@media(max-height:720px)]:bottom-1! [@media(max-height:720px)]:h-9!";

type ModalStep = "email" | "code" | null;
type ModalError = { message: string; code?: string } | null;

export function NotificationEmailSettings() {
  const { authentication, status: authStatus } = useAuthSession();
  if (authStatus === "loading") return <PageState label="로그인 정보를 확인하고 있어요." loading />;
  if (authStatus !== "authenticated" || !authentication) {
    return <PageState label="알림 수신 이메일을 설정하려면 Google 로그인이 필요해요."><ButtonLink href="/auth?returnTo=/my/settings/notifications" size="lg">Google 로그인</ButtonLink></PageState>;
  }
  return <AccountNotificationEmailSettings key={authentication.account.id} authentication={authentication} />;
}

function AccountNotificationEmailSettings({ authentication }: { authentication: NonNullable<ReturnType<typeof useAuthSession>["authentication"]> }) {
  const active = useRef(false);
  const latestAuthentication = useRef(authentication);
  useEffect(() => { latestAuthentication.current = authentication; }, [authentication]);
  const loadVersion = useRef(0);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const [setting, setSetting] = useState<NotificationEmailSettingResponse | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "saving" | "error">("loading");
  const [pageError, setPageError] = useState("");
  const [modalStep, setModalStep] = useState<ModalStep>(null);
  const [feedbackToast, setFeedbackToast] = useState("");
  useEffect(() => {
    if (!feedbackToast) return;
    const timer = setTimeout(() => setFeedbackToast(""), 5000);
    return () => clearTimeout(timer);
  }, [feedbackToast]);
  const [email, setEmail] = useState("");
  const emailValidation = validateNotificationEmail(email);
  const [code, setCode] = useState("");
  const [verification, setVerification] = useState<NotificationEmailVerificationResponse | null>(null);
  const [modalBusy, setModalBusy] = useState(false);
  const [modalError, setModalError] = useState<ModalError>(null);

  const load = useCallback(async () => {
    if (!active.current) return;
    const version = ++loadVersion.current;
    setStatus("loading");
    setPageError("");
    try {
      // 현재 수신처와 보관 중인 대체 이메일을 한 번에 불러와 화면 선택 상태를 맞춘다.
      const next = await getNotificationEmailSetting(latestAuthentication.current.accessToken);
      if (!active.current || version !== loadVersion.current) return;
      setSetting(next);
      setStatus("ready");
    } catch (cause) {
      if (!active.current || version !== loadVersion.current) return;
      setStatus("error");
      setPageError(notificationEmailErrorMessage(cause));
    }
  }, []);

  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  function openEmailVerification() {
    setFeedbackToast("");
    setEmail("");
    setCode("");
    setVerification(null);
    setModalError(null);
    setModalStep("email");
  }

  function closeModal() {
    if (modalBusy) return;
    setFeedbackToast("");
    setModalStep(null);
    setModalError(null);
    setVerification(null);
    setCode("");
  }

  async function selectRecipient(recipientType: NotificationEmailRecipientType) {
    if (!authentication || !setting || status === "saving" || setting.recipientType === recipientType) return;
    if (recipientType === "ALTERNATE_EMAIL" && !setting.alternateEmail) {
      openEmailVerification();
      return;
    }

    loadVersion.current++;
    setStatus("saving");
    setPageError("");
    try {
      // 이미 인증된 두 주소 사이의 선택은 별도 인증 없이 설정 API로만 전환한다.
      const next = await changeNotificationEmailRecipient(authentication.accessToken, recipientType);
      if (!active.current) return;
      setSetting(next);
      setStatus("ready");
      showToast("알림 수신 이메일을 변경했어요.");
    } catch (cause) {
      if (!active.current) return;
      setStatus("ready");
      setPageError(notificationEmailErrorMessage(cause));
    }
  }

  async function startVerification() {
    if (!authentication || !emailValidation.valid || modalBusy) return;
    setModalBusy(true);
    setModalError(null);
    try {
      // 입력한 주소로 인증번호를 발송하고 응답의 만료·재전송 시각으로 다음 화면을 시작한다.
      const next = await startNotificationEmailVerification(authentication.accessToken, email.trim());
      if (!active.current) return;
      setVerification(next);
      setCode("");
      setModalStep("code");
    } catch (cause) {
      if (!active.current) return;
      setModalError({ message: notificationEmailErrorMessage(cause) });
    } finally {
      if (active.current) setModalBusy(false);
    }
  }

  function handleVerificationError(cause: unknown, action: "resend" | "confirm") {
    if (!active.current) return;
    const errorCode = cause instanceof NotificationEmailApiError ? cause.code : undefined;
    const invalidResend = action === "resend" && errorCode === "NE004";
    if (invalidResend || errorCode === "NE005" || errorCode === "NE006") {
      // 폐기된 요청은 재전송할 수 없어 입력한 주소를 유지한 채 새 인증을 시작한다.
      setVerification(null);
      setCode("");
      setFeedbackToast("");
      setModalStep("email");
    }
    setModalError({
      message: invalidResend ? "인증 요청이 유효하지 않아요. 인증번호를 다시 받아 주세요." : notificationEmailErrorMessage(cause),
      code: errorCode,
    });
  }

  async function resendVerification() {
    if (!authentication || !verification || modalBusy) return;
    setModalBusy(true);
    setModalError(null);
    try {
      // 같은 인증 요청을 재전송하고 새로 받은 제한 시각으로 타이머를 다시 맞춘다.
      const next = await resendNotificationEmailVerification(
        authentication.accessToken,
        verification.verificationId,
      );
      if (!active.current) return;
      setVerification(next);
      setCode("");
      setFeedbackToast(resendComplete);
    } catch (cause) {
      handleVerificationError(cause, "resend");
    } finally {
      if (active.current) setModalBusy(false);
    }
  }

  async function confirmVerification() {
    if (!authentication || !verification || code.length !== 4 || modalBusy) return;
    setModalBusy(true);
    setModalError(null);
    try {
      // 인증 성공 응답은 대체 이메일을 즉시 선택한 최신 설정이므로 별도 PATCH 없이 그대로 반영한다.
      const next = await confirmNotificationEmailVerification(
        authentication.accessToken,
        verification.verificationId,
        code,
      );
      if (!active.current) return;
      loadVersion.current++;
      setSetting(next);
      setStatus("ready");
      setModalStep(null);
      setFeedbackToast(verificationComplete);
    } catch (cause) {
      handleVerificationError(cause, "confirm");
    } finally {
      if (active.current) setModalBusy(false);
    }
  }

  if (status === "loading" && !setting) return <PageState label="알림 설정을 불러오고 있어요." loading />;
  if (!setting) {
    return (
      <PageState label={pageError || "알림 설정을 불러오지 못했어요."}>
        <Button onClick={() => void load()} size="lg">다시 불러오기</Button>
      </PageState>
    );
  }

  return (
    <section className="min-h-[calc(100dvh-56px)] bg-grayscale-50 px-5 pb-16 pt-[30px]">
      <div className="mx-auto w-full max-w-[1180px]">
      <p className="mb-4 flex h-[22px] items-center gap-1 text-base font-medium leading-[22px]"><Link href="/my" className="relative top-px w-[70px] shrink-0 text-grayscale-600">마이페이지</Link><RightArrowIcon className="size-4 text-grayscale-600" /><strong className="relative top-px text-grayscale-700">알림 설정</strong></p>
      <div className="w-[calc(100%+3px)] rounded-[20px] bg-white p-6 shadow-[0_0_40px_rgba(0,0,0,0.04)]">
        <h1 className="text-lg font-bold leading-[25px] text-[#343a40]">알림 설정</h1>
        <h2 className="relative top-px mt-6 text-base font-bold leading-[22px] text-[#343a40]">알림 수신 이메일</h2>

        <div aria-label="알림 수신 이메일 선택" className="mt-4 space-y-4 rounded-2xl bg-grayscale-50 p-6" role="radiogroup">
          <RecipientRow
            checked={modalStep === null && setting.recipientType === "SIGNUP_EMAIL"}
            disabled={status === "saving"}
            email={setting.signupEmail}
            label="가입한 이메일로 받기"
            onSelect={() => void selectRecipient("SIGNUP_EMAIL")}
          />
          <RecipientRow
            actionLabel={setting.alternateEmail ? "변경" : undefined}
            checked={modalStep !== null || setting.recipientType === "ALTERNATE_EMAIL"}
            disabled={status === "saving"}
            email={setting.alternateEmail}
            label="다른 이메일로 받기"
            onAction={setting.alternateEmail ? openEmailVerification : undefined}
            onSelect={() => void selectRecipient("ALTERNATE_EMAIL")}
          />
        </div>
        <NotificationPreferences />
        {pageError ? <p aria-live="polite" className="mt-4 rounded-lg bg-[#fff4f4] px-4 py-3 type-body-8 text-[#c63f3f]">{pageError}</p> : null}
      </div>
      </div>

      {modalStep === "email" ? (
          <EmailVerificationPopup
            busy={modalBusy}
            code={code}
            email={email}
            error={emailValidation.error ?? modalError?.message}
            onAction={() => void startVerification()}
            onClose={closeModal}
            onCodeChange={setCode}
            onEmailChange={(value) => { setEmail(value); setModalError(null); }}
            primaryDisabled={!emailValidation.valid}
            step="email"
          />
      ) : null}
      {modalStep === "code" && verification ? (
        <VerificationCodeModal
          key={verification.expiresAt}
          busy={modalBusy}
          code={code}
          error={modalError}
          expiresAt={verification.expiresAt}
          onClose={closeModal}
          onCodeChange={(value) => { setCode(value); setModalError(null); }}
          onConfirm={() => void confirmVerification()}
          onResend={() => void resendVerification()}
          resendAvailableAt={verification.resendAvailableAt}
        />
      ) : null}
      {feedbackToast ? <FigmaToast className={verificationToastClassName}>{feedbackToast}</FigmaToast> : null}
    </section>
  );
}

export function RecipientRow({
  actionLabel,
  checked,
  disabled,
  email,
  label,
  onAction,
  onSelect,
}: {
  readonly actionLabel?: string;
  readonly checked: boolean;
  readonly disabled: boolean;
  readonly email: string | null;
  readonly label: string;
  readonly onAction?: () => void;
  readonly onSelect: () => void;
}) {
  return (
    <div className="flex min-h-[22px] flex-wrap items-center justify-between gap-2 sm:gap-6">
      <label className="flex cursor-pointer items-center gap-2">
        <CheckboxSquare
          className="size-5! p-0! [&>span]:scale-[0.833333] [&>span]:border-2"
          ariaLabel={label}
          checked={checked}
          disabled={disabled}
          onCheckedChange={onSelect}
          role="radio"
        />
        <span className="relative top-px text-base font-semibold leading-[22px] text-grayscale-700">{label}</span>
      </label>
      <div className="flex min-w-0 items-center gap-2">
        {email ? <span className={`relative top-px wrap-anywhere text-base font-semibold leading-[22px] ${checked ? "text-grayscale-700" : "text-grayscale-500"}`}>{email}</span> : null}
        {onAction ? (
          <button className="h-8 w-[49px] shrink-0 rounded-lg border border-grayscale-200 bg-white text-sm font-medium leading-5 text-grayscale-600" disabled={disabled} onClick={onAction} type="button">
            {actionLabel ?? "인증하기"}
          </button>
        ) : null}
      </div>
    </div>
  );
}

function VerificationCodeModal({
  busy,
  code,
  error,
  expiresAt,
  onClose,
  onCodeChange,
  onConfirm,
  onResend,
  resendAvailableAt,
}: {
  readonly busy: boolean;
  readonly code: string;
  readonly error: ModalError;
  readonly expiresAt: string;
  readonly onClose: () => void;
  readonly onCodeChange: (code: string) => void;
  readonly onConfirm: () => void;
  readonly onResend: () => void;
  readonly resendAvailableAt: string;
}) {
  const now = useClock();
  const remainingSeconds = secondsUntil(expiresAt, now);
  const resendSeconds = secondsUntil(resendAvailableAt, now);

  return (
      <EmailVerificationPopup
        busy={busy}
        code={code}
        email=""
        error={remainingSeconds === 0 && (!error || error.code === "NE004") ? "인증번호가 만료되었습니다. 재전송해 주세요." : error?.message}
        onAction={onConfirm}
        onClose={onClose}
        onCodeChange={onCodeChange}
        onEmailChange={() => undefined}
        onResend={onResend}
        panelClassName={remainingSeconds > 0 && error?.code === "NE004" ? codeMismatchPanelClassName : undefined}
        primaryDisabled={code.length !== 4 || remainingSeconds === 0 || error?.code === "NE004"}
        remainingTime={formatTimer(remainingSeconds)}
        resendDisabled={resendSeconds > 0}
        step="code"
      />
  );
}

function PageState({ children, label, loading = false }: { readonly children?: React.ReactNode; readonly label: string; readonly loading?: boolean }) {
  return (
    <section className="mx-auto mt-16 w-full max-w-[560px] rounded-2xl bg-grayscale-50 px-8 py-12 text-center">
      {loading ? <span aria-hidden className="mx-auto mb-5 block size-9 animate-spin rounded-full border-4 border-primary-200 border-t-primary-400" /> : null}
      <p className="type-body-6 text-grayscale-700">{label}</p>
      {children ? <div className="mt-6">{children}</div> : null}
    </section>
  );
}

function useClock(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

function secondsUntil(value: string, now: number): number {
  return Math.max(0, Math.ceil((new Date(value).getTime() - now) / 1000));
}

function formatTimer(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, "0")} :${String(seconds % 60).padStart(2, "0")}`;
}

export function validateNotificationEmail(value: string) {
  const normalized = value.trim().toLowerCase();
  const valid = normalized.length <= 254 && /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(normalized);
  return { valid, error: normalized && !valid ? "이메일 주소를 다시 확인해 주세요." : undefined };
}

function notificationEmailErrorMessage(error: unknown): string {
  if (!(error instanceof NotificationEmailApiError)) return "요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.";
  switch (error.code) {
    case "NE001": return "인증된 다른 이메일이 필요해요.";
    case "NE002": return "가입 이메일과 다른 이메일을 입력해 주세요.";
    case "NE003": return error.retryAfterSeconds ? `${error.retryAfterSeconds}초 후 다시 요청해 주세요.` : "잠시 후 인증번호를 다시 요청해 주세요.";
    case "NE004": return codeMismatch;
    case "NE005": return "인증번호가 만료되었습니다. 재전송해 주세요.";
    case "NE006": return "입력 횟수를 초과했어요. 인증번호를 다시 받아 주세요.";
    default: return error.message || "요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.";
  }
}
