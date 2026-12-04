import { authenticatedFetch } from "../auth/authenticated-fetch.ts";
import type { CommonResponse } from "@/data/auth/api-types";

import type {
  CompanyMembershipApplicationContextResponse,
  CompanyMembershipRequestResponse,
  CompanySearchPageResponse,
  CreateCompanyMembershipRequest,
} from "./api-types";

const DEFAULT_API_BASE_URL = "http://localhost:8080";

export class CompanyMembershipApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(status: number, code?: string, message?: string) {
    super(message ?? code ?? `COMPANY_MEMBERSHIP_HTTP_${status}`);
    this.name = "CompanyMembershipApiError";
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
  requireData = true,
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
  const body = (await response.json()) as CommonResponse<T>;

  if (!response.ok || !body.isSuccess || (requireData && body.data === undefined)) {
    throw new CompanyMembershipApiError(response.status, body.code, body.message);
  }
  return body.data as T;
}

export function searchCompanies(
  accessToken: string,
  query: string,
  page: number,
  size: number,
): Promise<CompanySearchPageResponse> {
  const search = new URLSearchParams({
    query,
    page: String(page),
    size: String(size),
  });
  return request(accessToken, `/api/v1/companies/search?${search.toString()}`);
}

export function getCompanyMembershipApplicationContext(
  accessToken: string,
  companyId: number,
): Promise<CompanyMembershipApplicationContextResponse> {
  return request(
    accessToken,
    `/api/v1/companies/${companyId}/membership-application-context`,
  );
}

export function createCompanyMembershipRequest(
  accessToken: string,
  command: CreateCompanyMembershipRequest,
): Promise<CompanyMembershipRequestResponse> {
  return request(accessToken, "/api/v1/company-membership-requests", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(command),
  });
}

export function getMyCompanyMembershipRequest(
  accessToken: string,
): Promise<CompanyMembershipRequestResponse> {
  return request(accessToken, "/api/v1/company-membership-requests/me");
}

export function cancelCompanyMembershipRequest(
  accessToken: string,
  requestId: number,
  expectedVersion: number,
): Promise<CompanyMembershipRequestResponse> {
  const query = new URLSearchParams({ expectedVersion: String(expectedVersion) });
  return request(
    accessToken,
    `/api/v1/company-membership-requests/${requestId}?${query.toString()}`,
    { method: "DELETE" },
  );
}
