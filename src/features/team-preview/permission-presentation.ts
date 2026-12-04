import type { CompanyPermissionDefinitionResponse } from "@/data/company-team/api-types";
type Category = CompanyPermissionDefinitionResponse["categories"][number];
const copy: Record<string, readonly [string, string]> = {
  COMPANY_INFORMATION_VIEW: ["회사 정보 조회", "회사 기본 정보와 인증 상태를 조회해요."],
  COMPANY_INFORMATION_EDIT: ["회사 정보 수정", "우리 회사의 기본 정보를 직접 수정할 수 있어요."],
  COMPANY_INFORMATION_REFRESH_REQUEST: ["회사 정보 최신화 요청", "외부 기관에서 최신 회사 정보를 다시 가져오도록 요청할 수 있어요."],
  COMPANY_INFORMATION_CHANGE_REVIEW: ["수집된 변경사항 반영 ∙ 거절", "새로 가져온 회사 정보를 확인하고 반영하거나 거절할 수 있어요."],
  COMPANY_VERIFICATION_DOCUMENT_MANAGE: ["회사 인증 서류 제출 ∙ 교체", "회사 인증에 필요한 서류를 제출하거나 교체할 수 있어요."],
  COMPANY_MERGE_REQUEST: ["회사 통합 요청", "중복 등록된 회사 정보를 하나로 통합하도록 요청할 수 있어요."],
  COMPANY_MERGE_REVIEW: ["회사 통합 승인 ∙ 거절", "다른 회사에서 보낸 통합요청을 승인하거나 거절할 수 있어요."],
  COMPANY_APPEAL_SUBMIT: ["이의제기 제출", "회사 인증이나 소유권에 대해 이의를 제기할 수 있어요."],
  COMPANY_MEMBER_LIST_VIEW: ["팀원 목록 조회", "우리 회사 팀원 목록과 초대 상태를 조회할 수 있어요."],
  COMPANY_MEMBER_INVITE: ["팀원 초대", "우리 회사에 새 팀원을 초대할 수 있어요."],
  COMPANY_MEMBERSHIP_REQUEST_REVIEW: ["팀원신청 승인 ∙ 거절", "우리 회사로 들어온 팀원 신청을 승인하거나 거절할 수 있어요."],
  COMPANY_MEMBER_PROFILE_EDIT: ["팀원정보 편집", "팀원의 직급이나 회사 내부 정보를 수정할 수 있어요."],
  COMPANY_MEMBER_PERMISSION_MANAGE: ["팀원 권한 변경", "팀원에게 부여된 권한을 변경할 수 있어요."],
  COMPANY_MEMBER_REMOVE: ["팀원 내보내기", "팀원을 회사 소속에서 제외하거나 내보낼 수 있어요."],
  COMPANY_POSITION_MANAGE: ["직급생성 ∙ 이름변경 ∙ 삭제", "우리 회사에서 사용할 직급 목록을 관리할 수 있어요."],
};
/** Presentation only: preserve every server leaf and its code; fold the two company sections. */
export function permissionPresentationGroups(categories: readonly Category[]): readonly Category[] {
  const output: Category[] = [];
  for (const category of categories) {
    const company = category.code === "COMPANY_INFORMATION" || category.code === "COMPANY_VERIFICATION_AND_MERGE";
    const key = company ? "COMPANY_INFORMATION" : category.code;
    const permissions = category.permissions.map(permission => copy[permission.code] ? { ...permission, name: copy[permission.code][0], description: copy[permission.code][1] } : permission);
    const previous = output.findIndex(group => group.code === key);
    if (previous >= 0) output[previous] = { ...output[previous], permissions: [...output[previous].permissions, ...permissions] };
    else output.push({ ...category, code: key, name: company ? "회사 정보 권한" : category.code === "MEMBER_MANAGEMENT" ? "팀원 관리 권한" : category.name, permissions });
  }
  const order = Object.keys(copy);
  return output.map(category => ({ ...category, permissions: [...category.permissions].sort((a, b) => {
    const aIndex = order.indexOf(a.code), bIndex = order.indexOf(b.code);
    return (aIndex < 0 ? order.length : aIndex) - (bIndex < 0 ? order.length : bIndex);
  }) }));
}
