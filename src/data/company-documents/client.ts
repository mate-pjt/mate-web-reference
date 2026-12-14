import { authenticatedFetch } from "../auth/authenticated-fetch.ts";
import type { CommonResponse } from "@/data/auth/api-types";

import type {
  CompanyDocumentAccessTicketResponse,
  CompanyDocumentBoxPageResponse,
  CompanyDocumentProcessingResponse,
  CompanyDocumentVersionResponse,
} from "./api-types";

const DEFAULT_API_BASE_URL = "http://localhost:8080";

export class CompanyDocumentsApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(status: number, code?: string, message?: string) {
    super(message ?? code ?? `COMPANY_DOCUMENTS_HTTP_${status}`);
    this.name = "CompanyDocumentsApiError";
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
    throw new CompanyDocumentsApiError(response.status, body.code, body.message);
  }
  return body.data;
}

export function getCompanyDocumentBox(
  accessToken: string,
  companyId: number,
  page: number,
  size: number,
): Promise<CompanyDocumentBoxPageResponse> {
  const query = new URLSearchParams({ page: String(page), size: String(size) });
  return request(accessToken, `/api/v1/companies/${companyId}/documents?${query.toString()}`);
}

export function getCompanyDocument(
  accessToken: string,
  documentId: string,
): Promise<CompanyDocumentProcessingResponse> {
  return request(accessToken, `/api/v1/company-documents/${encodeURIComponent(documentId)}`);
}

export function getCompanyDocumentVersions(
  accessToken: string,
  documentId: string,
): Promise<readonly CompanyDocumentVersionResponse[]> {
  return request(accessToken, `/api/v1/company-documents/${encodeURIComponent(documentId)}/versions`);
}

export function issueCompanyDocumentPreviewTicket(
  accessToken: string,
  documentId: string,
  versionId: string,
): Promise<CompanyDocumentAccessTicketResponse> {
  return request(
    accessToken,
    `/api/v1/company-documents/${encodeURIComponent(documentId)}/versions/${encodeURIComponent(versionId)}/access-tickets`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ purpose: "PREVIEW" }),
    },
  );
}

export function deleteCompanyDocument(accessToken: string, documentId: string): Promise<{ deletedAt: string; purgeAt: string; verificationRevoked: boolean }> {
  return request(accessToken, `/api/v1/company-documents/${encodeURIComponent(documentId)}`, { method: "DELETE" });
}
export function issueCompanyDocumentDownloadTicket(accessToken: string, documentId: string, versionId: string): Promise<CompanyDocumentAccessTicketResponse> {
  return request(accessToken, `/api/v1/company-documents/${encodeURIComponent(documentId)}/versions/${encodeURIComponent(versionId)}/access-tickets`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ purpose: "DOWNLOAD" }) });
}
