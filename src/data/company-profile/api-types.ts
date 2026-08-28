export type CompanyBasicProfileResponse = {
  readonly companyId: number;
  readonly companyName: string;
  readonly businessNumber: string;
  readonly representativeName: string | null;
  readonly verificationStatus: string;
  readonly address: {
    readonly zipCode: string | null;
    readonly baseAddress: string | null;
    readonly detailAddress: string | null;
  } | null;
  readonly telephoneNumber: string | null;
  readonly establishedYear: number | null;
  readonly primaryIndustry: {
    readonly code: string;
    readonly name: string;
  } | null;
  readonly updatedAt: string;
};

export type CompanyContactInformationResponse = {
  readonly telephoneNumber: string | null;
  readonly updatedAt: string;
};
