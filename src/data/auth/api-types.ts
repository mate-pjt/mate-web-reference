export type CommonResponse<T> = {
  readonly isSuccess: boolean;
  readonly data?: T;
  readonly code?: string;
  readonly message?: string;
  readonly traceId?: string;
  readonly retryAfterSeconds?: number;
};

export type CompanyOnboardingAction =
  | "START_NOW"
  | "FIND_COMPANY"
  | "REGISTER_COMPANY";

export type AuthenticationResponse = {
  readonly accessToken: string;
  readonly tokenType: "Bearer";
  readonly expiresInSeconds: number;
  readonly account: {
    readonly id: number;
    readonly email: string;
    readonly nickname?: string | null;
  };
  readonly companyContext: {
    readonly companyId: number;
    readonly role: string;
  } | null;
  readonly companyOnboarding: {
    readonly status: "NOT_STARTED" | "COMPLETED";
    readonly availableActions: readonly CompanyOnboardingAction[];
  };
};

export type AccountWithdrawalConfirmation = {
  readonly acknowledged: true;
  readonly confirmation: "확인했어요";
};

export type RequiredAgreement = {
  readonly code: string;
  readonly version: string;
  readonly title: string;
  readonly content: string | null;
};

export type SocialSignupContextResponse = {
  readonly verifiedEmail: string;
  readonly suggestedName: string | null;
  readonly profileImageUrl: string | null;
  readonly expiresAt: string;
  readonly requiredAgreements: readonly RequiredAgreement[];
};

export type CompleteSocialSignupRequest = {
  readonly name: string;
  readonly birthDate?: string;
  readonly mobilePhone?: string;
  readonly agreementAcceptances: readonly {
    readonly code: string;
    readonly version: string;
  }[];
};
