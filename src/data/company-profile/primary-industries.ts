import type {
  CompanyBasicProfileResponse,
  CompanyPrimaryIndustry,
} from "./api-types";

export function companyPrimaryIndustries(
  profile: Pick<CompanyBasicProfileResponse, "primaryIndustries" | "primaryIndustry">,
): readonly CompanyPrimaryIndustry[] {
  if (profile.primaryIndustries !== undefined) return profile.primaryIndustries;
  return profile.primaryIndustry ? [profile.primaryIndustry] : [];
}
