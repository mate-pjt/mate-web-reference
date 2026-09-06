"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import type {
  CompanyRegistrationConflictChoice,
  CompanyRegistrationConflictResponse,
} from "@/data/company-onboarding/api-types";

const optionCopy: Readonly<Record<CompanyRegistrationConflictChoice, {
  readonly description: (companyName: string) => string;
  readonly label: string;
}>> = {
  REUSE_EXISTING: {
    label: "기존 회사를 이어서 사용",
    description: (companyName) => `${companyName}의 기존 구성원과 회사 정보를 유지한 채 인증 상태로 전환합니다.`,
  },
  CREATE_NEW_VERIFIED: {
    label: "새 인증 회사로 등록",
    description: (companyName) => `새 인증 회사를 만든 뒤 ${companyName}의 구성원과 설정을 합칠지 검토합니다.`,
  },
};

export function CompanyRegistrationConflictChoiceStep({
  conflict,
  onBack,
  onConfirm,
}: {
  readonly conflict: CompanyRegistrationConflictResponse;
  readonly onBack: () => void;
  readonly onConfirm: (choice: CompanyRegistrationConflictChoice) => void;
}) {
  const [selected, setSelected] = useState<CompanyRegistrationConflictChoice | null>(null);
  const [validationVisible, setValidationVisible] = useState(false);

  return (
    <div>
      <h2 className="type-heading-7 text-grayscale-900">같은 사업자번호의 회사가 이미 있어요</h2>
      <p className="mt-3 type-body-8 text-grayscale-600">
        <strong className="text-grayscale-800">{conflict.existingCompanyName}</strong>과 관련된 회사 등록 방식을 선택해 주세요.
      </p>

      <div className="mt-7 space-y-3">
        {conflict.allowedChoices.map((choice) => {
          const copy = choice === "REUSE_EXISTING" && conflict.reuseMode === "PROPOSE_MERGE"
            ? { label: "기존 회사에 합치기 제안", description: (name: string) => `별도 인증 회사를 만들고 ${name}에 합치기를 제안합니다. 수락하거나 7일 동안 응답이 없으면 검토가 시작되며, 구성원·권한·정보는 자동으로 이전되지 않습니다.` }
            : choice === "REUSE_EXISTING" && conflict.reuseMode === "VERIFY_CURRENT_COMPANY"
              ? { label: "현재 회사 인증", description: (name: string) => `${name}의 회사 ID와 기존 구성원을 유지하며 인증합니다.` }
              : optionCopy[choice];
          return (
            <button
              aria-pressed={selected === choice}
              className={`w-full rounded-xl border p-5 text-left transition-colors ${
                selected === choice
                  ? "border-primary-400 bg-primary-100"
                  : "border-grayscale-200 bg-white hover:border-primary-300"
              }`}
              key={choice}
              onClick={() => {
                setSelected(choice);
                setValidationVisible(false);
              }}
              type="button"
            >
              <strong className="type-body-2 text-grayscale-800">{copy.label}</strong>
              <span className="mt-2 block type-body-8 text-grayscale-600">
                {copy.description(conflict.existingCompanyName)}
              </span>
            </button>
          );
        })}
      </div>

      {validationVisible && !selected ? (
        <p className="mt-4 type-body-8 text-danger" role="alert">회사 등록 방식을 선택해 주세요.</p>
      ) : null}

      <div className="mt-7 grid grid-cols-2 gap-3">
        <Button onClick={onBack} size="lg" variant="secondary">이전</Button>
        <Button
          onClick={() => {
            if (!selected) {
              setValidationVisible(true);
              return;
            }
            onConfirm(selected);
          }}
          size="lg"
        >
          다음
        </Button>
      </div>
    </div>
  );
}
