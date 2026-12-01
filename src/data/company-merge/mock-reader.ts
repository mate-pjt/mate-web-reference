import "server-only";

import {
  mockCompanyMergeCase,
  mockCompanyMergeDefinitions,
  mockCompanyMergePositions,
} from "@/mocks/company-merge";

/** 입력 없이 로컬 mock 전용 검토 건·직급·권한 정의의 복사본을 Promise로 반환합니다. */
export async function getMockCompanyMergePreview() {
  return structuredClone({
    mergeCase: mockCompanyMergeCase,
    positions: mockCompanyMergePositions,
    definitions: mockCompanyMergeDefinitions,
  });
}
