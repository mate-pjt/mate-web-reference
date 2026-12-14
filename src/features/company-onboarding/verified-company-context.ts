import { getCompanyMembershipApplicationContext, searchCompanies } from "@/data/company-membership/client";
import { normalizeBusinessNumber } from "@/data/company-onboarding/status";

/** 검색과 신청 직전에 조회한 회사의 번호·인증 여부·식별자가 모두 일치해야 신청 대상을 특정할 수 있다. */
export async function verifiedCompanyContext(accessToken: string, businessNumber: string) {
  const digits = normalizeBusinessNumber(businessNumber);
  if (!/^\d{10}$/.test(digits)) return null;
  const page = await searchCompanies(accessToken, digits, 0, 5);
  const matched = page.content.find(company =>
    company.verificationStatus === "VERIFIED" && normalizeBusinessNumber(company.businessNumber) === digits);
  if (!matched) return null;
  const context = await getCompanyMembershipApplicationContext(accessToken, matched.companyId);
  const { company } = context;
  if (company.companyId !== matched.companyId || company.verificationStatus !== "VERIFIED" ||
      normalizeBusinessNumber(company.businessNumber) !== digits) return null;
  return context;
}
