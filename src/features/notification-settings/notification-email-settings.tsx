"use client";

import { useCallback, useEffect, useState } from "react";

import { Button, ButtonLink } from "@/components/ui/button";
import { CheckboxSquare } from "@/components/ui/checkbox";
import { BasicPopup, EmailVerificationPopup } from "@/components/ui/popup";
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

type ModalStep = "email" | "code" | "success" | null;

export function NotificationEmailSettings() {
  const { authentication, status: authStatus } = useAuthSession();
  const [setting, setSetting] = useState<NotificationEmailSettingResponse | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "saving" | "error">("loading");
  const [pageError, setPageError] = useState("");
  const [modalStep, setModalStep] = useState<ModalStep>(null);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [verification, setVerification] = useState<NotificationEmailVerificationResponse | null>(null);
  const [modalBusy, setModalBusy] = useState(false);
  const [modalError, setModalError] = useState("");

  const load = useCallback(async () => {
    if (!authentication) return;
    setStatus("loading");
    setPageError("");
    try {
      // 현재 수신처와 보관 중인 대체 이메일을 한 번에 불러와 화면 선택 상태를 맞춘다.
      const next = await getNotificationEmailSetting(authentication.accessToken);
      setSetting(next);
      setStatus("ready");
    } catch (cause) {
      setStatus("error");
      setPageError(notificationEmailErrorMessage(cause));
    }
  }, [authentication]);

  useEffect(() => {
    if (authStatus !== "authenticated" || !authentication) return;
    // 인증 상태 반영이 끝난 다음 알림 설정을 불러와 effect 안에서 연속 렌더링을 만들지 않는다.
    void Promise.resolve().then(load);
  }, [authStatus, authentication, load]);

  function openEmailVerification() {
    setEmail("");
    setCode("");
    setVerification(null);
    setModalError("");
    setModalStep("email");
  }

  function closeModal() {
    if (modalBusy) return;
    setModalStep(null);
    setModalError("");
    setVerification(null);
    setCode("");
  }

  async function selectRecipient(recipientType: NotificationEmailRecipientType) {
    if (!authentication || !setting || status === "saving" || setting.recipientType === recipientType) return;
    if (recipientType === "ALTERNATE_EMAIL" && !setting.alternateEmail) {
      openEmailVerification();
      return;
    }

    setStatus("saving");
    setPageError("");
    try {
      // 이미 인증된 두 주소 사이의 선택은 별도 인증 없이 설정 API로만 전환한다.
      const next = await changeNotificationEmailRecipient(authentication.accessToken, recipientType);
      setSetting(next);
      setStatus("ready");
      showToast("알림 수신 이메일을 변경했어요.");
    } catch (cause) {
      setStatus("ready");
      setPageError(notificationEmailErrorMessage(cause));
    }
  }

  async function startVerification() {
    if (!authentication || !isEmail(email) || modalBusy) return;
    setModalBusy(true);
    setModalError("");
    try {
      // 입력한 주소로 인증번호를 발송하고 응답의 만료·재전송 시각으로 다음 화면을 시작한다.
      const next = await startNotificationEmailVerification(authentication.accessToken, email.trim());
      setVerification(next);
      setCode("");
      setModalStep("code");
    } catch (cause) {
      setModalError(notificationEmailErrorMessage(cause));
    } finally {
      setModalBusy(false);
    }
  }

  async function resendVerification() {
    if (!authentication || !verification || modalBusy) return;
    setModalBusy(true);
    setModalError("");
    try {
      // 같은 인증 요청을 재전송하고 새로 받은 제한 시각으로 타이머를 다시 맞춘다.
      const next = await resendNotificationEmailVerification(
        authentication.accessToken,
        verification.verificationId,
      );
      setVerification(next);
      setCode("");
      showToast("인증번호를 다시 보냈어요.");
    } catch (cause) {
      setModalError(notificationEmailErrorMessage(cause));
    } finally {
      setModalBusy(false);
    }
  }

  async function confirmVerification() {
    if (!authentication || !verification || code.length !== 4 || modalBusy) return;
    setModalBusy(true);
    setModalError("");
    try {
      // 인증 성공 응답은 대체 이메일을 즉시 선택한 최신 설정이므로 별도 PATCH 없이 그대로 반영한다.
      const next = await confirmNotificationEmailVerification(
        authentication.accessToken,
        verification.verificationId,
        code,
      );
      setSetting(next);
      setStatus("ready");
      setModalStep("success");
    } catch (cause) {
      if (
        cause instanceof NotificationEmailApiError &&
        (cause.code === "NE005" || cause.code === "NE006")
      ) {
        // 서버가 폐기한 요청은 재사용하지 않고 같은 이메일로 새 인증을 시작할 수 있게 첫 단계로 돌린다.
        setVerification(null);
        setCode("");
        setModalStep("email");
      }
      setModalError(notificationEmailErrorMessage(cause));
    } finally {
      setModalBusy(false);
    }
  }

  if (authStatus === "loading") return <PageState label="로그인 정보를 확인하고 있어요." loading />;
  if (authStatus !== "authenticated" || !authentication) {
    return (
      <PageState label="알림 수신 이메일을 설정하려면 Google 로그인이 필요해요.">
        <ButtonLink href="/auth?returnTo=/my/settings/notifications" size="lg">Google 로그인</ButtonLink>
      </PageState>
    );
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
    <section className="mx-auto w-full max-w-[1180px] px-6 pb-24 pt-10">
      <p className="type-body-8 text-grayscale-500">마이페이지 <span className="mx-2">›</span> <strong className="text-grayscale-700">알림 설정</strong></p>
      <div className="mt-6 rounded-2xl border border-grayscale-100 bg-white p-8 shadow-[0_8px_30px_rgba(31,41,55,0.04)]">
        <h1 className="type-heading-6 text-grayscale-900">알림 설정</h1>
        <h2 className="mt-8 type-heading-9 text-grayscale-800">알림 수신 이메일</h2>

        <div aria-label="알림 수신 이메일 선택" className="mt-5 rounded-2xl bg-grayscale-50 px-6 py-5" role="radiogroup">
          <RecipientRow
            checked={setting.recipientType === "SIGNUP_EMAIL"}
            disabled={status === "saving"}
            email={setting.signupEmail}
            label="가입한 이메일로 받기"
            onSelect={() => void selectRecipient("SIGNUP_EMAIL")}
          />
          <RecipientRow
            actionLabel={setting.alternateEmail ? "이메일 변경" : undefined}
            checked={setting.recipientType === "ALTERNATE_EMAIL"}
            disabled={status === "saving"}
            email={setting.alternateEmail}
            label="다른 이메일로 받기"
            onAction={openEmailVerification}
            onSelect={() => void selectRecipient("ALTERNATE_EMAIL")}
          />
        </div>
        <p className="mt-4 type-body-8 text-grayscale-500">다른 이메일은 인증을 완료한 뒤 알림 수신 주소로 사용할 수 있어요.</p>
        {pageError ? <p aria-live="polite" className="mt-4 rounded-lg bg-[#fff4f4] px-4 py-3 type-body-8 text-[#c63f3f]">{pageError}</p> : null}
      </div>

      {modalStep === "email" ? (
        <ModalBackdrop>
          <EmailVerificationPopup
            busy={modalBusy}
            code={code}
            email={email}
            error={modalError}
            onAction={() => void startVerification()}
            onClose={closeModal}
            onCodeChange={setCode}
            onEmailChange={(value) => { setEmail(value); setModalError(""); }}
            primaryDisabled={!isEmail(email)}
            step="email"
          />
        </ModalBackdrop>
      ) : null}
      {modalStep === "code" && verification ? (
        <VerificationCodeModal
          busy={modalBusy}
          code={code}
          error={modalError}
          expiresAt={verification.expiresAt}
          onClose={closeModal}
          onCodeChange={(value) => { setCode(value); setModalError(""); }}
          onConfirm={() => void confirmVerification()}
          onResend={() => void resendVerification()}
          resendAvailableAt={verification.resendAvailableAt}
        />
      ) : null}
      {modalStep === "success" ? (
        <ModalBackdrop>
          <BasicPopup
            description="인증된 이메일로 공고 소식을 보내드릴게요!"
            onClose={closeModal}
            primaryAction={{ label: "확인", onClick: closeModal }}
            title="이메일 인증 완료!"
          />
        </ModalBackdrop>
      ) : null}
    </section>
  );
}

function RecipientRow({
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
    <div className="flex min-h-11 items-center justify-between gap-6">
      <div className="flex items-center gap-2">
        <CheckboxSquare
          ariaLabel={label}
          checked={checked}
          disabled={disabled}
          onCheckedChange={onSelect}
          role="radio"
        />
        <span className="type-body-6 text-grayscale-700">{label}</span>
      </div>
      <div className="flex items-center gap-4">
        {email ? <span className="type-body-6 text-grayscale-700">{email}</span> : null}
        {onAction ? (
          <button className="type-body-8 text-primary-500 underline" disabled={disabled} onClick={onAction} type="button">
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
  readonly error: string;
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
    <ModalBackdrop>
      <EmailVerificationPopup
        busy={busy}
        code={code}
        email=""
        error={error || (remainingSeconds === 0 ? "인증번호가 만료되었습니다. 재전송해 주세요." : undefined)}
        onAction={onConfirm}
        onClose={onClose}
        onCodeChange={onCodeChange}
        onEmailChange={() => undefined}
        onResend={onResend}
        primaryDisabled={code.length !== 4 || remainingSeconds === 0}
        remainingTime={formatTimer(remainingSeconds)}
        resendDisabled={resendSeconds > 0}
        step="code"
      />
    </ModalBackdrop>
  );
}

function ModalBackdrop({ children }: { readonly children: React.ReactNode }) {
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-6">{children}</div>;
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
  return `${String(minutes).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

function notificationEmailErrorMessage(error: unknown): string {
  if (!(error instanceof NotificationEmailApiError)) return "요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.";
  switch (error.code) {
    case "NE001": return "인증된 다른 이메일이 필요해요.";
    case "NE002": return "가입 이메일과 다른 이메일을 입력해 주세요.";
    case "NE003": return error.retryAfterSeconds ? `${error.retryAfterSeconds}초 후 다시 요청해 주세요.` : "잠시 후 인증번호를 다시 요청해 주세요.";
    case "NE004": return "인증번호를 다시 확인해 주세요.";
    case "NE005": return "인증번호가 만료되었습니다. 재전송해 주세요.";
    case "NE006": return "입력 횟수를 초과했어요. 인증번호를 다시 받아 주세요.";
    default: return error.message || "요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.";
  }
}
