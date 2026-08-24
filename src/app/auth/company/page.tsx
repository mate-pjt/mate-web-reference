import type { Metadata } from "next";

import { ButtonLink } from "@/components/ui/button";
import { CompanyOnboardingShell } from "@/features/company-onboarding/company-onboarding-shell";
import { CompanyOptionCard } from "@/features/company-onboarding/company-option-card";
import { noIndexRobots } from "@/lib/metadata";

export const metadata: Metadata = { title: "회사 연결", robots: noIndexRobots };

export default function CompanyOnboardingPage() {
  return (
    <CompanyOnboardingShell
      description="기존 회사에 합류하거나 새 회사를 등록할 수 있어요. 회사 등록은 나중에 해도 됩니다."
      title={"Mate를\n어떻게 시작할까요?"}
      wide
    >
      <div className="grid grid-cols-3 gap-4">
        <CompanyOptionCard
          description="이미 Mate에 등록된 회사를 찾아 소속을 신청해요."
          href="/auth/company/find"
          icon="🔎"
          title="기존 회사 찾기"
        />
        <CompanyOptionCard
          description="사업자등록증명 또는 사업자번호로 회사를 등록해요."
          href="/auth/company/register"
          icon="🏢"
          recommended
          title="우리 회사 등록하기"
        />
        <CompanyOptionCard
          description="회사 연결 없이 입찰공고부터 확인할 수 있어요."
          href="/bids"
          icon="📋"
          title="입찰공고 둘러보기"
        />
      </div>
      <ButtonLink className="mt-5 w-full" href="/bids" size="lg" variant="text_gray">
        회사 등록은 마이페이지에서 언제든 이어갈 수 있어요
      </ButtonLink>
    </CompanyOnboardingShell>
  );
}
