import type { Metadata } from "next";

import { CompanyOnboardingShell } from "@/features/company-onboarding/company-onboarding-shell";
import { CompanyOptionCard } from "@/features/company-onboarding/company-option-card";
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
        <div className="grid grid-cols-2 gap-4">
          <CompanyOptionCard
            description={"사업자등록증명을 확인하고\n인증 회사로 등록해요!"}
            href="/auth/company/register/document"
            iconSrc="/icon/figma/documents.png"
            recommended
            title="사업자등록증명서로 등록하기"
          />
          <CompanyOptionCard
            description={"회사 정보를 먼저 확인한 뒤,\n미인증 회사로 등록해요!"}
            href="/auth/company/register/business-number"
            iconSrc="/icon/figma/company-number.png"
            title="사업자등록번호로 조회하기"
          />
        </div>
      </CompanyOnboardingShell>
    </PendingDocumentRouteGuard>
  );
}
