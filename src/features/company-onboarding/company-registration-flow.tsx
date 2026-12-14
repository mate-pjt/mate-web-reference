"use client";

import { useState } from "react";
import "./business-number-lookup.css";
import type { RegistrationManualProfile } from "@/data/company-profile/registration-manual-profile";
import { ManualPerformanceEntry } from "./company-manual-performance";

import type {
  CompanyRegistrationBusinessNumberCorrectionChoice,
  CompanyRegistrationBusinessNumberCorrectionResponse,
  CompanyRegistrationConflictChoice,
  CompanyRegistrationConflictResponse,
  CompanyRegistrationProfileResponse,
  DocumentRegistrationChoice,
  IndustrySearchItemResponse,
} from "@/data/company-onboarding/api-types";
import { industryTarget, registrationIndustries, retainIndustryPerformance } from "@/data/company-onboarding/registration-industries";
import { CompanyRegistrationIndustries } from "./company-registration-industries";
import { CompanyBusinessNumberCorrectionStep } from "./company-business-number-correction-step";
import {
  CompanyManualProfileEntry,
  type CompanyManualProfile,
} from "./company-manual-profile-entry";
import { CompanyRegistrationConflictChoiceStep } from "./company-registration-conflict-choice";
import { CompanyInformationConfirmation } from "./company-information-confirmation";
import { CompanyPrimaryIndustrySelection } from "./company-primary-industry-selection";
import { CompanyPublicProfileConfirmation } from "./company-public-profile-confirmation";
import { CompanyRegistrationOptions, CurrentCompanyAmount, type CompanyRegistrationOptionsDraft } from "./company-registration-options";
import { CompanyRegistrationStep } from "./company-registration-step";
import { Button } from "@/components/ui/button";

type RegistrationStep =
  | "BUSINESS_NUMBER_CORRECTION"
  | "BASIC"
  | "PUBLIC_PROFILE"
  | "MANUAL_PERFORMANCE"
  | "INDUSTRIES"
  | "PRIMARY_INDUSTRY"
  | "CONFLICT"
  | "OPTIONS";

export type CompanyRegistrationSubmission = DocumentRegistrationChoice & {
  readonly primaryIndustryCode?: string;
  readonly industryCodes?: readonly string[];
  readonly manualProfile?: CompanyManualProfile;
  readonly manualPerformance?: RegistrationManualProfile;
};

type PrimaryIndustrySelection = { readonly accessToken: string; readonly multiple: true } | {
  readonly multiple?: false;
  readonly accessToken: string;
  readonly onSelect: (industry: IndustrySearchItemResponse) => void;
  readonly selected: IndustrySearchItemResponse | null;
  readonly required?: boolean;
};

export function CompanyRegistrationFlow({
  allowManualProfile = false,
  fromBusinessNumber = false,
  initialResolvedIndustry,
  browseHref = "/bids",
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
  readonly fromBusinessNumber?: boolean;
  readonly initialResolvedIndustry?: RegistrationManualProfile["resolvedIndustry"];
  readonly browseHref?: string;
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
  const [manualPerformance, setManualPerformance] = useState<RegistrationManualProfile | null>(null);
  const [optionsDraft, setOptionsDraft] = useState<CompanyRegistrationOptionsDraft>({ representative: null, positionName: "", preferredRange: null });
  const [industries, setIndustries] = useState(() => registrationIndustries(profile, initialResolvedIndustry));
  const singleSelection = primaryIndustrySelection?.multiple ? undefined : primaryIndustrySelection;
  const afterBasic = primaryIndustrySelection?.multiple ? "INDUSTRIES" : "PUBLIC_PROFILE";
  const primary = industries.items.find(item => item.code === industries.primaryIndustryCode);
  const registrationAvailable = Boolean(profile.companyName?.trim());
  const manualProfileRequired = allowManualProfile && !registrationAvailable;
  // 번호 정정과 같은 번호 회사 충돌은 서로 다른 흐름이므로 한 등록에서 함께 묻지 않는다.
  const conflictRequired = businessNumberCorrection?.decisionRequired !== true
    && conflict?.decisionRequired === true;

  function needsIndustrySelection(draft = manualPerformance): boolean {
    return Boolean(singleSelection && (singleSelection.required ||
      (draft && draft.amountKrw !== "" && profile.capability.amountKrw === null && !draft.resolvedIndustry)));
  }

  function nextStepAfterProfile(draft = manualPerformance): RegistrationStep {
    const selected = singleSelection?.selected;
    const needsId = Boolean(draft && draft.amountKrw !== "" && profile.capability.amountKrw === null && !draft.resolvedIndustry);
    if (needsIndustrySelection(draft) && (!selected || (needsId && (!Number.isSafeInteger(selected.industryId) || selected.industryId <= 0)))) return "PRIMARY_INDUSTRY";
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

  if (step === "INDUSTRIES" && primaryIndustrySelection?.multiple) {
    return (
      <CompanyRegistrationIndustries
        accessToken={primaryIndustrySelection.accessToken}
        companyName={manualProfile?.companyName ?? profile.companyName ?? ""}
        draft={industries}
        onChange={setIndustries}
        onBack={() => setStep("BASIC")}
        onConfirm={confirmed => {
          setIndustries(confirmed);
          setManualPerformance(retainIndustryPerformance(manualPerformance, confirmed));
          setStep("PUBLIC_PROFILE");
        }}
      />
    );
  }

  // 삭제한 업종의 조회 실적을 새 주력 업종의 실적으로 보여 주거나 저장하지 않는다.
  const importedCode = profile.primaryIndustry?.code ?? initialResolvedIndustry?.code;
  const removed = primaryIndustrySelection?.multiple && importedCode && !industries.items.some(item => item.code === importedCode);
  const performanceProfile: CompanyRegistrationProfileResponse = removed ? {
    ...profile, primaryIndustry: primary ?? null,
    capability: { amountKrw: null, assessmentYear: null, representativeLicenseStatus: "UNKNOWN", source: null, sourceSnapshotDate: null },
  } : profile;

  if (step === "MANUAL_PERFORMANCE") {
    const fresh = primaryIndustrySelection?.multiple && performanceProfile.capability.amountKrw === null;
    return <ManualPerformanceEntry
      profile={fresh && primary ? { ...performanceProfile, primaryIndustry: primary } : performanceProfile}
      initial={manualPerformance}
      onBack={() => setStep("PUBLIC_PROFILE")}
      onConfirm={draft => {
        const target = fresh ? industryTarget(primary) : industryTarget(initialResolvedIndustry ?? undefined);
        const resolved = draft.resolvedIndustry ?? (draft.primaryIndustryCode && draft.primaryIndustryCode !== target?.code ? null : target);
        const next = { ...draft, primaryIndustryCode: draft.primaryIndustryCode ?? resolved?.code ?? null, resolvedIndustry: resolved };
        setManualPerformance(next);
        setStep(nextStepAfterProfile(next));
      }}
    />;
  }

  if (step === "PUBLIC_PROFILE") {
    return (
      <CompanyPublicProfileConfirmation
        browseHref={browseHref}
        description={publicProfileDescription}
        onEdit={() => setStep("MANUAL_PERFORMANCE")}
        onBack={() => setStep(primaryIndustrySelection?.multiple ? "INDUSTRIES" : "BASIC")}
        onConfirm={() => setStep(nextStepAfterProfile())}
        profile={manualPerformance ? { ...performanceProfile, capability: manualPerformance.amountKrw === "" ? performanceProfile.capability : { ...performanceProfile.capability, amountKrw: manualPerformance.amountKrw, assessmentYear: manualPerformance.assessmentYear, representativeLicenseStatus: manualPerformance.representativeLicense === null ? "UNKNOWN" : manualPerformance.representativeLicense ? "YES" : "NO", source: "USER_INPUT", sourceSnapshotDate: null }, certifications: Object.fromEntries(Object.entries(profile.certifications).map(([type, fact]) => [type, type in manualPerformance.certifications ? { ...fact, status: manualPerformance.certifications[type as keyof typeof manualPerformance.certifications] === null ? "UNKNOWN" : manualPerformance.certifications[type as keyof typeof manualPerformance.certifications] ? "YES" : "NO", source: "USER_INPUT", sourceSnapshotDate: null } : fact])) as CompanyRegistrationProfileResponse["certifications"] } : performanceProfile}
        showCompanyInformation={separatePublicInformation}
      />
    );
  }

  if (step === "PRIMARY_INDUSTRY" && singleSelection) {
    return (
      <CompanyPrimaryIndustrySelection
        accessToken={singleSelection.accessToken}
        onBack={() => setStep(manualPerformance ? "MANUAL_PERFORMANCE" : "PUBLIC_PROFILE")}
        onConfirm={(industry) => {
          singleSelection.onSelect(industry);
          setStep(nextStepAfterIndustry());
        }}
        selected={singleSelection.selected}
        requireIndustryId={Boolean(manualPerformance && manualPerformance.amountKrw !== "" && profile.capability.amountKrw === null && !manualPerformance.resolvedIndustry)}
      />
    );
  }

  if (step === "CONFLICT" && conflict) {
    return (
      <CompanyRegistrationConflictChoiceStep
        conflict={conflict}
        onBack={() => setStep(needsIndustrySelection() ? "PRIMARY_INDUSTRY" : "PUBLIC_PROFILE")}
        onConfirm={(choice) => {
          setConflictChoice(choice);
          setStep("OPTIONS");
        }}
      />
    );
  }

  if (step === "OPTIONS") {
    const selected = singleSelection?.selected;
    const submit = (selection: DocumentRegistrationChoice) => onSubmit({
      ...selection,
      ...(primaryIndustrySelection?.multiple && primary ? {
        primaryIndustryCode: primary.code,
        industryCodes: industries.items.map(item => item.code),
      } : {}),
      ...(manualProfile ? { manualProfile } : {}),
      ...(manualPerformance ? {
        manualPerformance: profile.capability.amountKrw !== null ? manualPerformance : {
          ...manualPerformance,
          primaryIndustryCode: selected?.code ?? manualPerformance.primaryIndustryCode,
          resolvedIndustry: selected && Number.isSafeInteger(selected.industryId) && selected.industryId > 0
            ? { industryId: selected.industryId, code: selected.code, name: selected.name }
            : manualPerformance.resolvedIndustry,
        },
      } : {}),
    });

    if (conflictRequired && conflict.reuseMode === "VERIFY_CURRENT_COMPANY" && conflictChoice === "REUSE_EXISTING") {
      return <CurrentCompanyAmount
        selected={optionsDraft.preferredRange}
        onSelect={preferredRange => setOptionsDraft({ ...optionsDraft, preferredRange })}
        onBack={() => setStep("CONFLICT")}
        onSubmit={preferredBidNoticeAmountRange => submit({
          verifyCurrentCompanyId: conflict.existingCompanyId,
          conflictChoice,
          preferredBidNoticeAmountRange,
        })}
        error={error}
        submitting={submitting}
      />;
    }
    return (
      <CompanyRegistrationOptions
        draft={optionsDraft}
        onDraftChange={setOptionsDraft}
        browseHref={browseHref}
        error={error}
        onBack={() => setStep(conflictRequired ? "CONFLICT" : needsIndustrySelection() ? "PRIMARY_INDUSTRY" : "PUBLIC_PROFILE")}
        onSubmit={(selection) => submit({
          ...selection,
          ...(businessNumberCorrectionChoice ? { businessNumberCorrectionChoice } : {}),
          ...(conflictChoice ? { conflictChoice } : {}),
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
          setStep(afterBasic);
        }}
        onRestart={onRestart}
        profile={profile}
      />
    );
  }

  const numberConfirmation = fromBusinessNumber && registrationAvailable;
  const title = !registrationAvailable
    ? "회사명을 확인하지 못했어요"
    : <>{profile.companyName}<br />회사가 맞나요?</>;
  const confirmation = (
    <CompanyRegistrationStep
      onBack={onRestart}
      disabled={submitting}
      title={title}
      actions={registrationAvailable ? <Button className="h-16 w-full rounded-2xl" disabled={submitting} onClick={() => setStep(afterBasic)} size="lg">다음</Button> : null}
    >
      <CompanyInformationConfirmation
        fromBusinessNumber={numberConfirmation}
        registrationStep={registrationAvailable}
        hideActions={registrationAvailable}
        browseHref={browseHref}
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
        onConfirm={() => setStep(afterBasic)}
        onReupload={onRestart}
        reuploadLabel={restartLabel}
        showEnrichmentFields={!separatePublicInformation}
      />
    </CompanyRegistrationStep>
  );
  if (!registrationAvailable) return confirmation;

  return (
    <div data-business-number-confirm className="[--grayscale-900:#343a40] [[data-company-entry=signup]_&_[data-registration-scroll]]:min-h-[452px] [[data-company-entry=signup]_&_[data-onboarding-step-back]_svg]:self-start">
      {confirmation}
    </div>
  );
}
