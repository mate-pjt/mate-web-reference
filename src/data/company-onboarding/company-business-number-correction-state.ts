import type {
  CompanyRegistrationBusinessNumberCorrectionChoice,
  CompanyRegistrationBusinessNumberCorrectionResponse,
  CompanyRegistrationProposalResponse,
} from "./api-types";

/** 서버가 확인을 요구하고 허용한 선택만 등록 요청에 포함한다. */
export function resolveBusinessNumberCorrectionChoice(
  correction: CompanyRegistrationBusinessNumberCorrectionResponse | null | undefined,
  selected: CompanyRegistrationBusinessNumberCorrectionChoice | null,
): CompanyRegistrationBusinessNumberCorrectionChoice | null | undefined {
  if (!correction?.decisionRequired) return undefined;
  if (!selected || !correction.allowedChoices.includes(selected)) return null;
  return selected;
}

/** 확인 중인 제안이나 비교 번호가 바뀌면 이전 화면 선택을 이어 쓰지 않게 구분한다. */
export function companyRegistrationFlowKey(
  proposal: Pick<
    CompanyRegistrationProposalResponse,
    "proposalId" | "revision" | "documentId" | "versionId" | "businessNumberCorrection"
  >,
): string {
  const correction = proposal.businessNumberCorrection;
  return [
    proposal.proposalId,
    proposal.revision,
    proposal.documentId,
    proposal.versionId,
    correction?.currentCompanyId ?? "",
    correction?.currentBusinessNumber ?? "",
    correction?.certificateBusinessNumber ?? "",
  ].join(":");
}
