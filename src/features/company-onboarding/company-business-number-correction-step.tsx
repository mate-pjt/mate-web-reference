"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import type {
  CompanyRegistrationBusinessNumberCorrectionChoice,
  CompanyRegistrationBusinessNumberCorrectionResponse,
} from "@/data/company-onboarding/api-types";
import { resolveBusinessNumberCorrectionChoice } from "@/data/company-onboarding/company-business-number-correction-state";

const CORRECTION_CHOICE: CompanyRegistrationBusinessNumberCorrectionChoice =
  "CORRECT_CURRENT_UNVERIFIED";

export function CompanyBusinessNumberCorrectionStep({
  correction,
  onCancel,
  onConfirm,
}: {
  readonly correction: CompanyRegistrationBusinessNumberCorrectionResponse;
  readonly onCancel: () => void;
  readonly onConfirm: (choice: CompanyRegistrationBusinessNumberCorrectionChoice) => void;
}) {
  const [selected, setSelected] = useState<CompanyRegistrationBusinessNumberCorrectionChoice | null>(null);
  const [validationVisible, setValidationVisible] = useState(false);
  const allowed = correction.allowedChoices.includes(CORRECTION_CHOICE);

  return (
    <div>
      <h2 className="type-heading-7 text-grayscale-900">사업자등록번호가 달라요</h2>
      <p className="mt-3 type-body-8 text-grayscale-600">
        증명서의 사업자등록번호로 현재 미인증 회사 정보를 바로잡을지 확인해 주세요.
      </p>

      <div className="mt-7 grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
        <BusinessNumberCard
          companyName={correction.currentCompanyName}
          label="현재 회사"
          value={correction.currentBusinessNumber}
        />
        <span aria-hidden className="text-center type-heading-7 text-primary-400">→</span>
        <BusinessNumberCard
          label="사업자등록증명"
          value={correction.certificateBusinessNumber}
        />
      </div>

      {allowed ? (
        <button
          aria-pressed={selected === CORRECTION_CHOICE}
          className={`mt-5 w-full rounded-xl border p-5 text-left transition-colors ${
            selected === CORRECTION_CHOICE
              ? "border-primary-400 bg-primary-100"
              : "border-grayscale-200 bg-white hover:border-primary-300"
          }`}
          onClick={() => {
            setSelected(CORRECTION_CHOICE);
            setValidationVisible(false);
          }}
          type="button"
        >
          <strong className="type-body-2 text-grayscale-800">현재 회사 번호를 증명서 번호로 바로잡기</strong>
          <span className="mt-2 block type-body-8 text-grayscale-600">
            회사 구성원과 직급·권한은 유지하고, 이번 인증이 완료되면 사업자등록번호는 다시 바꿀 수 없어요.
          </span>
        </button>
      ) : (
        <p className="mt-5 rounded-xl bg-danger-surface p-4 type-body-8 text-danger" role="alert">
          현재 상태에서는 사업자등록번호를 바로잡을 수 없어요. 회사 상태를 다시 확인해 주세요.
        </p>
      )}

      {validationVisible && !selected ? (
        <p className="mt-4 type-body-8 text-danger" role="alert">
          사업자등록번호를 바로잡을지 선택해 주세요.
        </p>
      ) : null}

      <div className="mt-7 grid grid-cols-2 gap-3">
        <Button onClick={onCancel} size="lg" variant="secondary">취소</Button>
        <Button
          disabled={!allowed}
          onClick={() => {
            const choice = resolveBusinessNumberCorrectionChoice(correction, selected);
            if (!choice) {
              setValidationVisible(true);
              return;
            }
            onConfirm(choice);
          }}
          size="lg"
        >
          다음
        </Button>
      </div>
    </div>
  );
}

function BusinessNumberCard({
  companyName,
  label,
  value,
}: {
  readonly companyName?: string;
  readonly label: string;
  readonly value: string;
}) {
  return (
    <div className="rounded-xl bg-grayscale-50 p-5">
      <span className="type-caption-3 text-grayscale-500">{label}</span>
      <strong className="mt-2 block type-body-2 text-grayscale-800">{formatBusinessNumber(value)}</strong>
      {companyName ? (
        <span className="mt-1 block type-body-8 text-grayscale-600">{companyName}</span>
      ) : null}
    </div>
  );
}

function formatBusinessNumber(value: string): string {
  const digits = value.replace(/\D/g, "");
  if (digits.length !== 10) return value;
  return `${digits.slice(0, 3)}-${digits.slice(3, 5)}-${digits.slice(5)}`;
}
