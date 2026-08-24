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
        description="사업자등록번호를 입력하면 공개된 회사 정보를 확인합니다."
        title="사업자번호로 회사 정보 불러오기"
        wide
      >
        <BusinessNumberRegistrationAccess />
      </CompanyOnboardingShell>
    </PendingDocumentRouteGuard>
  );
}
