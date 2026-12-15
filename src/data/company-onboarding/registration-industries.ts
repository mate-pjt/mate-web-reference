import type { CompanyRegistrationProfileResponse, IndustrySearchItemResponse } from "./api-types";
import type { RegistrationManualProfile } from "../company-profile/registration-manual-profile";

export type RegistrationIndustry = Pick<IndustrySearchItemResponse, "name" | "code"> & {
  readonly industryId?: number;
  readonly imported?: boolean;
};

export type RegistrationIndustries = {
  readonly items: readonly RegistrationIndustry[];
  readonly primaryIndustryCode: string | null;
};

export function registrationIndustries(
  profile: CompanyRegistrationProfileResponse,
  resolved: RegistrationManualProfile["resolvedIndustry"],
  requirePrimaryChoice = false,
): RegistrationIndustries {
  const primary = profile.primaryIndustry ?? resolved;
  const items = new Map<string, RegistrationIndustry>();
  for (const industry of [primary, ...(profile.registeredIndustries ?? []), resolved]) {
    if (!industry) continue;
    const code = industry.code.trim();
    if (!code || items.has(code) && !("industryId" in industry)) continue;
    items.set(code, { ...industry, code, imported: true });
  }
  const primaryIndustryCode = primary?.code.trim() || (requirePrimaryChoice ? null : items.keys().next().value ?? null);
  return { items: [...items.values()], primaryIndustryCode };
}

export function industryTarget(industry?: RegistrationIndustry): RegistrationManualProfile["resolvedIndustry"] {
  if (!industry?.industryId || !Number.isSafeInteger(industry.industryId) || industry.industryId < 1) return null;
  const { industryId, code, name } = industry;
  return { industryId, code, name };
}

/** 주력이 바뀌어도 수기로 작성한 시평액은 입력 당시 업종에 남는다. 업종을 제외하면 해당 실적만 비운다. */
export function retainIndustryPerformance(draft: RegistrationManualProfile | null, industries: RegistrationIndustries) {
  if (!draft) return null;
  // 금액을 지운 뒤 새 업종에 입력할 때 이전 업종의 평가연도와 대표면허가 따라가지 않게 한다.
  const keepTarget = draft.amountKrw === ""
    ? draft.primaryIndustryCode === industries.primaryIndustryCode
    : !draft.primaryIndustryCode || industries.items.some(item => item.code === draft.primaryIndustryCode);
  if (keepTarget) return draft;
  return { ...draft, amountKrw: "", assessmentYear: null, representativeLicense: null, primaryIndustryCode: null, resolvedIndustry: null };
}

export function registrationPerformance(
  profile: CompanyRegistrationProfileResponse,
  manualPerformance: RegistrationManualProfile | null,
  { industries, initialResolvedIndustry, showUnassignedAmount }: {
    industries?: RegistrationIndustries;
    initialResolvedIndustry?: RegistrationManualProfile["resolvedIndustry"];
    showUnassignedAmount?: boolean;
  },
) {
  if (!industries) {
    return { primary: undefined, target: initialResolvedIndustry ?? undefined, performanceProfile: profile, performanceDraft: manualPerformance };
  }
  const importedCode = profile.primaryIndustry?.code ?? initialResolvedIndustry?.code;
  const primary = industries.items.find(item => item.code === industries.primaryIndustryCode);
  // 조회 실적은 원래 업종에 저장하고, 조회 업종을 알 수 없으면 직접 선택한 주력에 새로 입력한다.
  const imported = industries.items.find(item => item.code === importedCode);
  const target = profile.capability.amountKrw !== null && imported ? imported : primary;
  const changedIndustry = target?.code !== importedCode;
  // 업종을 특정할 수 없는 조회액은 확인 화면에만 표시하고 새 업종의 입력값으로 옮기지 않는다.
  const keepUnassignedAmount = showUnassignedAmount && !importedCode && profile.capability.amountKrw !== null;
  // 회사 인증만 수정한 빈 초안보다 다시 추가된 업종의 조회 실적을 우선한다.
  const resetEmptyDraft = manualPerformance?.amountKrw === ""
    && manualPerformance.primaryIndustryCode !== target?.code;
  const performanceDraft = resetEmptyDraft ? null : manualPerformance;
  const performanceProfile: CompanyRegistrationProfileResponse = {
    ...profile,
    ...(changedIndustry && !keepUnassignedAmount ? {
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
  return { primary, target, performanceProfile, performanceDraft };
}
