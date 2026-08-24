import type { Metadata } from "next";

import { ButtonLink } from "@/components/ui/button";
import { TextInput } from "@/components/ui/input";
import {
  CompanyOnboardingShell,
  ContractPendingNotice,
} from "@/features/company-onboarding/company-onboarding-shell";
import { noIndexRobots } from "@/lib/metadata";

export const metadata: Metadata = { title: "기존 회사 찾기", robots: noIndexRobots };

export default function FindCompanyPage() {
  return (
    <CompanyOnboardingShell
      backHref="/auth/company"
      description="회사명이나 사업자등록번호로 Mate에 이미 등록된 회사를 찾습니다."
      title="소속된 회사를 찾아볼까요?"
    >
      <ContractPendingNotice>
        회사 검색·소속 신청 API가 준비되면 검색 결과와 신청 상태를 이 화면에 연결합니다.
      </ContractPendingNotice>
      <div className="mt-6 flex gap-3">
        <TextInput
          aria-label="회사명 또는 사업자등록번호"
          className="flex-1"
          disabled
          placeholder="회사명 또는 사업자등록번호"
        />
        <button
          className="h-12 cursor-not-allowed rounded-lg bg-grayscale-200 px-6 type-body-2 text-grayscale-500"
          disabled
          type="button"
        >
          검색
        </button>
      </div>
      <div className="mt-8 rounded-2xl bg-grayscale-50 p-6 text-center">
        <p className="type-body-2 text-grayscale-800">찾는 회사가 아직 Mate에 없나요?</p>
        <p className="mt-2 type-body-8 text-grayscale-600">직접 신규 회사 등록을 시작할 수 있어요.</p>
        <ButtonLink className="mt-5" href="/auth/company/register" size="lg">
          회사 등록하기
        </ButtonLink>
      </div>
    </CompanyOnboardingShell>
  );
}
