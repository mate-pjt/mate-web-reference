import type { Metadata } from "next";

import { CompanyDocumentRegistrationAccess } from "@/features/company-onboarding/company-document-registration-client";
import { CompanyOnboardingShell } from "@/features/company-onboarding/company-onboarding-shell";
import { noIndexRobots } from "@/lib/metadata";

export const metadata: Metadata = { title: "사업자등록증명 등록", robots: noIndexRobots };

export default function CompanyDocumentRegistrationPage() {
  return (
    <CompanyOnboardingShell
      backHref="/auth/company/register"
      hideBackWhenDocumentPending
      title={"사업자등록증명서 한 장만 올리면\n회사 정보와 실적까지 한 번에 채워줘요!"}
    >
      <CompanyDocumentRegistrationAccess />
    </CompanyOnboardingShell>
  );
}
