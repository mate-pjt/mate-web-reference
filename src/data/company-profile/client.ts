import { authenticatedFetch } from "../auth/authenticated-fetch.ts";
import { readLosslessJson } from "../shared/lossless-json.ts";
import type { CommonResponse } from "@/data/auth/api-types";
import type {
  CapabilityAssessment, CapabilityField, CapabilityWrite, PublicCertification, ProfileProposal, PreferredBidNoticeAmountRange,
  CompanyBasicInformationUpdateRequest,
  CompanyBasicProfileResponse,
  CompanyBidNoticePreferenceResponse,
  CompanyContactInformationResponse,
  CompanyProfilePhotoUploadSessionResponse,
  CompanyConstructionCapabilityAssessmentsResponse,
  CompanyProfileDataStatusesResponse,
  CompanyProfileEnrichmentRunResponse,
  CompanyProfileProposalPageResponse,
  CompanyPublicCertificationsResponse,
} from "./api-types";

const DEFAULT_API_BASE_URL = "http://localhost:8080";

export class CompanyProfileApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly data?: unknown;
  /** 서버가 보낸 한국어 오류 설명이다. 입력 오류(400)를 화면에 그대로 보여 줄 때 쓴다. */
  readonly serverMessage?: string;
  constructor(
    status: number,
    code?: string,
    data?: unknown,
    serverMessage?: string,
  ) {
    super(code ?? `COMPANY_PROFILE_HTTP_${status}`);
    this.name = "CompanyProfileApiError";
    this.status = status;
    this.code = code;
    this.data = data;
    this.serverMessage = serverMessage;
  }
}

function apiUrl(path: string): string {
  const baseUrl = process.env.NEXT_PUBLIC_MATE_API_BASE_URL ?? DEFAULT_API_BASE_URL;
  return `${baseUrl.replace(/\/$/, "")}${path}`;
}

async function request<T>(accessToken: string, path: string, init?: RequestInit): Promise<T> {
  const response = await authenticatedFetch(apiUrl(path), {
    ...init,
    cache: "no-store",
    credentials: "include",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${accessToken}`,
      ...init?.headers,
    },
  });
  if (response.status === 204 && response.ok) return undefined as T;
  const body = await readLosslessJson<CommonResponse<T>>(response);
  if (!response.ok || !body.isSuccess || body.data === undefined) {
    throw new CompanyProfileApiError(response.status, body.code, body.data, body.message);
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

/** 주력 업종 목록·대표 업종·주소·개업일을 한 번에 바꾸고 저장된 기본 정보 전체를 돌려받는다. */
export function updateCompanyBasicInformation(
  accessToken: string,
  companyId: number,
  body: CompanyBasicInformationUpdateRequest,
): Promise<CompanyBasicProfileResponse> {
  return request(accessToken, `/api/v1/companies/${companyId}/basic-information`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

/** 고른 사진의 형식·크기·SHA-256으로 저장소 PUT 주소를 받는다. 이 단계에서는 회사 사진이 바뀌지 않는다. */
export function createCompanyProfilePhotoUploadSession(
  accessToken: string,
  companyId: number,
  body: { readonly contentType: string; readonly sizeBytes: number; readonly sha256: string },
): Promise<CompanyProfilePhotoUploadSessionResponse> {
  return request(accessToken, `/api/v1/companies/${companyId}/profile-photo/upload-sessions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

/** 저장소에 올린 사진을 서버가 확인한 뒤 회사 사진으로 바꾸고, 바뀐 기본 정보 전체를 돌려받는다. */
export function replaceCompanyProfilePhoto(
  accessToken: string,
  companyId: number,
  uploadId: string,
): Promise<CompanyBasicProfileResponse> {
  return request(accessToken, `/api/v1/companies/${companyId}/profile-photo`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ uploadId }),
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

export async function getCompanyProfileChangeProposals(
  accessToken: string,
  companyId: number,
): Promise<CompanyProfileProposalPageResponse> {
  // Server page size is capped at 2. Gather all pages, deduplicating if a new
  // proposal shifts page boundaries during this read. Versions still guard writes.
  const items = new Map<string, ProfileProposal>();
  let page = 0, totalPages = 1, result: CompanyProfileProposalPageResponse;
  do {
    result = await request<CompanyProfileProposalPageResponse>(accessToken, `/api/v1/companies/${companyId}/profile-change-proposals?page=${page}&size=2`);
    for (const item of result.items) items.set(item.proposalId, item);
    totalPages = result.totalPages;
    page++;
  } while (page < totalPages);
  return { ...result!, items: [...items.values()] };
}

export function updateCompanyCapability(accessToken: string, companyId: number, assessmentId: string, value: CapabilityWrite, expectedVersion: number): Promise<CapabilityAssessment> {
  return request(accessToken, `/api/v1/companies/${companyId}/construction-capability-assessments/${assessmentId}`, {
    method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...value, expectedVersion }),
  });
}
export function createCompanyCapability(accessToken: string, companyId: number, value: CapabilityWrite & { industryId: number; assessmentSubjectName: string }): Promise<CapabilityAssessment> {
  return request(accessToken, `/api/v1/companies/${companyId}/construction-capability-assessments`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(value),
  });
}
export function updateCompanyCertification(accessToken: string, companyId: number, type: PublicCertification["type"], value: boolean | null, expectedVersion: number): Promise<PublicCertification> {
  return request(accessToken, `/api/v1/companies/${companyId}/public-certifications/${type}`, {
    method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ value, expectedVersion }),
  });
}
export function updateCompanyBidPreference(accessToken: string, companyId: number, preferredBidNoticeAmountRange: PreferredBidNoticeAmountRange): Promise<CompanyBidNoticePreferenceResponse> {
  return request(accessToken, `/api/v1/companies/${companyId}/bid-notice-preferences`, {
    method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ preferredBidNoticeAmountRange }),
  });
}
export function decideCompanyProfileProposal(accessToken: string, companyId: number, proposalId: string, items: readonly { itemId: string; expectedVersion: number; decision: "ACCEPT" | "REJECT"; acceptedCapabilityField?: CapabilityField }[]): Promise<{ proposal: ProfileProposal; conflictReason: string | null }> {
  return request(accessToken, `/api/v1/companies/${companyId}/profile-change-proposals/${proposalId}/decisions`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items }),
  });
}

export function deleteCompanyCapability(accessToken: string, companyId: number, assessmentId: string): Promise<void> {
  return request(accessToken, `/api/v1/companies/${companyId}/construction-capability-assessments/${assessmentId}`, { method: "DELETE" });
}
export function getCompanyPublicProcurementPerformances(accessToken: string, companyId: number, fromYear?: number, toYear?: number): Promise<import("./api-types").CompanyPublicProcurementPerformancesResponse> {
  const query = new URLSearchParams();
  if (fromYear !== undefined) query.set("fromYear", String(fromYear));
  if (toYear !== undefined) query.set("toYear", String(toYear));
  return request(accessToken, `/api/v1/companies/${companyId}/public-procurement-performances?${query}`);
}

/** 시공능력평가·공공 인증·공사실적 묶음별 자료 상태를 읽는다. 외부 수집은 시작하지 않는다. */
export function getCompanyProfileDataStatuses(accessToken: string, companyId: number): Promise<CompanyProfileDataStatusesResponse> {
  return request(accessToken, `/api/v1/companies/${companyId}/profile-data-statuses`);
}
