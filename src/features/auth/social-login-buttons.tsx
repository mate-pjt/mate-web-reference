"use client";

import Image from "next/image";

import type { SocialAuthProvider } from "@/data/auth/client";

/** 로그인 방법(Google·네이버) 버튼. 로그인 화면과 회사 초대 화면이 함께 쓴다. */
export function SocialLoginButtons({ leaving = null, onStart }: {
  /** 이동을 시작한 로그인 방법. 값이 있으면 두 버튼을 모두 잠근다. */
  readonly leaving?: SocialAuthProvider | null;
  readonly onStart: (provider: SocialAuthProvider) => void;
}) {
  return (
    <div>
      <button
        className="flex h-14 w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl border border-grayscale-200 bg-white text-base font-bold leading-[22px] text-grayscale-700 hover:bg-grayscale-50 disabled:cursor-wait disabled:opacity-60"
        disabled={leaving !== null}
        onClick={() => onStart("google")}
        type="button"
      >
        <Image alt="" aria-hidden height={20} src="/icon/figma/social-google.png" width={20} />
        {leaving === "google" ? "Google로 이동 중..." : "Google로 로그인"}
      </button>

      <button
        className="mt-[10px] flex h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-provider-naver pr-[13px] pb-[3px] text-base font-bold leading-[22px] text-white hover:opacity-90 disabled:cursor-wait disabled:opacity-60"
        disabled={leaving !== null}
        onClick={() => onStart("naver")}
        type="button"
      >
        <Image alt="" aria-hidden height={18} src="/icon/figma/social-naver.png" width={18} />
        {leaving === "naver" ? "네이버로 이동 중..." : "네이버 로그인"}
      </button>
    </div>
  );
}
