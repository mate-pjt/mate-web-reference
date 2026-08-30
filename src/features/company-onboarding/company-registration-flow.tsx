"use client";

import { useState } from "react";

import type {
  CompanyRegistrationBusinessNumberCorrectionChoice,
  CompanyRegistrationBusinessNumberCorrectionResponse,
  CompanyRegistrationConflictChoice,
  CompanyRegistrationConflictResponse,
  CompanyRegistrationProfileResponse,
  CompanyRegistrationSelection,
  IndustrySearchItemResponse,
} from "@/data/company-onboarding/api-types";
import { CompanyBusinessNumberCorrectionStep } from "./company-business-number-correction-step";
import {
  CompanyManualProfileEntry,
  type CompanyManualProfile,
} from "./company-manual-profile-entry";
import { CompanyRegistrationConflictChoiceStep } from "./company-registration-conflict-choice";
import { CompanyInformationConfirmation } from "./company-information-confirmation";
import { CompanyPrimaryIndustrySelection } from "./company-primary-industry-selection";
import { CompanyPublicProfileConfirmation } from "./company-public-profile-confirmation";
import { CompanyRegistrationOptions } from "./company-registration-options";

type RegistrationStep =
  | "BUSINESS_NUMBER_CORRECTION"
  | "BASIC"
  | "PUBLIC_PROFILE"
  | "PRIMARY_INDUSTRY"
  | "CONFLICT"
  | "OPTIONS";

export type CompanyRegistrationSubmission = CompanyRegistrationSelection & {
  readonly businessNumberCorrectionChoice?: CompanyRegistrationBusinessNumberCorrectionChoice;
  readonly conflictChoice?: CompanyRegistrationConflictChoice;
  readonly manualProfile?: CompanyManualProfile;
};

type PrimaryIndustrySelection = {
  readonly accessToken: string;
  readonly onSelect: (industry: IndustrySearchItemResponse) => void;
  readonly selected: IndustrySearchItemResponse | null;
};

export function CompanyRegistrationFlow({
  allowManualProfile = false,
  basicInformationSourceLabel,
  businessNumberCorrection,
  conflict,
  differenceNotice,
  description,
  error,
  alternativeHref,
  alternativeLabel,
  onRestart,
  onSubmit,
  primaryIndustrySelection,
  profile,
  publicProfileDescription,
  restartLabel,
  separatePublicInformation = false,
  submitting,
}: {
  readonly allowManualProfile?: boolean;
  readonly basicInformationSourceLabel?: string;
  readonly businessNumberCorrection?: CompanyRegistrationBusinessNumberCorrectionResponse | null;
  readonly conflict?: CompanyRegistrationConflictResponse | null;
  readonly differenceNotice?: string | null;
  readonly description: string;
  readonly error?: string | null;
  readonly alternativeHref: string;
  readonly alternativeLabel: string;
  readonly onRestart: () => void;
  readonly onSubmit: (selection: CompanyRegistrationSubmission) => void;
  readonly primaryIndustrySelection?: PrimaryIndustrySelection;
  readonly profile: CompanyRegistrationProfileResponse;
  readonly publicProfileDescription?: string;
  readonly restartLabel: string;
  readonly separatePublicInformation?: boolean;
  readonly submitting: boolean;
}) {
  const [step, setStep] = useState<RegistrationStep>(
    businessNumberCorrection?.decisionRequired ? "BUSINESS_NUMBER_CORRECTION" : "BASIC",
  );
  const [businessNumberCorrectionChoice, setBusinessNumberCorrectionChoice] =
    useState<CompanyRegistrationBusinessNumberCorrectionChoice | null>(null);
  const [conflictChoice, setConflictChoice] = useState<CompanyRegistrationConflictChoice | null>(null);
  const [manualProfile, setManualProfile] = useState<CompanyManualProfile | null>(null);
  const registrationAvailable = Boolean(profile.companyName?.trim());
  const manualProfileRequired = allowManualProfile && !registrationAvailable;
  // 번호 정정과 같은 번호 회사 충돌은 서로 다른 흐름이므로 한 등록에서 함께 묻지 않는다.
  const conflictRequired = businessNumberCorrection?.decisionRequired !== true
    && conflict?.decisionRequired === true;

  function nextStepAfterProfile(): RegistrationStep {
    if (primaryIndustrySelection) return "PRIMARY_INDUSTRY";
    return conflictRequired ? "CONFLICT" : "OPTIONS";
  }

  function nextStepAfterIndustry(): RegistrationStep {
    return conflictRequired ? "CONFLICT" : "OPTIONS";
  }

  if (step === "BUSINESS_NUMBER_CORRECTION" && businessNumberCorrection) {
    return (
      <CompanyBusinessNumberCorrectionStep
        correction={businessNumberCorrection}
        onCancel={onRestart}
        onConfirm={(choice) => {
          setBusinessNumberCorrectionChoice(choice);
          setStep("BASIC");
        }}
      />
    );
  }

  if (step === "PUBLIC_PROFILE") {
    return (
      <CompanyPublicProfileConfirmation
        description={publicProfileDescription}
        onBack={() => setStep("BASIC")}
        onConfirm={() => setStep(nextStepAfterProfile())}
        profile={profile}
        showCompanyInformation={separatePublicInformation}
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
          setStep(nextStepAfterIndustry());
        }}
        selected={primaryIndustrySelection.selected}
      />
    );
  }

  if (step === "CONFLICT" && conflict) {
    return (
      <CompanyRegistrationConflictChoiceStep
        conflict={conflict}
        onBack={() => setStep(primaryIndustrySelection ? "PRIMARY_INDUSTRY" : "PUBLIC_PROFILE")}
        onConfirm={(choice) => {
          setConflictChoice(choice);
          setStep("OPTIONS");
        }}
      />
    );
  }

  if (step === "OPTIONS") {
    return (
      <CompanyRegistrationOptions
        error={error}
        onBack={() => setStep(conflictRequired ? "CONFLICT" : primaryIndustrySelection ? "PRIMARY_INDUSTRY" : "PUBLIC_PROFILE")}
        onSubmit={(selection) => onSubmit({
          ...selection,
          ...(businessNumberCorrectionChoice ? { businessNumberCorrectionChoice } : {}),
          ...(conflictChoice ? { conflictChoice } : {}),
          ...(manualProfile ? { manualProfile } : {}),
        })}
        submitting={submitting}
      />
    );
  }

  if (manualProfileRequired) {
    return (
      <CompanyManualProfileEntry
        initialValue={manualProfile}
        onConfirm={(value) => {
          setManualProfile(value);
          setStep("PUBLIC_PROFILE");
        }}
        onRestart={onRestart}
        profile={profile}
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
        basicInformationSourceLabel={basicInformationSourceLabel}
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
        differenceNotice={differenceNotice}
        onConfirm={() => setStep("PUBLIC_PROFILE")}
        onReupload={onRestart}
        reuploadLabel={restartLabel}
        showEnrichmentFields={!separatePublicInformation}
      />
    </div>
  );
}
