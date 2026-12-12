import type { Metadata } from "next";

import { CompanyMembershipApplicationAccess } from "@/features/company-onboarding/company-membership-application-client";
import { CompanyOnboardingShell } from "@/features/company-onboarding/company-onboarding-shell";
import { noIndexRobots } from "@/lib/metadata";

export const metadata: Metadata = { title: "기존 회사 찾기", robots: noIndexRobots };

export default function FindCompanyPage() {
  return (
    <CompanyOnboardingShell
      backHref="/auth/company"
      title={"이미 등록된 회사가 있다면\n소속 신청해 볼까요?"}
    >
      <CompanyMembershipApplicationAccess />
    </CompanyOnboardingShell>
  );
}
