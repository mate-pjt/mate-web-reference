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
