"use client";

import { useState } from "react";

import type {
  CompanyRegistrationProfileResponse,
  CompanyRegistrationSelection,
  IndustrySearchItemResponse,
} from "@/data/company-onboarding/api-types";
import { CompanyInformationConfirmation } from "./company-information-confirmation";
import { CompanyPrimaryIndustrySelection } from "./company-primary-industry-selection";
import { CompanyPublicProfileConfirmation } from "./company-public-profile-confirmation";
import { CompanyRegistrationOptions } from "./company-registration-options";

type RegistrationStep = "BASIC" | "PUBLIC_PROFILE" | "PRIMARY_INDUSTRY" | "OPTIONS";

type PrimaryIndustrySelection = {
  readonly accessToken: string;
  readonly onSelect: (industry: IndustrySearchItemResponse) => void;
  readonly selected: IndustrySearchItemResponse | null;
};

export function CompanyRegistrationFlow({
  description,
  error,
  alternativeHref,
  alternativeLabel,
  onRestart,
  onSubmit,
  primaryIndustrySelection,
  profile,
  restartLabel,
  submitting,
}: {
  readonly description: string;
  readonly error?: string | null;
  readonly alternativeHref: string;
  readonly alternativeLabel: string;
  readonly onRestart: () => void;
  readonly onSubmit: (selection: CompanyRegistrationSelection) => void;
  readonly primaryIndustrySelection?: PrimaryIndustrySelection;
  readonly profile: CompanyRegistrationProfileResponse;
  readonly restartLabel: string;
  readonly submitting: boolean;
}) {
  const [step, setStep] = useState<RegistrationStep>("BASIC");
  const registrationAvailable = Boolean(profile.companyName?.trim());

  if (step === "PUBLIC_PROFILE") {
    return (
      <CompanyPublicProfileConfirmation
        onBack={() => setStep("BASIC")}
        onConfirm={() => setStep(primaryIndustrySelection ? "PRIMARY_INDUSTRY" : "OPTIONS")}
        profile={profile}
      />
    );
  }

  if (step === "PRIMARY_INDUSTRY" && primaryIndustrySelection) {
    return (
      <CompanyPrimaryIndustrySelection
        accessToken={primaryIndustrySelection.accessToken}
        onBack={() => setStep("PUBLIC_PROFILE")}
        onConfirm={(industry) => {
          primaryIndustrySelection.onSelect(industry);
          setStep("OPTIONS");
        }}
        selected={primaryIndustrySelection.selected}
      />
    );
  }

  if (step === "OPTIONS") {
    return (
      <CompanyRegistrationOptions
        error={error}
        onBack={() => setStep(primaryIndustrySelection ? "PRIMARY_INDUSTRY" : "PUBLIC_PROFILE")}
        onSubmit={onSubmit}
        submitting={submitting}
      />
    );
  }

  return (
    <div>
      <h2 className="mb-5 type-heading-7 text-grayscale-900">
        {registrationAvailable
          ? `${profile.companyName} 회사가 맞는지 확인해 주세요`
          : "회사명을 확인하지 못했어요"}
      </h2>
      <CompanyInformationConfirmation
        alternativeHref={alternativeHref}
        alternativeLabel={alternativeLabel}
        company={{
          companyName: profile.companyName,
          businessNumber: profile.businessNumber,
          representativeName: profile.representativeName,
          primaryIndustryName: profile.primaryIndustry?.name ?? null,
          address: [profile.baseAddress, profile.detailAddress].filter(Boolean).join(" ") || null,
          telephoneNumber: profile.telephoneNumber,
          openingDate: profile.openingDate,
        }}
        confirmDisabled={!registrationAvailable}
        confirmLabel="다음"
        description={registrationAvailable
          ? description
          : "공개 정보에서 회사명을 확인해야 미인증 회사로 등록할 수 있어요. 다시 조회하거나 사업자등록증명을 이용해 주세요."}
        onConfirm={() => setStep("PUBLIC_PROFILE")}
        onReupload={onRestart}
        reuploadLabel={restartLabel}
      />
    </div>
  );
}
