import type { CommonResponse } from "@/data/auth/api-types";
import type {
  CompanyBasicProfileResponse,
  CompanyBidNoticePreferenceResponse,
  CompanyContactInformationResponse,
  CompanyConstructionCapabilityAssessmentsResponse,
  CompanyProfileProposalDecisionRequest,
  CompanyProfileProposalDecisionResponse,
  CompanyProfileEnrichmentRunResponse,
  CompanyProfileProposalPageResponse,
  CompanyPublicCertificationsResponse,
} from "./api-types";

const DEFAULT_API_BASE_URL = "http://localhost:8080";

export class CompanyProfileApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly data?: unknown;

  constructor(
    status: number,
    code?: string,
    data?: unknown,
  ) {
    super(code ?? `COMPANY_PROFILE_HTTP_${status}`);
    this.name = "CompanyProfileApiError";
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

function apiUrl(path: string): string {
  const baseUrl = process.env.NEXT_PUBLIC_MATE_API_BASE_URL ?? DEFAULT_API_BASE_URL;
  return `${baseUrl.replace(/\/$/, "")}${path}`;
}

async function request<T>(accessToken: string, path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(apiUrl(path), {
    ...init,
    cache: "no-store",
    credentials: "include",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${accessToken}`,
      ...init?.headers,
    },
  });
  const body = (await response.json()) as CommonResponse<T>;
  if (!response.ok || !body.isSuccess || body.data === undefined) {
    throw new CompanyProfileApiError(response.status, body.code, response.status === 409 ? body.data : undefined);
  }
  return body.data;
}

export function getCompanyBasicProfile(
  accessToken: string,
  companyId: number,
): Promise<CompanyBasicProfileResponse> {
  return request(accessToken, `/api/v1/companies/${companyId}`);
}

export function updateCompanyContactInformation(
  accessToken: string,
  companyId: number,
  telephoneNumber: string | null,
): Promise<CompanyContactInformationResponse> {
  return request(accessToken, `/api/v1/companies/${companyId}/contact-information`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ telephoneNumber }),
  });
}

export function getCompanyConstructionCapabilities(
  accessToken: string,
  companyId: number,
): Promise<CompanyConstructionCapabilityAssessmentsResponse> {
  return request(accessToken, `/api/v1/companies/${companyId}/construction-capability-assessments`);
}

export function getCompanyPublicCertifications(
  accessToken: string,
  companyId: number,
): Promise<CompanyPublicCertificationsResponse> {
  return request(accessToken, `/api/v1/companies/${companyId}/public-certifications`);
}

export function getCompanyBidNoticePreference(
  accessToken: string,
  companyId: number,
): Promise<CompanyBidNoticePreferenceResponse> {
  return request(accessToken, `/api/v1/companies/${companyId}/bid-notice-preferences`);
}

export function createCompanyProfileEnrichmentRun(
  accessToken: string,
  companyId: number,
  idempotencyKey: string,
): Promise<CompanyProfileEnrichmentRunResponse> {
  return request(accessToken, `/api/v1/companies/${companyId}/profile-enrichment-runs`, {
    method: "POST",
    headers: { "Idempotency-Key": idempotencyKey },
  });
}

export function getCompanyProfileEnrichmentRun(
  accessToken: string,
  companyId: number,
  runId: string,
): Promise<CompanyProfileEnrichmentRunResponse> {
  return request(accessToken, `/api/v1/companies/${companyId}/profile-enrichment-runs/${runId}`);
}

export function getCompanyProfileChangeProposals(
  accessToken: string,
  companyId: number,
): Promise<CompanyProfileProposalPageResponse> {
  return request(accessToken, `/api/v1/companies/${companyId}/profile-change-proposals?page=0&size=2`);
}

export function decideCompanyProfileChangeProposal(
  accessToken: string,
  companyId: number,
  proposalId: string,
  decision: CompanyProfileProposalDecisionRequest,
): Promise<CompanyProfileProposalDecisionResponse> {
  return request(accessToken, `/api/v1/companies/${companyId}/profile-change-proposals/${proposalId}/decisions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(decision),
  });
}
