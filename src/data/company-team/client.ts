import { authenticatedFetch } from "../auth/authenticated-fetch.ts";
import { sha256Hex, uploadCompanyDocumentObject } from "../company-onboarding/client.ts";
import { ProfilePhotoError, profilePhotoFileError } from "../company-profile/profile-photo.ts";
import type { CompanyProfilePhotoUploadSessionResponse } from "../company-profile/api-types";
import type { CommonResponse } from "@/data/auth/api-types";
import type {
  MembershipChangeCommand,
  MembershipChangeCreateResult,
  MembershipChangePage,
  MembershipChangeRequest,
  MembershipChangeStatus,
  CompanyPermissionDefinitionResponse,
  CompanyMembershipMutationResponse,
  CompanyPositionResponse,
  CurrentCompanyPermissionResponse,
  CompanyTeamMemberResponse,
  CompanyTeamMemberPageResponse,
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
    throw new CompanyTeamApiError(response.status, body.code, body.message);
  }
  return body.data;
}

export function getCompanyPermissionDefinitions(
  accessToken: string,
): Promise<CompanyPermissionDefinitionResponse> {
  return request(accessToken, "/api/v1/company-permission-definitions");
}

export function getCurrentCompanyPermissions(
  accessToken: string,
  companyId: number,
): Promise<CurrentCompanyPermissionResponse> {
  return request(accessToken, `/api/v1/companies/${companyId}/memberships/me`);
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

export function getCompanyMembers(
  accessToken: string,
  companyId: number,
  page: number,
  size: number,
): Promise<CompanyTeamMemberPageResponse> {
  const query = new URLSearchParams({ page: String(page), size: String(size) });
  return request(accessToken, `/api/v1/companies/${companyId}/members?${query.toString()}`);
}

export function getCompanyMember(
  accessToken: string,
  companyId: number,
  membershipId: number,
): Promise<CompanyTeamMemberResponse> {
  return request(accessToken, `/api/v1/companies/${companyId}/members/${membershipId}`);
}

/** 계정 ID는 서버가 세션에서 결정한다. 저장소에는 서명된 헤더와 파일만 보낸다. */
export async function uploadAccountProfilePhoto(accessToken: string, file: File, signal: AbortSignal): Promise<string> {
  const error = profilePhotoFileError(file);
  if (error) throw new ProfilePhotoError(error);

  const path = "/api/v1/me/profile-photo";
  const sha256 = await sha256Hex(file);
  signal.throwIfAborted();
  const session = await request<CompanyProfilePhotoUploadSessionResponse>(accessToken, path + "/upload-sessions", {
    ...jsonRequest("POST", { contentType: file.type, sizeBytes: file.size, sha256 }), signal,
  });
  signal.throwIfAborted();
  try {
    await uploadCompanyDocumentObject(session.upload, file);
  } catch {
    throw new ProfilePhotoError("사진 파일을 저장소에 올리지 못했어요. 다시 시도해 주세요.");
  }
  signal.throwIfAborted();
  const result = await request<{ profileImageUrl: string }>(accessToken, path, {
    ...jsonRequest("PUT", { uploadId: session.uploadId }), signal,
  });
  return result.profileImageUrl;
}

export function changeCompanyMembershipPermissions(
  accessToken: string,
  membershipId: number,
  expectedVersion: number,
  permissionCodes: readonly string[],
): Promise<CompanyMembershipMutationResponse> {
  return request(
    accessToken,
    `/api/v1/company-memberships/${membershipId}/permissions`,
    jsonRequest("PATCH", { expectedVersion, permissionCodes }),
  );
}

export function changeCompanyMembershipPosition(
  accessToken: string,
  membershipId: number,
  expectedVersion: number,
  positionId: number,
): Promise<CompanyMembershipMutationResponse> {
  return request(
    accessToken,
    `/api/v1/company-memberships/${membershipId}/position`,
    jsonRequest("PATCH", { expectedVersion, positionId }),
  );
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

function jsonRequest(method: string, body: unknown): RequestInit {
  return {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

export function createMembershipChangeRequest(accessToken: string, membershipId: number, command: MembershipChangeCommand): Promise<MembershipChangeCreateResult> {
  return request(accessToken, `/api/v1/company-memberships/${membershipId}/change-requests`, jsonRequest("POST", command));
}

export function getMembershipChangeRequests(accessToken: string, options: {
  readonly companyId?: number;
  readonly membershipId?: number;
  readonly status?: MembershipChangeStatus;
  readonly page?: number;
  readonly size?: number;
} = {}): Promise<MembershipChangePage> {
  const query = new URLSearchParams({ page: String(options.page ?? 0), size: String(options.size ?? 20) });
  if (options.status) query.set("status", options.status);
  if (options.companyId !== undefined && options.membershipId !== undefined) query.set("membershipId", String(options.membershipId));
  const path = options.companyId === undefined ? "/api/v1/me/membership-change-requests" : `/api/v1/companies/${options.companyId}/membership-change-requests`;
  return request(accessToken, `${path}?${query}`);
}

export function getMembershipChangeRequest(accessToken: string, changeRequestId: number): Promise<MembershipChangeRequest> {
  return request(accessToken, `/api/v1/company-membership-change-requests/${changeRequestId}`);
}

export function decideMembershipChangeRequest(accessToken: string, changeRequestId: number, command: {
  readonly requestKey: string;
  readonly expectedRequestVersion: number;
  readonly decision: "ACCEPT" | "REJECT";
}): Promise<MembershipChangeRequest> {
  return request(accessToken, `/api/v1/company-membership-change-requests/${changeRequestId}/decisions`, jsonRequest("POST", command));
}

export function cancelMembershipChangeRequest(accessToken: string, changeRequestId: number, command: {
  readonly requestKey: string;
  readonly expectedRequestVersion: number;
}): Promise<MembershipChangeRequest> {
  return request(accessToken, `/api/v1/company-membership-change-requests/${changeRequestId}/cancellations`, jsonRequest("POST", command));
}

export function removeCompanyMembership(accessToken: string, membershipId: number, expectedVersion: number): Promise<CompanyMembershipMutationResponse> {
  return request(accessToken, `/api/v1/company-memberships/${membershipId}?expectedVersion=${expectedVersion}`, { method: "DELETE" });
}

export function demoteMyCompanyMembership(accessToken: string, membershipId: number, expectedVersion: number, positionId: number | undefined, permissionCodes: readonly string[]): Promise<CompanyMembershipMutationResponse> {
  return request(accessToken, `/api/v1/company-memberships/${membershipId}/self-demotion`, jsonRequest("POST", { expectedVersion, positionId, permissionCodes }));
}

export function leaveMyCompanyMembership(accessToken: string, membershipId: number, expectedVersion: number): Promise<CompanyMembershipMutationResponse> {
  return request(accessToken, `/api/v1/company-memberships/${membershipId}/leave`, jsonRequest("POST", { expectedVersion }));
}
