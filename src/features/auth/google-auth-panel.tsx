"use client";

import Image from "next/image";
import { useState } from "react";

import { beginGoogleAuthentication } from "@/data/auth/client";
import { getAuthErrorMessage } from "./auth-error-message";

type GoogleAuthPanelProps = {
  readonly returnTo: string;
  readonly errorCode?: string;
};

export function GoogleAuthPanel({ returnTo, errorCode }: GoogleAuthPanelProps) {
  const [leaving, setLeaving] = useState(false);

  function startGoogle(): void {
    setLeaving(true);
    beginGoogleAuthentication(returnTo);
  }

  return (
    <section className="w-full max-w-[440px] rounded-2xl border border-grayscale-100 bg-white p-8 shadow-[var(--shadow-floating)]">
      <div className="text-center">
        <h1 className="type-heading-3 text-grayscale-900">Mate 시작하기</h1>
        <p className="mt-3 type-body-8 text-grayscale-600">
          로그인과 회원가입을 한 번에 진행해요.
        </p>
      </div>

      {errorCode ? (
        <div
          className="mt-6 rounded-xl bg-danger-surface px-4 py-3 type-body-8 text-danger"
          role="alert"
        >
          {getAuthErrorMessage(errorCode)}
        </div>
      ) : null}

      <div className="mt-8 space-y-3">
        <button
          className="flex h-14 w-full cursor-pointer items-center justify-center gap-3 rounded-xl border border-grayscale-200 bg-white type-body-2 text-grayscale-900 hover:bg-grayscale-50 disabled:cursor-wait disabled:opacity-60"
          disabled={leaving}
          onClick={startGoogle}
          type="button"
        >
          <Image alt="" aria-hidden height={24} src="/icon/social/google.svg" width={24} />
          {leaving ? "Google로 이동 중..." : "Google로 계속하기"}
        </button>

        <button
          aria-describedby="naver-coming-soon"
          className="flex h-14 w-full cursor-not-allowed items-center justify-center gap-3 rounded-xl bg-provider-naver type-body-2 text-white opacity-40"
          disabled
          type="button"
        >
          <Image alt="" aria-hidden height={24} src="/icon/social/naver.svg" width={24} />
          Naver로 계속하기
        </button>
        <p className="text-center type-caption-3 text-grayscale-500" id="naver-coming-soon">
          Naver 로그인은 준비 중이에요.
        </p>
      </div>

      <p className="mt-8 text-center type-caption-3 text-grayscale-500">
        Google 인증 후 필수 약관을 확인하고 가입을 완료할 수 있어요.
      </p>
    </section>
  );
}
