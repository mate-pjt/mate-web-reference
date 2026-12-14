"use client";

import { useSearchParams } from "next/navigation";
import { Button, ButtonLink } from "@/components/ui/button";
import Image from "@/components/ui/figma-image";
import type { CompanyMembershipCompanySummaryResponse } from "@/data/company-membership/api-types";
import type { AccountBusinessConnectionResponse, BusinessRegistrationExtractedFields } from "@/data/company-onboarding/api-types";
import { maskRepresentative } from "./business-number-lookup";
import { CompanyInformationConfirmation, type CompanyInformationView } from "./company-information-confirmation";
import { CompanyRegistrationStep } from "./company-registration-step";

type Result =
  | { state: "closed"; connection: AccountBusinessConnectionResponse }
  | { state: "verified"; company: CompanyMembershipCompanySummaryResponse; document?: BusinessRegistrationExtractedFields; telephone?: string | null };

function companyInformation(result: Result): CompanyInformationView {
  if (result.state === "verified") {
    const { company, document } = result;
    const name = document?.representativeName?.trim();
    return {
      companyName: company.companyName || document?.companyName?.trim() || "-",
      businessNumber: company.businessNumber,
      representativeName: company.maskedRepresentativeName?.trim() || (name ? maskRepresentative(name) : "-"),
      primaryIndustryName: company.primaryIndustryName?.trim() || "-",
      address: company.baseAddress?.trim() || document?.businessAddress?.trim() || "-",
      telephoneNumber: result.telephone?.trim() || "-",
      openingDate: document?.openingDate ?? null,
    };
  }
  const { companyProfile: profile, primaryIndustry } = result.connection;
  const name = profile.representativeName?.trim();
  return {
    companyName: profile.companyName?.trim() || "-",
    businessNumber: profile.businessNumber,
    representativeName: name ? maskRepresentative(name) : "-",
    primaryIndustryName: profile.primaryIndustry?.name.trim() || primaryIndustry?.name.trim() || "-",
    address: [profile.baseAddress, profile.detailAddress].filter(Boolean).join(" ").trim() || "-",
    telephoneNumber: profile.telephoneNumber?.trim() || "-",
    openingDate: profile.openingDate?.match(/^\d{4}-\d{2}/)?.[0].replace("-", ".") ?? null,
  };
}

export function BusinessNumberResult({ result, busy, onBack, onAction, documentBox = false }: {
  documentBox?: boolean;
  result: Result;
  busy: boolean;
  onBack: () => void;
  onAction: () => void;
}) {
  const my = useSearchParams().get("entry") === "my" && !documentBox;
  const closed = result.state === "closed";
  const title = closed
    ? <>폐업한 사업자로 조회돼요.<br />다른 사업자번호로 찾아볼까요?</>
    : <>이미 등록된 회사예요!<br />소속 신청을 해볼까요?</>;
  const notice = closed
    ? "폐업한 사업자예요. 새 번호로 조회해 주세요."
    : my ? "서류 검증이 완료된 회사로 소속 신청이 필요해요." : "서류 검증이 끝난 회사예요. 소속을 신청해 주세요.";

  return (
    <div
      data-business-number-confirm
      className="[--grayscale-900:#343a40] [&_dd]:translate-y-px [&_[data-onboarding-step-back]]:translate-y-px
        [[data-company-entry=signup]_&_[data-registration-scroll]]:min-h-[452px]
        [[data-company-entry=signup]_&_[data-onboarding-step-back]_svg]:self-start"
    >
      <CompanyRegistrationStep
        title={my ? <span className="relative top-px">{title}</span> : title}
        onBack={onBack}
        disabled={busy}
        actions={
          <div className="grid grid-cols-2 gap-2 [[data-company-entry=my]_&]:-mr-0.5 [[data-company-entry=my]_&]:gap-2.5">
            <ButtonLink className="h-16 w-full! px-1! py-0!" href="/qna" size="xxl" variant="gray">메이트 문의하기</ButtonLink>
            <Button className="h-16 w-full! px-1! py-0!" disabled={busy} onClick={onAction} size="xxl">
              {closed ? "다른 사업자번호로 찾기" : "소속 신청하기"}
            </Button>
          </div>
        }
      >
        <CompanyInformationConfirmation company={companyInformation(result)} fromBusinessNumber hideActions />
        <p role="status" className={`mt-2 flex items-center gap-1 rounded-2xl p-6 text-base font-semibold leading-[22px] ${
          closed ? "max-w-[592px] bg-[#fcfaf1] text-grayscale-700" : "bg-primary-100 text-primary-400"
        }`}>
          <Image unoptimized alt="" className="shrink-0" width={20} height={20} src={closed ? "/icon/24dp/warning.svg" : "/icon/24dp/check_circle.svg"} />
          <span className="relative top-px">{notice}</span>
        </p>
      </CompanyRegistrationStep>
    </div>
  );
}
