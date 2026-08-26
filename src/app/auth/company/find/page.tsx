import type { Metadata } from "next";

import { CompanyMembershipApplicationAccess } from "@/features/company-onboarding/company-membership-application-client";
import { CompanyOnboardingShell } from "@/features/company-onboarding/company-onboarding-shell";
import { noIndexRobots } from "@/lib/metadata";

export const metadata: Metadata = { title: "기존 회사 찾기", robots: noIndexRobots };

export default function FindCompanyPage() {
  return (
    <CompanyOnboardingShell
      backHref="/auth/company"
      description="회사명이나 사업자등록번호로 이미 등록된 회사를 찾고 소속을 신청할 수 있어요."
      title="소속된 회사를 찾아볼까요?"
      wide
    >
      <CompanyMembershipApplicationAccess />
    </CompanyOnboardingShell>
  );
}
