"use client";

import { useState } from "react";

import { Button, ButtonLink } from "@/components/ui/button";
import { TextInput } from "@/components/ui/input";
import type {
  CompanyRegistrationSelection,
  PreferredBidNoticeAmountRange,
} from "@/data/company-onboarding/api-types";
import {
  buildCompanyRegistrationSelection,
  preferredBidNoticeAmountOptions,
} from "@/data/company-onboarding/company-registration-selection";

export function CompanyRegistrationOptions({
  error,
  onBack,
  onSubmit,
  submitting,
}: {
  readonly error?: string | null;
  readonly onBack: () => void;
  readonly onSubmit: (selection: CompanyRegistrationSelection) => void;
  readonly submitting: boolean;
}) {
  const [representative, setRepresentative] = useState<boolean | null>(null);
  const [positionName, setPositionName] = useState("");
  const [preferredRange, setPreferredRange] = useState<PreferredBidNoticeAmountRange | null>(null);
  const [validationVisible, setValidationVisible] = useState(false);

  const selection = buildCompanyRegistrationSelection({
    positionName,
    preferredBidNoticeAmountRange: preferredRange,
    representative,
  });

  return (
    <div>
      <h2 className="type-heading-7 text-grayscale-900">회사 등록을 마무리할게요</h2>
      <p className="mt-3 type-body-8 text-grayscale-600">
        첫 구성원은 선택한 직급과 관계없이 관리자 권한으로 등록됩니다.
      </p>

      <fieldset className="mt-7">
        <legend className="type-body-2 text-grayscale-800">대표자인가요?</legend>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <ChoiceButton
            label="네, 대표자예요"
            onClick={() => {
              setRepresentative(true);
              setPositionName("");
              setValidationVisible(false);
            }}
            selected={representative === true}
          />
          <ChoiceButton
            label="아니요"
            onClick={() => {
              setRepresentative(false);
              setValidationVisible(false);
            }}
            selected={representative === false}
          />
        </div>
      </fieldset>

      {representative === false ? (
        <label className="mt-5 block">
          <span className="mb-2 block type-body-7 text-grayscale-800">회사 직급</span>
          <TextInput
            className="w-full"
            onValueChange={(value) => {
              setPositionName(value);
              setValidationVisible(false);
            }}
            placeholder="예: 사원, 대리, 이사"
            value={positionName}
          />
        </label>
      ) : null}

      <fieldset className="mt-7">
        <legend className="type-body-2 text-grayscale-800">희망하는 입찰공고 금액대가 있나요?</legend>
        <div className="mt-3 grid grid-cols-2 gap-3">
          {preferredBidNoticeAmountOptions.map((option) => (
            <ChoiceButton
              key={option.value}
              label={option.label}
              onClick={() => {
                setPreferredRange(option.value);
                setValidationVisible(false);
              }}
              selected={preferredRange === option.value}
            />
          ))}
        </div>
      </fieldset>

      {validationVisible && !selection ? (
        <p className="mt-4 type-body-8 text-danger" role="alert">
          대표자 여부와 직급, 희망 금액대를 모두 확인해 주세요.
        </p>
      ) : null}
      {error ? <p className="mt-4 type-body-8 text-danger" role="alert">{error}</p> : null}

      <div className="mt-7 grid grid-cols-2 gap-3">
        <Button disabled={submitting} onClick={onBack} size="lg" variant="secondary">이전</Button>
        <Button
          disabled={submitting}
          onClick={() => {
            if (!selection) {
              setValidationVisible(true);
              return;
            }
            onSubmit(selection);
          }}
          size="lg"
        >
          {submitting ? "등록 중..." : "메이트 시작하기"}
        </Button>
      </div>
      <ButtonLink className="mt-3 w-full" href="/bids" size="lg" variant="text_gray">
        회사 등록 없이 입찰공고 둘러보기
      </ButtonLink>
    </div>
  );
}

function ChoiceButton({
  label,
  onClick,
  selected,
}: {
  readonly label: string;
  readonly onClick: () => void;
  readonly selected: boolean;
}) {
  return (
    <button
      aria-pressed={selected}
      className={`min-h-12 rounded-xl border px-4 py-3 type-body-7 transition-colors ${
        selected
          ? "border-primary-400 bg-primary-100 text-primary-700"
          : "border-grayscale-200 bg-white text-grayscale-700 hover:border-primary-300"
      }`}
      onClick={onClick}
      type="button"
    >
      {label}
    </button>
  );
}
