import type { CapabilityWrite, PublicCertification } from "./api-types.ts";
import { createCompanyCapability, getCompanyConstructionCapabilities, getCompanyPublicCertifications, updateCompanyCapability, updateCompanyCertification } from "./client.ts";
export type RegistrationManualProfile = CapabilityWrite & {
  primaryIndustryCode: string | null;
  /** Only a backend-resolved ID, e.g. the number-registration connection. Never derive it from an industry code. */
  resolvedIndustry?: { industryId: number; code: string; name: string } | null;
  certifications: Partial<Record<PublicCertification["type"], boolean | null>>;
};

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
