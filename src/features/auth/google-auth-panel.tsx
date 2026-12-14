"use client";

import Image from "next/image";
import { useState } from "react";
import Link from "@/components/ui/fixture-link";
import { isLiveFixturePath } from "@/data/reference-preview/live-transport";

import { beginSocialAuthentication, type SocialAuthProvider } from "@/data/auth/client";
import { getAuthErrorMessage } from "./auth-error-message";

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

      <div>
        <button
          className="flex h-14 w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl border border-grayscale-200 bg-white text-base font-bold leading-[22px] text-grayscale-700 hover:bg-grayscale-50 disabled:cursor-wait disabled:opacity-60"
          disabled={leaving !== null}
          onClick={() => start("google")}
          type="button"
        >
          <Image alt="" aria-hidden height={20} src="/icon/figma/social-google.png" width={20} />
          {leaving === "google" ? "Google로 이동 중..." : "Google로 로그인"}
        </button>

        <button
          className="mt-[10px] flex h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-provider-naver pr-[13px] pb-[3px] text-base font-bold leading-[22px] text-white hover:opacity-90 disabled:cursor-wait disabled:opacity-60"
          disabled={leaving !== null}
          onClick={() => start("naver")}
          type="button"
        >
          <Image alt="" aria-hidden height={18} src="/icon/figma/social-naver.png" width={18} />
          {leaving === "naver" ? "네이버로 이동 중..." : "네이버 로그인"}
        </button>
      </div>
      {fixtureNotice ? <p role="status" className="mt-4 text-sm leading-5 text-grayscale-600">목 데이터 화면에서는 Google 인증을 요청하지 않아요. <Link className="text-primary-500 underline" href="/preview/live/auth/signup">회원가입 목 화면</Link>에서 다음 단계를 확인할 수 있어요.</p> : null}

      <p className="mt-[30px] text-center text-sm font-medium leading-5 text-grayscale-600">
        간편하게 로그인하고 바로 시작해보세요!
      </p>
      </div>
    </section>
  );
}
