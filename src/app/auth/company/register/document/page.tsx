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
      title={"사업자등록증명 한 장으로\n회사 정보를 불러올게요"}
      wide
    >
      <CompanyDocumentRegistrationAccess />
    </CompanyOnboardingShell>
  );
}
