import type { CommonResponse } from "@/data/auth/api-types";
import type {
  CompanyPermissionDefinitionResponse,
  CompanyPositionResponse,
  DeletedCompanyPositionResponse,
} from "./api-types";

const DEFAULT_API_BASE_URL = "http://localhost:8080";

export class CompanyTeamApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(status: number, code?: string, message?: string) {
    super(message ?? code ?? `COMPANY_TEAM_HTTP_${status}`);
    this.name = "CompanyTeamApiError";
    this.status = status;
    this.code = code;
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
    throw new CompanyTeamApiError(response.status, body.code, body.message);
  }
  return body.data;
}

export function getCompanyPermissionDefinitions(
  accessToken: string,
): Promise<CompanyPermissionDefinitionResponse> {
  return request(accessToken, "/api/v1/company-permission-definitions");
}

function positionsPath(companyId: number): string {
  return `/api/v1/companies/${companyId}/positions`;
}

export function getCompanyPositions(
  accessToken: string,
  companyId: number,
): Promise<readonly CompanyPositionResponse[]> {
  return request(accessToken, positionsPath(companyId));
}

export function createCompanyPosition(
  accessToken: string,
  companyId: number,
  name: string,
): Promise<CompanyPositionResponse> {
  return request(accessToken, positionsPath(companyId), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
}

export function renameCompanyPosition(
  accessToken: string,
  companyId: number,
  positionId: number,
  name: string,
  expectedVersion: number,
): Promise<CompanyPositionResponse> {
  return request(accessToken, `${positionsPath(companyId)}/${positionId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, expectedVersion }),
  });
}

export function deleteCompanyPosition(
  accessToken: string,
  companyId: number,
  positionId: number,
  expectedVersion: number,
): Promise<DeletedCompanyPositionResponse> {
  const query = new URLSearchParams({ expectedVersion: String(expectedVersion) });
  return request(
    accessToken,
    `${positionsPath(companyId)}/${positionId}?${query.toString()}`,
    { method: "DELETE" },
  );
}
