"use client";

import { useEffect, useState } from "react";
import Link from "@/components/ui/fixture-link";
import { RightArrowIcon } from "@/components/icons";
import { FigmaToast } from "@/components/ui/figma-page";
import { EmailVerificationPopup } from "@/components/ui/popup";
import {
  codeMismatch,
  codeMismatchPanelClassName,
  RecipientRow,
  resendComplete,
  validateNotificationEmail,
  verificationComplete,
  verificationToastClassName,
} from "@/features/notification-settings/notification-email-settings";
import { NotificationPreferences } from "@/features/notification-settings/notification-preferences";

const previewEmail = "kig982@naver.com";

export function FigmaNotificationSettings({ frameId = "3139:52591" }: { frameId?: string }) {
  const verified = frameId === "3139:52894";
  const failed = frameId === "3139:52741";
  const isEmail = ["3139:52665", "3139:56482"].includes(frameId);
  const isCode = ["3139:56715", "3139:56956", "3139:52741"].includes(frameId);
  const [recipient, setRecipient] = useState(verified || failed ? "alternate" : "signup");
  const [alternate, setAlternate] = useState(verified || failed ? previewEmail : "");
  const [modal, setModal] = useState<"email" | "code" | null>(isEmail ? "email" : isCode ? "code" : null);
  const [email, setEmail] = useState(frameId === "3139:56482" || isCode ? previewEmail : "");
  const emailValidation = validateNotificationEmail(email);
  const [code, setCode] = useState(frameId === "3139:56956" || failed ? "0000" : "");
  const [error, setError] = useState(failed ? codeMismatch : "");
  const [toast, setToast] = useState(verified ? verificationComplete : failed ? resendComplete : "");
  const selected = modal ? "alternate" : recipient;

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  function reset(next: "email" | null) {
    setModal(next);
    setEmail("");
    setCode("");
    setError("");
    setToast("");
  }

  function verify() {
    if (modal === "email") {
      setModal("code");
      return;
    }
    if (code !== "0000") {
      setError(codeMismatch);
      return;
    }
    setAlternate(email.trim());
    setRecipient("alternate");
    setModal(null);
    setToast(verificationComplete);
  }

  return (
    <div data-figma-screen={frameId} className="min-h-[calc(100dvh-56px)] bg-grayscale-50 px-5 pb-16 pt-[30px] text-grayscale-700">
      <div className="mx-auto max-w-[1180px]">
        <p className="mb-4 flex h-[22px] items-center gap-1 text-base font-medium leading-[22px]">
          <Link href="/preview/my" className="relative top-px w-[70px] shrink-0 text-grayscale-600">마이페이지</Link>
          <RightArrowIcon className="size-4 text-grayscale-600" />
          <strong className="relative top-px text-grayscale-700">알림 설정</strong>
        </p>
        <section className="w-[calc(100%+3px)] rounded-[20px] bg-white p-6 shadow-[0_0_40px_rgba(0,0,0,0.04)]">
          <h1 className="text-lg font-bold leading-[25px] text-[#343a40]">알림 설정</h1>
          <h2 className="relative top-px mt-6 text-base font-bold leading-[22px] text-[#343a40]">알림 수신 이메일</h2>
          <div aria-label="알림 수신 이메일 선택" role="radiogroup" className="mt-4 space-y-4 rounded-2xl bg-grayscale-50 p-6">
            <RecipientRow
              checked={selected === "signup"}
              disabled={false}
              email="mate@pinemes.com"
              label="가입한 이메일로 받기"
              onSelect={() => setRecipient("signup")}
            />
            <RecipientRow
              checked={selected === "alternate"}
              disabled={false}
              email={alternate}
              label="다른 이메일로 받기"
              onAction={alternate ? () => reset("email") : undefined}
              actionLabel="변경"
              onSelect={() => alternate ? setRecipient("alternate") : reset("email")}
            />
          </div>
          <NotificationPreferences preview compactNightTitle={verified} />
        </section>
      </div>
      {modal && (
        <EmailVerificationPopup
          key={modal}
          step={modal}
          code={code}
          email={email}
          error={modal === "email" ? emailValidation.error : error}
          onAction={verify}
          onClose={() => reset(null)}
          onCodeChange={value => { setCode(value); setError(""); }}
          onEmailChange={setEmail}
          onResend={() => { setCode(""); setError(""); setToast(resendComplete); }}
          panelClassName={modal === "code" && error ? codeMismatchPanelClassName : undefined}
          primaryDisabled={modal === "email" ? !emailValidation.valid : code.length !== 4 || Boolean(error)}
          remainingTime="02 :59"
        />
      )}
      {toast && <FigmaToast className={verificationToastClassName}>{toast}</FigmaToast>}
    </div>
  );
}
