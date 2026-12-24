import { previewAwareFetch } from "../reference-preview/live-transport.ts";
import { authenticatedFetch } from "../auth/authenticated-fetch.ts";
import { readLosslessJson } from "../shared/lossless-json.ts";
import type { CommonResponse } from "@/data/auth/api-types";

import type {
  AccountBusinessConnectionResponse,
  CompanyDocumentProcessingResponse,
  CompanyRegistrationProposalResponse,
  CreateCompanyDocumentRequest,
  CreateCompanyDocumentResponse,
  CreateCompanyDocumentVersionRequest,
  CurrentCompanyRegistrationRequest,
  IndustrySearchResponse,
  UnverifiedCompanyRegistrationResponse,
  UnverifiedCompanyRegistrationRequest,
  VerifiedCompanyRegistrationResponse,
} from "./api-types";

const DEFAULT_API_BASE_URL = "http://localhost:8080";

export class CompanyOnboardingApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(status: number, code?: string) {
    super(code ?? `COMPANY_ONBOARDING_HTTP_${status}`);
    this.name = "CompanyOnboardingApiError";
    this.status = status;
    this.code = code;
  }
}

function apiUrl(path: string): string {
  const baseUrl = process.env.NEXT_PUBLIC_MATE_API_BASE_URL ?? DEFAULT_API_BASE_URL;
  return `${baseUrl.replace(/\/$/, "")}${path}`;
}

async function request<T>(
  accessToken: string,
  path: string,
  init?: RequestInit,
  { requireData = true, keepsStatusWithoutBody = false, emptyAsNull = false } = {},
): Promise<T> {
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
  // 연결 ID로 삭제하는 경로가 없는 서버는 본문 없이 404를 반환할 수 있다.
  if (init?.method === "DELETE" && response.status === 404) throw new CompanyOnboardingApiError(404);
  if (emptyAsNull && response.status === 204) return null as T;
  let body: CommonResponse<T>;
  try {
    body = (await readLosslessJson(response)) as CommonResponse<T>;
  } catch (cause) {
    // 서버 앞단은 읽을 수 있는 본문 없이 거절할 수 있다. 서류 생성은 상태 코드만으로도 거절 여부를 정한다.
    if (keepsStatusWithoutBody && !response.ok) throw new CompanyOnboardingApiError(response.status);
    throw cause;
  }

  if (!response.ok || !body.isSuccess || (requireData && body.data === undefined)) {
    throw new CompanyOnboardingApiError(response.status, body.code);
  }
  return body.data as T;
}

export async function sha256Hex(file: File): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function createCompanyDocument(
  accessToken: string,
  idempotencyKey: string,
  metadata: CreateCompanyDocumentRequest,
): Promise<CreateCompanyDocumentResponse> {
  return request(accessToken, "/api/v1/company-documents", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify(metadata),
  }, { keepsStatusWithoutBody: true });
}

export function createCompanyDocumentVersion(
  accessToken: string,
  idempotencyKey: string,
  documentId: string,
  metadata: CreateCompanyDocumentVersionRequest,
): Promise<CreateCompanyDocumentResponse> {
  return request(accessToken, `/api/v1/company-documents/${documentId}/versions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify(metadata),
  }, { keepsStatusWithoutBody: true });
}

export async function uploadCompanyDocumentObject(
  upload: CreateCompanyDocumentResponse["upload"],
  file: File,
): Promise<void> {
  const response = await previewAwareFetch(upload.url, {
    method: upload.method,
    headers: upload.headers,
    credentials: "omit",
    body: file,
  });
  if (!response.ok) {
    throw new CompanyOnboardingApiError(response.status, "COMPANY_DOCUMENT_UPLOAD_FAILED");
  }
}

export function completeCompanyDocumentUpload(
  accessToken: string,
  documentId: string,
  versionId: string,
): Promise<{ readonly status: string }> {
  return request(
    accessToken,
    `/api/v1/company-documents/${documentId}/versions/${versionId}/upload-completions`,
    { method: "POST" },
  );
}

export function getCompanyDocumentProcessing(
  accessToken: string,
  documentId: string,
): Promise<CompanyDocumentProcessingResponse> {
  return request(accessToken, `/api/v1/company-documents/${documentId}`);
}

/** 아직 회사에 연결하지 않은 내 서류. 계정마다 하나만 있고, 없으면 서버가 본문 없는 `204`로 답한다. */
export function getInProgressCompanyDocument(
  accessToken: string,
): Promise<CompanyDocumentProcessingResponse | null> {
  return request(accessToken, "/api/v1/company-documents/in-progress", undefined, { emptyAsNull: true });
}

export function getCompanyRegistrationProposal(
  accessToken: string,
  proposalId: string,
): Promise<CompanyRegistrationProposalResponse> {
  return request(accessToken, `/api/v1/company-registration-proposals/${proposalId}`);
}

export function registerVerifiedCompany(
  accessToken: string,
  idempotencyKey: string,
  registration: CurrentCompanyRegistrationRequest,
): Promise<VerifiedCompanyRegistrationResponse> {
  return request(accessToken, "/api/v1/company-registrations", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify(registration),
  });
}

export function registerUnverifiedCompany(
  accessToken: string,
  idempotencyKey: string,
  registration: UnverifiedCompanyRegistrationRequest,
): Promise<UnverifiedCompanyRegistrationResponse> {
  return request(accessToken, "/api/v1/unverified-company-registrations", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify(registration),
  });
}

export async function searchIndustries(
  accessToken: string,
  keyword: string,
): Promise<IndustrySearchResponse> {
  // 서버의 keyword는 업종명만 검색하므로 숫자는 전체 목록에서 코드와 이름을 함께 대조한다.
  const numeric = /^\d+$/.test(keyword);
  const query = new URLSearchParams({ keyword: numeric ? "" : keyword });
  const result = await request<IndustrySearchResponse>(accessToken, `/api/v1/industries?${query.toString()}`);
  if (!numeric) return result;
  const items = result.items.filter(item => item.code.includes(keyword) || item.name.includes(keyword));
  return { items, totalCount: items.length };
}

export function createAccountBusinessConnection(
  accessToken: string,
  idempotencyKey: string,
  businessNumber: string,
): Promise<AccountBusinessConnectionResponse> {
  return request(accessToken, "/api/v1/account-business-connections", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify({ businessNumber }),
  });
}

export function getCurrentAccountBusinessConnection(
  accessToken: string,
): Promise<AccountBusinessConnectionResponse> {
  return request(accessToken, "/api/v1/account-business-connections/current");
}

export function clearAccountBusinessConnection(accessToken: string, connectionId: string): Promise<void> {
  return request(accessToken, `/api/v1/account-business-connections/${encodeURIComponent(connectionId)}`, {
    method: "DELETE",
  }, { requireData: false });
}

export function retryCompanyDocumentOcr(
  accessToken: string,
  idempotencyKey: string,
  documentId: string,
  versionId: string,
): Promise<{ readonly status: string }> {
  return request(
    accessToken,
    `/api/v1/company-documents/${documentId}/versions/${versionId}/ocr-attempts`,
    { method: "POST", headers: { "Idempotency-Key": idempotencyKey } },
  );
}

export function retryBusinessRegistrationVerification(
  accessToken: string,
  idempotencyKey: string,
  documentId: string,
  versionId: string,
): Promise<{ readonly status: string }> {
  return request(
    accessToken,
    `/api/v1/company-documents/${documentId}/versions/${versionId}/verification-attempts`,
    { method: "POST", headers: { "Idempotency-Key": idempotencyKey } },
  );
}
