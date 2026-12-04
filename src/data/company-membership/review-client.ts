import { authenticatedFetch } from "../auth/authenticated-fetch.ts";
import type { CommonResponse } from "@/data/auth/api-types";

import type {
  ApproveCompanyMembershipRequest,
  CompanyMembershipRequestReviewPageResponse,
  CompanyMembershipRequestReviewResponse,
  RejectCompanyMembershipRequest,
} from "./review-api-types";

const DEFAULT_API_BASE_URL = "http://localhost:8080";

export class CompanyMembershipReviewApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(status: number, code?: string, message?: string) {
    super(message ?? code ?? `COMPANY_MEMBERSHIP_REVIEW_HTTP_${status}`);
    this.name = "CompanyMembershipReviewApiError";
    this.status = status;
    this.code = code;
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
  const body = (await response.json()) as CommonResponse<T>;
  if (!response.ok || !body.isSuccess || body.data === undefined) {
    throw new CompanyMembershipReviewApiError(response.status, body.code, body.message);
  }
  return body.data;
}

function reviewPath(companyId: number): string {
  return `/api/v1/companies/${companyId}/membership-requests`;
}

export function getCompanyMembershipRequests(
  accessToken: string,
  companyId: number,
  page: number,
  size: number,
): Promise<CompanyMembershipRequestReviewPageResponse> {
  const query = new URLSearchParams({ page: String(page), size: String(size) });
  return request(accessToken, `${reviewPath(companyId)}?${query.toString()}`);
}

export function getCompanyMembershipRequestReview(
  accessToken: string,
  companyId: number,
  requestId: number,
): Promise<CompanyMembershipRequestReviewResponse> {
  return request(accessToken, `${reviewPath(companyId)}/${requestId}`);
}

export function approveCompanyMembershipRequest(
  accessToken: string,
  companyId: number,
  requestId: number,
  command: ApproveCompanyMembershipRequest,
): Promise<CompanyMembershipRequestReviewResponse> {
  return request(accessToken, `${reviewPath(companyId)}/${requestId}/approval`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(command),
  });
}

export function rejectCompanyMembershipRequest(
  accessToken: string,
  companyId: number,
  requestId: number,
  command: RejectCompanyMembershipRequest,
): Promise<CompanyMembershipRequestReviewResponse> {
  return request(accessToken, `${reviewPath(companyId)}/${requestId}/rejection`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(command),
  });
}
