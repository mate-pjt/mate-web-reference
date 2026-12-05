import { sha256Hex, uploadCompanyDocumentObject } from "../company-onboarding/client.ts";
import type { CompanyBasicProfileResponse } from "./api-types";
import { CompanyProfileApiError, createCompanyProfilePhotoUploadSession, replaceCompanyProfilePhoto } from "./client.ts";

/** 서버 규칙과 같은 프로필 사진 제한이다: JPG·PNG, 5MB 이하. */
export const PROFILE_PHOTO_MAX_BYTES = 5 * 1024 * 1024;
const PROFILE_PHOTO_TYPES = ["image/jpeg", "image/png"];

/** 화면에 그대로 보여 줄 한국어 사진 오류다. */
export class ProfilePhotoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProfilePhotoError";
  }
}

/** 서버에 보내기 전에 고른 파일이 형식·크기 규칙에 맞는지 본다. 맞으면 null이다. */
export function profilePhotoFileError(file: { readonly type: string; readonly size: number }): string | null {
  if (!PROFILE_PHOTO_TYPES.includes(file.type)) return "JPG 또는 PNG 파일만 올릴 수 있어요.";
  if (file.size > PROFILE_PHOTO_MAX_BYTES) return "5MB 이하 파일만 올릴 수 있어요.";
  if (file.size < 1) return "빈 파일은 올릴 수 없어요.";
  return null;
}

/** 서버 오류 코드를 사용자에게 보여 줄 문장으로 바꾼다. 어떤 경우에도 기존 사진은 그대로다. */
export function profilePhotoErrorMessage(error: unknown): string {
  if (error instanceof ProfilePhotoError) return error.message;
  if (error instanceof CompanyProfileApiError) {
    switch (error.code) {
      case "COMPANY_PROFILE_PHOTO_TYPE_NOT_ALLOWED": return "JPG 또는 PNG 파일만 올릴 수 있어요.";
      case "COMPANY_PROFILE_PHOTO_TOO_LARGE": return "5MB 이하 파일만 올릴 수 있어요.";
      case "COMPANY_PROFILE_PHOTO_UPLOAD_INVALID": return "올린 사진을 확인하지 못했어요. 다시 올려 주세요.";
      case "CM005": return "회사 정보를 수정할 권한이 없어요.";
    }
  }
  return "사진을 올리지 못했어요. 잠시 뒤 다시 시도해 주세요.";
}

/**
 * 프로필 사진을 바꾼다.
 * 1) POST upload-sessions로 저장소 PUT 주소를 받고 2) 파일을 저장소에 직접 PUT 하고 3) PUT profile-photo로 확정한다.
 * 확정 응답(회사 기본 정보 전체)의 profilePhotoUrl이 새 사진이다. 중간에 실패하면 서버의 회사 사진은 바뀌지 않는다.
 */
export async function uploadCompanyProfilePhoto(
  accessToken: string,
  companyId: number,
  file: File,
): Promise<CompanyBasicProfileResponse> {
  const fileError = profilePhotoFileError(file);
  if (fileError) throw new ProfilePhotoError(fileError);
  const session = await createCompanyProfilePhotoUploadSession(accessToken, companyId, {
    contentType: file.type,
    sizeBytes: file.size,
    sha256: await sha256Hex(file),
  });
  try {
    await uploadCompanyDocumentObject(session.upload, file);
  } catch {
    throw new ProfilePhotoError("사진 파일을 저장소에 올리지 못했어요. 다시 시도해 주세요.");
  }
  return replaceCompanyProfilePhoto(accessToken, companyId, session.uploadId);
}
