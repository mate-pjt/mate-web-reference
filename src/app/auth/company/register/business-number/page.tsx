import type { Metadata } from "next";

import { BusinessNumberRegistrationAccess } from "@/features/company-onboarding/business-number-registration-client";
import { CompanyOnboardingShell } from "@/features/company-onboarding/company-onboarding-shell";
import { PendingDocumentRouteGuard } from "@/features/company-onboarding/pending-document-route-guard-client";
import { noIndexRobots } from "@/lib/metadata";

export const metadata: Metadata = { title: "사업자번호로 회사 조회", robots: noIndexRobots };

export default function BusinessNumberRegistrationPage() {
  return (
    <PendingDocumentRouteGuard>
      <CompanyOnboardingShell
        backHref="/auth/company/register"
        title={"우리 회사를\n사업자등록번호로 조회 해볼까요?"}
        >
        <BusinessNumberRegistrationAccess />
      </CompanyOnboardingShell>
    </PendingDocumentRouteGuard>
  );
}
