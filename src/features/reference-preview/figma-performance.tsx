"use client";

import { useState } from "react";
import { registrationPerformance, type RegistrationIndustries } from "@/data/company-onboarding/registration-industries";
import type { RegistrationManualProfile } from "@/data/company-profile/registration-manual-profile";
import type { ProfileScreenData } from "@/features/company-profile/company-profile-screen";
import { readReferenceRegistration } from "@/data/reference-preview/reader";
import { ManualPerformanceEntry } from "@/features/company-onboarding/company-manual-performance";
import { CompanyPublicProfileConfirmation } from "@/features/company-onboarding/company-public-profile-confirmation";

const certificationFrames = ["4051:82129", "4051:83702", "3140:123674", "4001:69300", "4051:75621", "4052:69881", "4052:67081"];

const manualExample = { amountKrw: "3470000000", assessmentYear: 2025, representativeLicense: true, primaryIndustryCode: "4991" };

function previewProfile(frameId: string) {
  const profile = readReferenceRegistration();
  const unknown = { status: "UNKNOWN" as const, source: null, sourceSnapshotDate: null };
  const unselected = { WOMEN_OWNED: unknown, DISABLED_OWNED: unknown, SOCIAL_ENTERPRISE: unknown };
  if (["4051:76929", "3141:54055", "4051:75331", "3135:80670", "4052:69367", "4052:69649", "4052:69881", "4052:70146"].includes(frameId)) {
    return {
      ...profile,
      capability: { ...profile.capability, amountKrw: null, representativeLicenseStatus: unknown.status, source: null, sourceSnapshotDate: null },
      certifications: unselected,
    };
  }
  if (certificationFrames.includes(frameId)) return { ...profile, certifications: unselected };
  const missing = ["3162:51750", "3141:54963", "4051:83151", "4001:69241"].includes(frameId);
  return { ...profile, capability: { ...profile.capability, amountKrw: missing ? null : frameId === "3162:52001" ? "00" : profile.capability.amountKrw } };
}

export function previewSummary(frameId: string): RegistrationManualProfile | null {
  if (!["4051:82693", "4051:83848", "4000:68418", "4001:69347", "4052:70146", "4052:67406", "4051:75412"].includes(frameId)) return null;
  return {
    ...manualExample,
    certifications: { WOMEN_OWNED: false, DISABLED_OWNED: false, SOCIAL_ENTERPRISE: false },
  };
}

function applyRegistrationIndustries(current: ProfileScreenData, industries: RegistrationIndustries, draft: RegistrationManualProfile | null): ProfileScreenData {
  const { primary, performanceProfile, performanceDraft } = registrationPerformance(readReferenceRegistration(), draft, { industries });
  const primaryIndustries = primary ? [primary, ...industries.items.filter(item => item !== primary)] : industries.items;
  const { capability, primaryIndustry } = performanceProfile;
  const license = capability.representativeLicenseStatus;
  // 주력 업종을 바꿔도 평가액은 조회하거나 입력했던 업종에 남는다.
  const groups = industries.items.flatMap(item => {
    const edited = performanceDraft?.amountKrw && item.code === performanceDraft.primaryIndustryCode ? performanceDraft : null;
    const amountKrw = edited?.amountKrw ?? (item.code === primaryIndustry?.code ? capability.amountKrw : null);
    if (amountKrw === null || !item.industryId) return [];
    return [{
      industryId: item.industryId, industryCode: item.code, industryName: item.name,
      assessments: [{
        assessmentId: `preview-capability-${item.industryId}`, version: 1, assessmentSubjectName: item.name,
        amountKrw, assessmentYear: edited ? edited.assessmentYear : capability.assessmentYear,
        representativeLicense: edited ? edited.representativeLicense : license === "UNKNOWN" ? null : license === "YES",
      }],
    }];
  });
  const representative = groups.find(group => group.industryCode === performanceDraft?.primaryIndustryCode) ?? groups[0];
  return {
    ...current,
    presentation: current.presentation && { ...current.presentation, industries: primaryIndustries.map(item => item.name) },
    basic: {
      ...current.basic, primaryIndustry: primary ?? null, primaryIndustries,
      registrationRepresentativeLicense: performanceDraft?.amountKrw === "" ? performanceDraft.representativeLicense : null,
    },
    capabilities: {
      asOf: null, industries: groups, unmappedObservationCount: 0, representativeStatus: representative ? "SELECTED" : "NONE",
      representativeAssessmentId: representative?.assessments[0].assessmentId ?? null,
    },
  };
}

export function applyPreviewPerformance(current: ProfileScreenData, draft: RegistrationManualProfile | null, industries?: RegistrationIndustries): ProfileScreenData {
  const profile = industries ? applyRegistrationIndustries(current, industries, draft) : current;
  if (!draft) return profile;
  const certifications: ProfileScreenData["certifications"] = current.certifications && {
    items: current.certifications.items.map(item => {
      const value = draft.certifications[item.type];
      return value === undefined ? item : { ...item, status: value === null ? "UNKNOWN" : value ? "YES" : "NO" };
    }),
  };
  if (industries) return { ...profile, certifications };
  const capabilities = current.capabilities;
  return {
    ...current, certifications,
    basic: draft.amountKrw === "" ? { ...current.basic, registrationRepresentativeLicense: draft.representativeLicense } : current.basic,
    capabilities: !capabilities || draft.amountKrw === "" ? capabilities : { ...capabilities, industries: capabilities.industries.map(industry => ({
      ...industry, assessments: industry.assessments.map(item => item.assessmentId !== capabilities.representativeAssessmentId ? item : {
        ...item, amountKrw: draft.amountKrw, representativeLicense: draft.representativeLicense,
      }),
    })) },
  };
}

export function FigmaPerformance({ frameId, manual, industries, draft: manualPerformance, onSave, onEdit, onBack, onNext, onRetry, fromBusinessNumber = false }: {
  frameId: string;
  manual: boolean;
  industries?: RegistrationIndustries;
  draft: RegistrationManualProfile | null;
  onSave: (value: RegistrationManualProfile) => void;
  onEdit: () => void;
  onBack: () => void;
  onNext: () => void;
  onRetry: () => void;
  fromBusinessNumber?: boolean;
}) {
  const [firstStep, setFirstStep] = useState<"amount" | "license" | "certifications">(() =>
    ["4051:81951", "4051:83564", "3140:123469", "4001:69269", "4051:75551", "4052:69649", "3135:82035"].includes(frameId) ? "license"
      : certificationFrames.includes(frameId) ? "certifications" : "amount");
  const original = previewProfile(frameId);
  const lookupFailed = original.capability.source === null;
  const { performanceProfile: profile, performanceDraft: draft } = registrationPerformance(original, manualPerformance, { industries });
  if (manual) {
    const initial = draft ?? (lookupFailed && firstStep !== "amount" ? { ...manualExample, certifications: { WOMEN_OWNED: null, DISABLED_OWNED: null, SOCIAL_ENTERPRISE: null } } : null);
    const source = firstStep === "amount" || lookupFailed ? profile : { ...profile, capability: { ...profile.capability, representativeLicenseStatus: "YES" as const } };
    return <ManualPerformanceEntry lookupFailed={lookupFailed} profile={source} initial={initial} initialStep={firstStep} onBack={onBack} onConfirm={onSave} />;
  }
  return <CompanyPublicProfileConfirmation profile={profile} draft={draft} onBack={onBack} detailedLabels={frameId === "4051:83848"}
    fromBusinessNumber={fromBusinessNumber}
    onEdit={() => { setFirstStep("amount"); onEdit(); }} onConfirm={onNext}
    onRetry={lookupFailed ? onRetry : undefined} />;
}
