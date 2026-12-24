"use client";

import Image from "next/image";
import Link from "@/components/ui/fixture-link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { CloseIcon } from "@/components/icons";
import { CompanyOnboardingNavigation } from "@/features/company-onboarding/company-onboarding-navigation";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <Suspense><AuthLayoutContent>{children}</AuthLayoutContent></Suspense>;
}

function AuthLayoutContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const companyFromMy = pathname.replace(/^\/preview\/live/, "").startsWith("/auth/company") && searchParams.get("entry") === "my";
  const login = pathname === "/auth" || pathname === "/preview/live/auth";
  if (companyFromMy) return <div data-company-entry="my" className="relative flex min-h-[calc(100dvh-56px)] flex-1 items-center justify-center bg-white px-4 py-6 [&:has([data-registration-step])]:items-start [&:has([data-registration-step])]:pt-[142px] [&:has([data-company-choice])]:items-start [&:has([data-company-choice])]:pt-[142px] [&:has([data-membership-screen]:not([data-membership-status]))]:items-start [&:has([data-membership-screen]:not([data-membership-status]))]:pt-[142px]">
    <div className="absolute inset-x-0 top-0 hidden [div[data-company-entry=my]:has([data-membership-status])>&]:block"><CompanyOnboardingNavigation /></div>
    {children}
  </div>;
  return (
    <div data-company-entry="signup" className="figma-auth-background relative min-h-dvh flex-1">
      <header className={`flex h-14 items-center justify-between px-6 sm:pl-[68px] ${login ? "sm:pr-[67px]" : "sm:pr-[60px]"}`}>
      <Link
        aria-label="Mate 홈으로 이동"
        className="flex items-center gap-[10px]"
        href="/"
      >
        <Image alt="" aria-hidden height={24} src="/icon/mate-brand.svg" width={31.38} />
        <span className={`text-[18.46px] font-bold leading-[22px] ${login ? "text-primary-400" : "text-grayscale-800"}`}>메이트</span>
      </Link>

      <Link
        aria-label="인증 화면 닫기"
        className={`grid place-items-center ${login ? "size-6 text-grayscale-700" : "size-8 text-grayscale-800"}`}
        href="/"
      >
        <CloseIcon className={login ? "size-6" : "size-8"} />
      </Link>
      </header>
      <div className="flex min-h-[calc(100dvh-56px)] w-full items-center justify-center px-4 py-6 has-[[data-signup-attachment]]:pt-0 has-[[data-signup-attachment]]:pb-14">{children}</div>
    </div>
  );
}
