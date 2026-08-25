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
        description="인증 등록은 사업자등록증명이 필요해요. 사업자번호만으로 먼저 등록하면 미인증 회사로 시작합니다."
        title="회사를 어떻게 등록할까요?"
        wide
      >
        <div className="grid grid-cols-2 gap-4">
          <CompanyOptionCard
            description="사업자등록증명을 확인해 인증된 회사로 등록해요."
            href="/auth/company/register/document"
            iconSrc="/icon/24dp/documents.svg"
            recommended
            title="사업자등록증명으로 등록"
          />
          <CompanyOptionCard
            description="회사 정보를 먼저 불러오고 미인증 회사로 등록해요."
            href="/auth/company/register/business-number"
            iconSrc="/icon/24dp/number.svg"
            title="사업자번호로 조회"
          />
        </div>
      </CompanyOnboardingShell>
    </PendingDocumentRouteGuard>
  );
}
