import { wholeKrw } from "@/data/company-profile/money";
import type { ProfileScreenData } from "@/features/company-profile/company-profile-screen";
import type { BidAlert } from "@/data/bid-alerts/client";
import type { CompanyRegistrationProfileResponse } from "@/data/company-onboarding/api-types";
import type { CompanyDocumentBoxItemResponse } from "@/data/company-documents/api-types";
import type { CompanyPermissionPreset } from "@/data/company-team/api-types";
export function readReferenceDocuments(): CompanyDocumentBoxItemResponse[] {
  return [{ documentId: "preview-document", verificationEvidence: true, documentType: "BUSINESS_REGISTRATION_CERTIFICATE", versionId: "preview-version", versionNumber: 1, status: "VERIFIED", filename: "사업자등록증명_파인엠이에스.pdf", contentType: "application/pdf", sizeBytes: 182400, pageCount: 1, uploaderDisplayName: "김용찬", uploadedAt: "2026-05-26T09:00:00+09:00", modifiedAt: "2026-05-26T09:00:00+09:00", current: true }];
}
export function readReferenceMembers() {
  return (["김용찬", "박메이트", "이메이트", "최메이트"] as const).map((name, i) => ({ id: i + 1, name, email: `mate${i + 1}@example.com`, position: i === 0 ? "대표" : "직원", role: (i === 0 ? "ADMIN" : i === 1 ? "AGENT" : "VIEWER") as CompanyPermissionPreset }));
}
export function readReferenceProfile(withUpdates = false): ProfileScreenData {
  const certifications: ProfileScreenData["certifications"] = { items: (["WOMEN_OWNED", "DISABLED_OWNED", "SOCIAL_ENTERPRISE"] as const).map(type => ({
    type, status: withUpdates && type !== "SOCIAL_ENTERPRISE" ? "YES" : "NO", snapshotDate: "2026-05-24", version: 1,
  })) };
  const profile: ProfileScreenData = {
    presentation: { photo: null, industries: ["지붕판금·건축물조립"], address: "대전광역시 대덕구", year: "2009", month: "2" },
    basic: { companyId: 1, companyName: "(주)파인엠이에스", businessNumber: "305-81-78663", representativeName: "김용찬", verificationStatus: "VERIFIED", address: { zipCode: null, baseAddress: "대전광역시 대덕구", detailAddress: null }, telephoneNumber: "042-475-7731", establishedYear: 2009, primaryIndustry: { code: "4991", name: "지붕판금·건축물조립" }, updatedAt: "2026-11-25T09:00:00+09:00" },
    capabilities: { asOf: null, representativeStatus: "SELECTED", representativeAssessmentId: "preview-capability", industries: [{ industryId: 1, industryCode: "4991", industryName: "금속·창호·지붕·건축물조립", assessments: [{ assessmentId: "preview-capability", version: 1, assessmentSubjectName: "지붕판금·건축물조립", amountKrw: 3470000000, assessmentYear: 2025, representativeLicense: false }] }], unmappedObservationCount: 0 },
    certifications,
    preference: "FROM_100_MILLION_TO_500_MILLION",
    proposals: [],
  };
  return withUpdates ? { ...profile, proposals: readReferenceProfileUpdates(profile) } : profile;
}

// 미리보기의 38.9억 원 제안은 지붕판금·건축물조립 실적에만 해당한다.
export function previewUpdateAssessment(capabilities: ProfileScreenData["capabilities"]) {
  return capabilities?.industries.find(industry => industry.industryCode === "4991")
    ?.assessments.find(item => item.assessmentSubjectName === "지붕판금·건축물조립");
}

export function readReferenceProfileUpdates({ capabilities, certifications }: ProfileScreenData): ProfileScreenData["proposals"] {
  const assessment = previewUpdateAssessment(capabilities);
  const afterValue = { amountKrw: 3890000000, representativeLicense: true, assessmentYear: 2025 };
  const beforeAmount = assessment && wholeKrw(assessment.amountKrw);
  const changed = assessment && (
    beforeAmount !== wholeKrw(afterValue.amountKrw)
    || assessment.representativeLicense !== afterValue.representativeLicense
    || assessment.assessmentYear !== afterValue.assessmentYear
  );
  return [{ proposalId: "preview-proposal", version: 1, status: "PENDING", detectedAt: "2026-05-24T09:00:00+09:00", items: [
    ...(changed ? [{
      itemId: "preview-update", version: 1, fieldType: "CAPABILITY_AMOUNT" as const, status: "PENDING" as const, canSelectCapabilityFields: true,
      target: { assessmentSubjectName: assessment.assessmentSubjectName },
      beforeValue: { amountKrw: beforeAmount?.toString() ?? assessment.amountKrw, representativeLicense: assessment.representativeLicense, assessmentYear: assessment.assessmentYear },
      afterValue,
    }] : []),
    ...(certifications?.items ?? []).filter(c => c.type !== "SOCIAL_ENTERPRISE").map(({ type, status }) => ({
      itemId: type, version: 1, fieldType: "PUBLIC_CERTIFICATION" as const, status: "PENDING" as const,
      target: { type }, beforeValue: { status }, afterValue: { status: status === "YES" ? "NO" : "YES" },
    })),
  ] }];
}
export function readReferenceAlerts(length: 6 | 9 = 6): BidAlert[] {
  return Array.from({ length }, (_, index) => ({ bidNoticeId: index + 1, bidNtceNo: "R26BK01532990", bidNtceOrd: "000", noticeName: "함양 구남정사 보수공사", category: "GENERAL", status: "NORMAL", progressState: "OPEN", bidBeginAt: "2026-05-26T09:00:00+09:00", bidCloseAt: "2026-05-26T10:00:00+09:00", openAt: "2026-05-29T11:00:00+09:00", registeredAt: "2026-05-26T09:00:00+09:00" }));
}
export function readReferenceRegistration(): CompanyRegistrationProfileResponse {
  return { businessNumber: "3058178663", businessNumberSource: "USER_INPUT", companyName: "(주)파인엠이에스", representativeName: "김용찬", representativeNameSource: "NARA_COMPANY", openingDate: "2009-02-01", openingDateSource: "NARA_COMPANY", baseAddress: "대전광역시 대덕구", detailAddress: null, telephoneNumber: "042-475-7731", companyInformationSource: "NARA_COMPANY", companyInformationCheckedAt: "2026-05-24T09:00:00+09:00", primaryIndustry: { code: "4991", name: "지붕판금·건축물조립" }, primaryIndustrySource: "NARA_COMPANY", capability: { amountKrw: 3470000000, assessmentYear: 2025, representativeLicenseStatus: "NO", source: "G2B_REPORT", sourceSnapshotDate: "2026-05-24" }, certifications: { WOMEN_OWNED: { status: "NO", source: "G2B_REPORT", sourceSnapshotDate: "2026-05-24" }, DISABLED_OWNED: { status: "NO", source: "G2B_REPORT", sourceSnapshotDate: "2026-05-24" }, SOCIAL_ENTERPRISE: { status: "NO", source: "G2B_REPORT", sourceSnapshotDate: "2026-05-24" } } };
}
export const referenceCategories = [
  { name: "00 메인", href: "/preview/home", live: "/", note: "서비스 소개 · 전체 공고 · 시작하기" },
  { name: "01 입찰공고 리스트", href: "/preview/bids", live: "/bids", note: "검색 · 필터 · 맞춤 · 결과 목록" },
  { name: "02 입찰공고 상세", href: "/preview/bids/1", live: "/bids", note: "일정 · 금액 · 자격 · 개찰 · 첨부파일" },
  { name: "03 나의 회사 등록", href: "/preview/auth/company", live: "/auth/company", note: "회사 등록 · 증명서 · 번호 · 실적 입력" },
  { name: "04 회사 정보·최근 업데이트", href: "/preview/my", live: "/my", note: "회사 대시보드 · 편집 · 변경 제안" },
  { name: "05 서류함", href: "/preview/my/documents", live: "/my/documents", note: "문서 카드 · 업로드 · 미리보기 · 교체" },
  { name: "06 함께하는 팀원", href: "/preview/my/team", live: "/my/team", note: "팀원 · 초대 · 합류신청 · 직급 · 권한" },
  { name: "07 나의 회사 통합", href: "/preview/my/company-merge", live: "/my/company-merge", note: "통합 요청 · 팀원 검토 · 회사정보 · 최종 통합" },
  { name: "08 공고 알림", href: "/preview/my/alerts", live: "/my/alerts", note: "전체 · 분류 · 선택 · 해제 · 빈 상태" },
  { name: "09 설정과 관리", href: "/preview/my/settings", live: "/my/settings", note: "계정 · 이메일 인증 · 수신 설정 · 탈퇴" },
  { name: "10 알림", href: "/preview/alarms", live: "/alarms", note: "읽음 · 편집 · 선택삭제 · 전체삭제" },
  { name: "11 자주 묻는 질문", href: "/preview/qna", live: "/qna", note: "질문 펼치기 · 의견 작성" },
  { name: "12 메이트 소식", href: "/preview/news", live: "/news", note: "전체 · 업데이트 · 공지 · 상세" },
  { name: "13 가입", href: "/preview/auth/signup", live: "/auth", note: "Google · 프로필 · 약관 · 시작 선택" },
] as const;
