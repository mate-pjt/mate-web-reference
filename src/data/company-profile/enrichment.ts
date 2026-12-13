import type { CompanyProfileEnrichmentRunResponse } from "./api-types.ts";

export function hasSuccessfulProfileRefresh(run: CompanyProfileEnrichmentRunResponse): boolean {
  if (run.status !== "COMPLETED" || run.completedSteps !== run.totalSteps || run.steps?.length !== run.totalSteps) return false;
  if (!run.steps.every(step => step.status === "SUCCESS")) return false;
  const sources = new Set(run.steps.map(step => step.type));
  return sources.has("NARA_REGISTERED_INDUSTRIES")
    && sources.has("G2B_CAPABILITY_REPORT")
    && sources.has("PUBLIC_PROCUREMENT_CONSTRUCTION_PERFORMANCE");
}

/** 등록 업종은 확인됐고 조달업체 보고서와 공공조달 실적은 모두 자료가 없는 경우다. */
export function hasCompanyInformationOnly(run: CompanyProfileEnrichmentRunResponse): boolean {
  if (run.status !== "COMPLETED" || run.steps?.length !== 3) return false;
  const statuses = new Map(run.steps.map(step => [step.type, step.status]));
  return statuses.get("NARA_REGISTERED_INDUSTRIES") === "SUCCESS"
    && statuses.get("G2B_CAPABILITY_REPORT") === "NO_DATA"
    && statuses.get("PUBLIC_PROCUREMENT_CONSTRUCTION_PERFORMANCE") === "NO_DATA";
}

export function enrichmentMessage(run: CompanyProfileEnrichmentRunResponse): string {
  if (run.status === "CANCELLED") return "정보 업데이트가 취소됐어요. 다시 요청해 주세요.";
  if (run.status !== "COMPLETED") return `정보를 계속 확인하고 있어요 (${run.completedSteps}/${run.totalSteps}). 진행 상태 확인을 눌러 이어서 확인해 주세요.`;
  const steps = run.steps ?? [];
  const failures = steps.filter(s => ["IDENTITY_MISMATCH", "PERMANENT_FAILURE", "CANCELLED"].includes(s.status));
  const empty = steps.filter(s => s.status === "NO_DATA");
  if (failures.length) return `정보 조회가 끝났지만 ${failures.length}개 출처를 확인하지 못했어요. 성공한 출처의 변경사항만 확인해 주세요.`;
  if (empty.length) return `정보 조회가 끝났어요. ${empty.length}개 출처에는 자료가 없어요. 확인된 변경사항을 선택해 주세요.`;
  if (!steps.length || steps.some(s => s.status !== "SUCCESS")) return "조회는 종료됐지만 출처별 결과를 확인하지 못했어요. 다시 확인해 주세요.";
  return "최근 정보를 확인했어요. 새로운 정보가 있으면 선택해서 업데이트해 주세요.";
}
