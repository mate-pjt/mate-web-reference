import { authenticatedFetch } from "../auth/authenticated-fetch.ts";
import type { CommonResponse } from "@/data/auth/api-types";

import type {
  AcceptedCompanyInvitationResponse,
  CompanyInvitationPageResponse,
  CompanyInvitationPreviewResponse,
  CompanyInvitationResponse,
  CreateCompanyInvitationRequest,
  UpdateCompanyInvitationRequest,
} from "./api-types";

const DEFAULT_API_BASE_URL = "http://localhost:8080";

export class CompanyInvitationApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(status: number, code?: string, message?: string) {
    super(message ?? code ?? `COMPANY_INVITATION_HTTP_${status}`);
    this.name = "CompanyInvitationApiError";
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
    throw new CompanyInvitationApiError(response.status, body.code, body.message);
  }
  return body.data;
}

function companyInvitationsPath(companyId: number): string {
  return `/api/v1/companies/${companyId}/membership-invitations`;
}

export function getCompanyInvitations(
  accessToken: string,
  companyId: number,
  page: number,
  size: number,
): Promise<CompanyInvitationPageResponse> {
  const query = new URLSearchParams({ page: String(page), size: String(size) });
  return request(accessToken, `${companyInvitationsPath(companyId)}?${query.toString()}`);
}

export function getCompanyInvitation(
  accessToken: string,
  companyId: number,
  invitationId: number,
): Promise<CompanyInvitationResponse> {
  return request(accessToken, `${companyInvitationsPath(companyId)}/${invitationId}`);
}

export function createCompanyInvitation(
  accessToken: string,
  companyId: number,
  command: CreateCompanyInvitationRequest,
): Promise<CompanyInvitationResponse> {
  return request(accessToken, companyInvitationsPath(companyId), jsonRequest("POST", command));
}

export function updateCompanyInvitation(
  accessToken: string,
  companyId: number,
  invitationId: number,
  command: UpdateCompanyInvitationRequest,
): Promise<CompanyInvitationResponse> {
  return request(accessToken, `${companyInvitationsPath(companyId)}/${invitationId}`, jsonRequest("PATCH", command));
}

export function cancelCompanyInvitation(
  accessToken: string,
  companyId: number,
  invitationId: number,
  expectedVersion: number,
): Promise<CompanyInvitationResponse> {
  const query = new URLSearchParams({ expectedVersion: String(expectedVersion) });
  return request(accessToken, `${companyInvitationsPath(companyId)}/${invitationId}?${query.toString()}`, { method: "DELETE" });
}

export function resendCompanyInvitation(
  accessToken: string,
  companyId: number,
  invitationId: number,
  expectedVersion: number,
): Promise<CompanyInvitationResponse> {
  return request(
    accessToken,
    `${companyInvitationsPath(companyId)}/${invitationId}/resend`,
    jsonRequest("POST", { expectedVersion }),
  );
}

const recipientPath = "/api/v1/company-membership-invitations";

export function previewCompanyInvitation(
  token: string,
): Promise<CompanyInvitationPreviewResponse> {
  return anonymousRequest(`${recipientPath}/preview`, jsonRequest("POST", { token }));
}

export function resumeCompanyInvitation(
  accessToken: string,
): Promise<CompanyInvitationPreviewResponse> {
  return request(accessToken, `${recipientPath}/resume`, { method: "POST" });
}

export function acceptCompanyInvitation(
  accessToken: string,
  expectedVersion: number,
): Promise<AcceptedCompanyInvitationResponse> {
  return request(
    accessToken,
    `${recipientPath}/acceptance`,
    jsonRequest("POST", { expectedVersion }),
  );
}

export function declineCompanyInvitation(
  accessToken: string,
  expectedVersion: number,
): Promise<CompanyInvitationPreviewResponse> {
  return request(accessToken, `${recipientPath}/decline`, jsonRequest("POST", { expectedVersion }));
}

async function anonymousRequest<T>(path: string, init: RequestInit): Promise<T> {
  const response = await authenticatedFetch(apiUrl(path), {
    ...init,
    cache: "no-store",
    credentials: "include",
    headers: { Accept: "application/json", ...init.headers },
  });
  const body = (await response.json()) as CommonResponse<T>;
  if (!response.ok || !body.isSuccess || body.data === undefined) {
    throw new CompanyInvitationApiError(response.status, body.code, body.message);
  }
  return body.data;
}

function jsonRequest(method: string, body: unknown): RequestInit {
  return {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}
