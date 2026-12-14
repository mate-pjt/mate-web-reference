import { authenticatedFetch } from "../auth/authenticated-fetch.ts";
import type { CommonResponse } from "@/data/auth/api-types";

import type {
  CompanyMergeCaseResponse,
  CompanyMergeManualSettingsDecision,
  DecideCompanyMergeMemberRequest,
  DecideCompanyMergeMembersRequest,
  ResendCompanyMergeRequest,
} from "./api-types";

const DEFAULT_API_BASE_URL = "http://localhost:8080";

export class CompanyMergeApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(status: number, code?: string, message?: string) {
    super(message ?? code ?? `COMPANY_MERGE_HTTP_${status}`);
    this.name = "CompanyMergeApiError";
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
    throw new CompanyMergeApiError(response.status, body.code, body.message);
  }
  return body.data;
}

function casePath(companyId: number, caseId: number): string {
  return `/api/v1/companies/${companyId}/merge-cases/${caseId}`;
}

export async function getCurrentCompanyMergeCase(
  accessToken: string,
  companyId: number,
): Promise<CompanyMergeCaseResponse | null> {
  const response = await authenticatedFetch(apiUrl(`/api/v1/companies/${companyId}/merge-cases/current`), {
    cache: "no-store",
    credentials: "include",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
  });
  if (response.status === 204) return null;
  const body = (await response.json()) as CommonResponse<CompanyMergeCaseResponse>;
  if (!response.ok || !body.isSuccess || body.data === undefined) {
    throw new CompanyMergeApiError(response.status, body.code, body.message);
  }
  return body.data;
}

export function getCompanyMergeCase(
  accessToken: string,
  companyId: number,
  caseId: number,
): Promise<CompanyMergeCaseResponse> {
  return request(accessToken, casePath(companyId, caseId));
}

export function requestCompanyMerge(
  accessToken: string,
  companyId: number,
  caseId: number,
  expectedRevision: number,
  message: string | null,
): Promise<CompanyMergeCaseResponse> {
  return request(accessToken, `${casePath(companyId, caseId)}/request`, jsonRequest({ expectedRevision, message }));
}

export function withdrawCompanyMergeRequest(
  accessToken: string, companyId: number, caseId: number, roundId: number, expectedRevision: number,
): Promise<CompanyMergeCaseResponse> {
  return request(accessToken, `${casePath(companyId, caseId)}/request-rounds/${roundId}/withdrawals`, jsonRequest({ expectedRevision }));
}

export function resendCompanyMergeRequest(
  accessToken: string, companyId: number, caseId: number, roundId: number, command: ResendCompanyMergeRequest,
): Promise<CompanyMergeCaseResponse> {
  return request(accessToken, `${casePath(companyId, caseId)}/request-rounds/${roundId}/resends`, jsonRequest(command));
}

export function decideCompanyMergeMember(
  accessToken: string,
  companyId: number,
  caseId: number,
  membershipId: number,
  command: DecideCompanyMergeMemberRequest,
): Promise<CompanyMergeCaseResponse> {
  return request(
    accessToken,
    `${casePath(companyId, caseId)}/members/${membershipId}/decision`,
    jsonRequest(command),
  );
}

export function decideCompanyMergeMembers(
  accessToken: string,
  companyId: number,
  caseId: number,
  command: DecideCompanyMergeMembersRequest,
): Promise<CompanyMergeCaseResponse> {
  return request(accessToken, `${casePath(companyId, caseId)}/members/decision`, jsonRequest(command));
}

export function decideCompanyMergeManualSettings(
  accessToken: string,
  companyId: number,
  caseId: number,
  expectedRevision: number,
  decision: Extract<CompanyMergeManualSettingsDecision, "TRANSFER" | "SKIP">,
): Promise<CompanyMergeCaseResponse> {
  return request(
    accessToken,
    `${casePath(companyId, caseId)}/manual-settings/decision`,
    jsonRequest({ expectedRevision, decision }),
  );
}

export function approveCompanyMergeRepresentatives(
  accessToken: string,
  companyId: number,
  caseId: number,
  expectedRevision: number,
): Promise<CompanyMergeCaseResponse> {
  return request(
    accessToken,
    `${casePath(companyId, caseId)}/representative-approval`,
    jsonRequest({ expectedRevision }),
  );
}

export function rejectCompanyMergeCase(
  accessToken: string,
  companyId: number,
  caseId: number,
  expectedRevision: number,
  reason: string,
): Promise<CompanyMergeCaseResponse> {
  return request(
    accessToken,
    `${casePath(companyId, caseId)}/rejection`,
    jsonRequest({ expectedRevision, reason }),
  );
}

export function appealCompanyMergeCase(
  accessToken: string,
  companyId: number,
  caseId: number,
  expectedRevision: number,
  idempotencyKey: string,
  message: string,
): Promise<CompanyMergeCaseResponse> {
  return request(
    accessToken,
    `${casePath(companyId, caseId)}/appeal`,
    jsonRequest({ expectedRevision, idempotencyKey, message }),
  );
}

export function submitCompanyMergeInquiry(
  accessToken: string,
  companyId: number,
  caseId: number,
  expectedRevision: number,
  idempotencyKey: string,
  message: string,
): Promise<CompanyMergeCaseResponse> {
  return request(
    accessToken,
    `${casePath(companyId, caseId)}/inquiries`,
    jsonRequest({ expectedRevision, idempotencyKey, message }),
  );
}

export function finalizeCompanyMergeCase(
  accessToken: string,
  companyId: number,
  caseId: number,
  expectedRevision: number,
): Promise<CompanyMergeCaseResponse> {
  return request(
    accessToken,
    `${casePath(companyId, caseId)}/finalization`,
    jsonRequest({ expectedRevision }),
  );
}

function jsonRequest(body: unknown): RequestInit {
  return {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

export function proposeCompanyMerge(
  accessToken: string, companyId: number, caseId: number, expectedRevision: number, message: string | null,
): Promise<CompanyMergeCaseResponse> {
  return request(accessToken, `${casePath(companyId, caseId)}/proposals`, jsonRequest({ expectedRevision, message }));
}

export function respondToCompanyMergeProposal(
  accessToken: string, companyId: number, caseId: number, expectedRevision: number,
  decision: "ACCEPT" | "DECLINE", reason: string | null,
): Promise<CompanyMergeCaseResponse> {
  return request(accessToken, `${casePath(companyId, caseId)}/proposal-responses`, jsonRequest({ expectedRevision, decision, reason }));
}
