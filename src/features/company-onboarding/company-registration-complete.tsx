"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Image from "@/components/ui/figma-image";
import { Button, ButtonLink } from "@/components/ui/button";
import type { RegistrationManualProfile } from "@/data/company-profile/registration-manual-profile";
import { useAuthSession } from "@/features/auth/session/auth-session-provider";
import { showOnboardingWelcome } from "@/features/auth/onboarding-welcome";
import { useRouter } from "@/lib/fixture-aware-router";
import { RegistrationManualSave } from "./company-manual-performance";

export function CompanyRegistrationComplete({ companyId, companyName, draft, sessionRefreshing = false }: {
  companyId: number;
  companyName: string | null;
  draft: RegistrationManualProfile | null;
  sessionRefreshing?: boolean;
}) {
  const searchParams = useSearchParams();
  const { authentication, refreshAuthentication } = useAuthSession();
  const [retrying, setRetrying] = useState(false);
  const [error, setError] = useState("");
  const ready = authentication?.companyContext?.companyId === companyId;
  async function retrySession() {
    if (retrying || sessionRefreshing) return;
    setRetrying(true);
    setError("");
    try {
      const next = await refreshAuthentication();
      if (next.companyContext?.companyId !== companyId) setError("등록한 회사의 소속 정보를 아직 확인하지 못했어요. 잠시 후 다시 확인해 주세요.");
    } catch {
      setError("로그인 정보를 갱신하지 못했어요. 다시 확인해 주세요.");
    } finally { setRetrying(false); }
  }
  if (!ready || sessionRefreshing) return <div data-registration-complete className="text-center">
    <p className="text-xl font-bold leading-7">회사 등록은 완료됐어요.</p>
    <p className="mt-3 text-base text-grayscale-600" role="status">{sessionRefreshing || retrying ? "등록한 회사의 로그인 정보를 확인하고 있어요." : "입력한 정보를 마저 저장하려면 로그인 정보를 갱신해야 해요."}</p>
    {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
    {!sessionRefreshing && <Button className="mt-6" disabled={retrying} onClick={() => void retrySession()}>{retrying ? "확인 중..." : "로그인 정보 다시 확인"}</Button>}
  </div>;
  if (searchParams.get("entry") !== "my") return <div data-registration-complete><RegistrationManualSave companyId={companyId} draft={draft} hideSavedNotice><SignupRegistrationFinished /></RegistrationManualSave></div>;
  return <div data-registration-complete className="mx-auto w-[460px] max-w-full -translate-y-7 text-center">
    <RegistrationManualSave companyId={companyId} draft={draft} hideSavedNotice>
      <Image src="/icon/24dp/check_circle.svg" unoptimized width={80} height={80} alt="" className="mx-auto" />
      <h2 className="mt-6 text-2xl font-bold leading-[34px] text-grayscale-900">{companyName ? `${companyName} 사장님!` : "사장님!"}<br />회사 등록을 성공적으로 완료했어요.</h2>
      <ButtonLink href="/my" className="mt-[50px] h-16 w-full rounded-2xl! text-lg! font-bold leading-[25px]" size="lg">마이페이지로 돌아가기</ButtonLink>
    </RegistrationManualSave>
  </div>;
}

function SignupRegistrationFinished() {
  const router = useRouter();
  const navigated = useRef(false);
  useEffect(() => {
    if (navigated.current) return;
    navigated.current = true;
    showOnboardingWelcome();
    router.replace("/bids");
  }, [router]);
  return <p role="status" className="text-center text-base text-grayscale-600">입찰공고로 이동하고 있어요.</p>;
}
