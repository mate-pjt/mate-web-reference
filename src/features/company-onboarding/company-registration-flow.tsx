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
import { CompanyRegistrationOptions, CurrentCompanyAmount, type CompanyRegistrationOptionsDraft, type RoleStep } from "./company-registration-options";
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

type PrimaryIndustrySelection = {
  readonly accessToken: string;
  readonly multiple: true;
  readonly rejectedIndustryCodes?: readonly string[];
  readonly required?: boolean;
} | {
  readonly multiple?: false;
  readonly rejectedIndustryCodes?: readonly string[];
  readonly accessToken: string;
  readonly onSelect: (industry: IndustrySearchItemResponse) => void;
  readonly selected: IndustrySearchItemResponse | null;
  readonly required?: boolean;
};

export function CompanyRegistrationFlow({
  allowManualProfile = false,
  fromBusinessNumber = false,
  onDocumentBoxBack,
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
  onRetryPerformance,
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
  readonly onDocumentBoxBack?: () => void;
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
  readonly onRetryPerformance?: () => void;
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
  const [roleStep, setRoleStep] = useState<RoleStep>();
  const [optionsDraft, setOptionsDraft] = useState<CompanyRegistrationOptionsDraft>({ representative: null, positionName: "", preferredRange: null });
  const importedCode = profile.primaryIndustry?.code ?? initialResolvedIndustry?.code;
  const currentCompany = conflict?.reuseMode === "VERIFY_CURRENT_COMPANY" ? {
    requirePrimaryChoice: primaryIndustrySelection?.required === true && !importedCode,
    capabilityCode: profile.capability.amountKrw !== null ? importedCode : undefined,
  } : null;
  const [industries, setIndustries] = useState(() =>
    registrationIndustries(profile, initialResolvedIndustry, currentCompany?.requirePrimaryChoice));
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
        currentCompany={currentCompany}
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

  // 조회 실적은 원래 업종에 저장하고, 조회 업종을 알 수 없으면 직접 선택한 주력에 새로 입력한다.
  const imported = industries.items.find(item => item.code === importedCode);
  const target = primaryIndustrySelection?.multiple
    ? (profile.capability.amountKrw !== null && imported ? imported : primary)
    : initialResolvedIndustry ?? undefined;
  const changedIndustry = primaryIndustrySelection?.multiple && target?.code !== importedCode;
  // 업종을 특정할 수 없는 조회액은 확인 화면에만 표시하고 새 업종의 입력값으로 옮기지 않는다.
  const showUnassignedAmount = changedIndustry && step === "PUBLIC_PROFILE" && !importedCode && profile.capability.amountKrw !== null;
  // 회사 인증만 수정한 빈 초안보다 다시 추가된 업종의 조회 실적을 우선한다.
  const resetEmptyDraft = primaryIndustrySelection?.multiple
    && manualPerformance?.amountKrw === ""
    && manualPerformance.primaryIndustryCode !== target?.code;
  const performanceDraft = resetEmptyDraft ? null : manualPerformance;
  const performanceProfile: CompanyRegistrationProfileResponse = {
    ...profile,
    ...(changedIndustry && !showUnassignedAmount ? {
      primaryIndustry: target ?? null,
      primaryIndustrySource: null,
      capability: { amountKrw: null, assessmentYear: null, representativeLicenseStatus: "UNKNOWN", source: null, sourceSnapshotDate: null },
    } : {}),
    certifications: manualPerformance && !performanceDraft
      ? Object.fromEntries(Object.entries(profile.certifications).map(([type, fact]) => {
          const edited = manualPerformance.certifications[type as keyof typeof manualPerformance.certifications];
          return [type, edited === undefined ? fact : {
            status: edited === null ? "UNKNOWN" : edited ? "YES" : "NO", source: "USER_INPUT", sourceSnapshotDate: null,
          }];
        })) as CompanyRegistrationProfileResponse["certifications"]
      : profile.certifications,
  };

  if (step === "MANUAL_PERFORMANCE") {
    return <ManualPerformanceEntry
      lookupFailed={Boolean(onRetryPerformance)}
      profile={performanceProfile}
      initial={performanceDraft}
      onBack={() => setStep("PUBLIC_PROFILE")}
      onConfirm={draft => {
        const resolved = draft.resolvedIndustry ?? (draft.primaryIndustryCode && draft.primaryIndustryCode !== target?.code ? null : industryTarget(target));
        const next = { ...draft, primaryIndustryCode: draft.primaryIndustryCode ?? resolved?.code ?? null, resolvedIndustry: resolved };
        setManualPerformance(next);
        setStep("PUBLIC_PROFILE");
      }}
    />;
  }

  if (step === "PUBLIC_PROFILE") {
    return (
      <CompanyPublicProfileConfirmation
        browseHref={browseHref}
        description={publicProfileDescription}
        onRetry={onRetryPerformance}
        fromBusinessNumber={fromBusinessNumber}
        onEdit={() => setStep("MANUAL_PERFORMANCE")}
        onBack={() => setStep(primaryIndustrySelection?.multiple ? "INDUSTRIES" : "BASIC")}
        onConfirm={() => setStep(nextStepAfterProfile())}
        profile={performanceProfile}
        draft={performanceDraft}
        showCompanyInformation={separatePublicInformation}
      />
    );
  }

  if (step === "PRIMARY_INDUSTRY" && singleSelection) {
    return (
      <CompanyPrimaryIndustrySelection
        accessToken={singleSelection.accessToken}
        onBack={() => setStep("PUBLIC_PROFILE")}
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
    const rejected = primaryIndustrySelection?.rejectedIndustryCodes;
    const selectionChanged = rejected && (primaryIndustrySelection.multiple
      ? rejected.length !== industries.items.length || industries.items.some(item => !rejected.includes(item.code))
      : primaryIndustrySelection.selected && !rejected.includes(primaryIndustrySelection.selected.code));
    const selected = singleSelection?.selected;
    const submit = (selection: DocumentRegistrationChoice) => onSubmit({
      ...selection,
      ...(primaryIndustrySelection?.multiple && primary ? {
        primaryIndustryCode: primary.code,
        industryCodes: industries.items.map(item => item.code),
      } : {}),
      ...(manualProfile ? { manualProfile } : {}),
      ...(manualPerformance ? {
        // 조회 업종을 복원하면 확인 화면처럼 다른 업종의 답변을 제외하고 회사 인증만 보낸다.
        manualPerformance: !performanceDraft ? {
          ...manualPerformance, assessmentYear: null, representativeLicense: null, primaryIndustryCode: null, resolvedIndustry: null,
        } : profile.capability.amountKrw !== null ? performanceDraft : {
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
        error={selectionChanged ? null : error}
        submitting={submitting}
      />;
    }
    return (
      <CompanyRegistrationOptions
        draft={optionsDraft}
        initialStep={roleStep}
        fromBusinessNumber={fromBusinessNumber}
        hasManualPerformance={manualPerformance !== null}
        onDraftChange={setOptionsDraft}
        browseHref={browseHref}
        error={selectionChanged ? null : error}
        onBack={role => {
          setRoleStep(role);
          setStep(conflictRequired ? "CONFLICT" : needsIndustrySelection() ? "PRIMARY_INDUSTRY" : "PUBLIC_PROFILE");
        }}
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
  const next = <Button className="h-16 w-full rounded-2xl" disabled={submitting} onClick={() => setStep(afterBasic)} size="lg">다음</Button>;
  const confirmation = (
    <CompanyRegistrationStep
      onBack={onDocumentBoxBack ?? onRestart}
      disabled={submitting}
      title={title}
      actions={!registrationAvailable ? null : onDocumentBoxBack ? (
        <div className="grid grid-cols-2 gap-2 [&>button]:pt-0 [&>button]:pb-px">
          <Button className="h-16 rounded-2xl" variant="gray" disabled={submitting} onClick={onRestart} size="lg">다시 업로드하기</Button>
          {next}
        </div>
      ) : next}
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
