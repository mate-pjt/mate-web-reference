"use client";

import { useState } from "react";
import Link from "@/components/ui/fixture-link";
import { isLiveFixturePath } from "@/data/reference-preview/live-transport";

import { beginSocialAuthentication, type SocialAuthProvider } from "@/data/auth/client";
import { getAuthErrorMessage } from "./auth-error-message";
import { SocialLoginButtons } from "./social-login-buttons";

type GoogleAuthPanelProps = {
  readonly returnTo: string;
  readonly errorCode?: string;
};

export function GoogleAuthPanel({ returnTo, errorCode }: GoogleAuthPanelProps) {
  const [leaving, setLeaving] = useState<SocialAuthProvider | null>(null);
  const [fixtureNotice, setFixtureNotice] = useState(false);

  function start(provider: SocialAuthProvider): void {
    if (isLiveFixturePath(window.location.pathname)) {
      setFixtureNotice(true);
      return;
    }
    setLeaving(provider);
    beginSocialAuthentication(provider, returnTo);
  }

  return (
    <section className={`w-full max-w-[420px] text-center text-[#343a40] ${errorCode || fixtureNotice ? "" : "relative -top-[0.5px]"}`}>
      <h1 className="mb-6 text-[32px] font-bold leading-[45px]">로그인</h1>
      <div className="rounded-[20px] bg-white p-6 shadow-[inset_0_0_0_1px_var(--color-grayscale-200),0_0_40px_#3182f60a]">

      {errorCode ? (
        <div
          className="mb-4 rounded-xl bg-danger-surface px-4 py-3 text-sm leading-5 text-danger"
          role="alert"
        >
          {getAuthErrorMessage(errorCode)}
        </div>
      ) : null}

      <SocialLoginButtons leaving={leaving} onStart={start} />
      {fixtureNotice ? <p role="status" className="mt-4 text-sm leading-5 text-grayscale-600">목 데이터 화면에서는 Google 인증을 요청하지 않아요. <Link className="text-primary-500 underline" href="/preview/live/auth/signup">회원가입 목 화면</Link>에서 다음 단계를 확인할 수 있어요.</p> : null}

      <p className="mt-[30px] text-center text-sm font-medium leading-5 text-grayscale-600">
        간편하게 로그인하고 바로 시작해보세요!
      </p>
      </div>
    </section>
  );
}
