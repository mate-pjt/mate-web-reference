import { CompanyOnboardingShell } from "./company-onboarding-shell";
import { CompanyOptionCard } from "./company-option-card";

export function CompanyOnboardingStart() {
  return <CompanyOnboardingShell backHref="/my" title={"반가워요, 사장님!\n메이트를 어떻게 시작할까요?"} wide>
    <div className="grid grid-cols-3 gap-[10px] [[data-company-entry=my]_&]:grid-cols-2 [[data-company-entry=my]_&]:gap-4">
      <CompanyOptionCard description={"우리 회사를 등록하고\n메이트 서비스를 사용해요!"} href="/auth/company/register" iconSrc="/icon/24dp/company.svg" recommended title="우리 회사 등록하기" />
      <CompanyOptionCard description={"이미 메이트에 등록된 회사를\n찾고 통합 요청해요!"} href="/auth/company/find" iconSrc="/icon/24dp/search_color.svg" title="기존 회사 찾기" />
      <div className="contents [[data-company-entry=my]_&]:hidden"><CompanyOptionCard description={"회사 정보 입력 없이 바로\n입찰공고를 둘러볼 수 있어요!"} href="/bids" iconSrc="/icon/24dp/mate.svg" title="메이트 시작하기" /></div>
    </div>
  </CompanyOnboardingShell>;
}
