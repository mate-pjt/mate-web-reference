import type { Metadata } from "next";

import { CompanyOnboardingShell } from "@/features/company-onboarding/company-onboarding-shell";
import { CompanyRegistrationMethods } from "@/features/company-onboarding/company-option-card";
import { PendingDocumentRouteGuard } from "@/features/company-onboarding/pending-document-route-guard-client";
import { noIndexRobots } from "@/lib/metadata";

export const metadata: Metadata = { title: "회사 등록 방법", robots: noIndexRobots };

export default function RegisterCompanyPage() {
  return (
    <PendingDocumentRouteGuard>
      <CompanyOnboardingShell
        backHref="/auth/company"
        title={"우리 회사를\n어떤 방법으로 등록할까요?"}
      >
        <CompanyRegistrationMethods />
      </CompanyOnboardingShell>
    </PendingDocumentRouteGuard>
  );
}
