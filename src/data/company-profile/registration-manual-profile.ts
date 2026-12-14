import type { CapabilityWrite, PublicCertification } from "./api-types.ts";
import type { CompanyRegistrationManualProfileRequest, CompanyRegistrationProfileResponse } from "../company-onboarding/api-types.ts";
import { createCompanyCapability, getCompanyConstructionCapabilities, getCompanyPublicCertifications, updateCompanyCapability, updateCompanyCertification } from "./client.ts";
export type RegistrationManualProfile = CapabilityWrite & {
  primaryIndustryCode: string | null;
  /** Only a backend-resolved ID, e.g. the number-registration connection. Never derive it from an industry code. */
  resolvedIndustry?: { industryId: number; code: string; name: string } | null;
  certifications: Partial<Record<PublicCertification["type"], boolean | null>>;
};

export type RegistrationManualProfileSplit = {
  /** 회사 등록 요청에 함께 보내 같은 transaction에서 저장할 값. 없으면 등록 요청에 넣지 않는다. */
  readonly manualProfile?: CompanyRegistrationManualProfileRequest;
  /** 등록이 끝난 뒤 별도 수기 API로 저장할 값. 없으면 null이다. */
  readonly afterRegistration: RegistrationManualProfile | null;
};

/**
 * 등록 선택이 새 회사가 아니라 기존 회사에 저장되는지 판단한다.
 * 같은 번호 회사 충돌 선택과 미인증 회사 번호 정정은 모두 기존 회사를 인증 회사로 바꾸므로, 수기 값이 기존 값과 겹칠 수 있다.
 */
export function registersIntoExistingCompany(selection: { readonly conflictChoice?: unknown; readonly businessNumberCorrectionChoice?: unknown }): boolean {
  return Boolean(selection.conflictChoice) || Boolean(selection.businessNumberCorrectionChoice);
}

/**
 * 직접 입력한 값을 등록 요청에 함께 보낼 부분과 등록 뒤 별도 API로 저장할 부분으로 나눈다.
 * 공개 실적 조회에서 시공능력평가액을 찾지 못해 직접 입력한 값이면 등록 요청에 싣는다. 인증은 조회 값과 다른 종류만 싣는다.
 * 조회된 실적이나 기존 회사의 값은 등록 뒤 별도 API로 고친다. 단, 금액 없이 답한 대표 면허는 원본 평가와 별개로 등록 시 저장한다.
 * 업종 ID를 모르는 평가액은 등록 요청에 실을 수 없으므로 등록 뒤 저장 경로에 남겨 기존 안내를 그대로 보여 준다.
 */
export function splitRegistrationManualProfile(
  draft: RegistrationManualProfile | null,
  profile: Pick<CompanyRegistrationProfileResponse, "capability" | "certifications">,
  { existingCompany = false }: { readonly existingCompany?: boolean } = {},
): RegistrationManualProfileSplit {
  if (!draft) return { afterRegistration: null };
  const licenseOnly = draft.amountKrw === "" && draft.representativeLicense !== null
    ? { representativeLicense: draft.representativeLicense } : undefined;
  if (profile.capability.amountKrw !== null || existingCompany) {
    if (!licenseOnly) return { afterRegistration: draft };
    return {
      manualProfile: licenseOnly,
      afterRegistration: Object.keys(draft.certifications).length ? { ...draft, representativeLicense: null } : null,
    };
  }
  const industry = draft.resolvedIndustry;
  const capabilityReady = draft.amountKrw !== "" && /^\d{1,20}$/.test(draft.amountKrw) && !!industry
    && industry.code === draft.primaryIndustryCode && Number.isSafeInteger(industry.industryId) && industry.industryId > 0;
  const constructionCapability = capabilityReady && industry ? {
    industryId: industry.industryId,
    assessmentSubjectName: industry.name,
    amountKrw: BigInt(draft.amountKrw).toString(),
    assessmentYear: draft.assessmentYear,
    representativeLicense: draft.representativeLicense,
  } : undefined;
  const changed = Object.entries(draft.certifications).filter(([type, value]) => {
    const status = profile.certifications[type as keyof typeof profile.certifications]?.status ?? "UNKNOWN";
    return (value ?? null) !== (status === "UNKNOWN" ? null : status === "YES");
  });
  const publicCertifications = changed.length ? Object.fromEntries(changed) as CompanyRegistrationManualProfileRequest["publicCertifications"] : undefined;
  const manualProfile = constructionCapability || licenseOnly || publicCertifications
    ? {
        ...(constructionCapability ? { constructionCapability } : {}),
        ...licenseOnly,
        ...(publicCertifications ? { publicCertifications } : {}),
      }
    : undefined;
  const afterRegistration = draft.amountKrw !== "" && !capabilityReady ? { ...draft, certifications: {} } : null;
  return { ...(manualProfile ? { manualProfile } : {}), afterRegistration };
}

/** Registration and manual edits commit separately. Retry re-reads versions and acknowledged values. */
export async function saveRegistrationManualProfile(token: string, companyId: number, draft: RegistrationManualProfile): Promise<void> {
  const errors: string[] = [];
  try {
    if (draft.amountKrw !== "") {
      if (!/^\d{1,20}$/.test(draft.amountKrw)) throw new Error("시공능력평가액은 20자리 이하 숫자로 입력해 주세요.");
      const capabilities = await getCompanyConstructionCapabilities(token, companyId);
      const all = capabilities.industries.flatMap(i => i.assessments);
      const industry = capabilities.industries.find(i => i.industryCode === draft.primaryIndustryCode);
      const selected = industry?.assessments.find(a => a.assessmentId === capabilities.representativeAssessmentId)
        ?? (industry?.assessments.length === 1 ? industry.assessments[0] : !draft.primaryIndustryCode ? all.find(a => a.assessmentId === capabilities.representativeAssessmentId) ?? (all.length === 1 ? all[0] : undefined) : undefined);
      const amountKrw = BigInt(draft.amountKrw).toString();
      const value = { amountKrw, assessmentYear: draft.assessmentYear, representativeLicense: draft.representativeLicense };
      if (selected) {
        if (String(selected.amountKrw) !== amountKrw || selected.representativeLicense !== draft.representativeLicense || selected.assessmentYear !== draft.assessmentYear) await updateCompanyCapability(token, companyId, selected.assessmentId, value, selected.version);
      } else if (!industry && draft.resolvedIndustry && draft.resolvedIndustry.code === draft.primaryIndustryCode && Number.isSafeInteger(draft.resolvedIndustry.industryId) && draft.resolvedIndustry.industryId > 0) {
        await createCompanyCapability(token, companyId, { ...value, industryId: draft.resolvedIndustry.industryId, assessmentSubjectName: draft.resolvedIndustry.name });
      } else {
        throw new Error("등록한 업종의 평가 항목을 특정할 수 없어요. 서류 등록에서 처음 입력하는 실적은 업종 식별정보가 제공된 뒤 저장할 수 있어요. 입력 금액은 아래에서 확인해 주세요.");
      }
    }
  } catch (error) { errors.push(error instanceof Error ? error.message : "실적을 저장하지 못했어요."); }
  // A missing capability mapping must not prevent independent certification writes.
  try {
    const certifications = await getCompanyPublicCertifications(token, companyId);
    for (const item of certifications.items) {
      if (!(item.type in draft.certifications)) continue;
      const value = draft.certifications[item.type] ?? null;
      if ((item.status === "UNKNOWN" ? null : item.status === "YES") === value) continue;
      try { await updateCompanyCertification(token, companyId, item.type, value, item.version); }
      catch { errors.push(`${item.type} 인증을 저장하지 못했어요.`); }
    }
  } catch { errors.push("인증 상태를 확인하지 못했어요."); }
  if (errors.length) throw new Error(errors.join(" "));
}
