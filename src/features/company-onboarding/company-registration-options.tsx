"use client";

import { useState } from "react";

import Image from "@/components/ui/figma-image";
import { Button } from "@/components/ui/button";
import { CompanyRegistrationStep } from "./company-registration-step";
import { TextInput } from "@/components/ui/input";
import type {
  CompanyRegistrationSelection,
  PreferredBidNoticeAmountRange,
} from "@/data/company-onboarding/api-types";
import {
  buildCompanyRegistrationSelection,
  preferredBidNoticeAmountOptions,
} from "@/data/company-onboarding/company-registration-selection";

export type CompanyRegistrationOptionsDraft = {
  readonly representative: boolean | null;
  readonly positionName: string;
  readonly preferredRange: PreferredBidNoticeAmountRange | null;
};

export function CompanyRegistrationOptions({
  draft,
  onDraftChange,
  error,
  onBack,
  onSubmit,
  submitting,
}: {
  readonly draft: CompanyRegistrationOptionsDraft;
  readonly onDraftChange: (draft: CompanyRegistrationOptionsDraft) => void;
  readonly browseHref?: string;
  readonly error?: string | null;
  readonly onBack: () => void;
  readonly onSubmit: (selection: CompanyRegistrationSelection) => void;
  readonly submitting: boolean;
}) {
  const { representative, positionName, preferredRange } = draft;
  const [validationVisible, setValidationVisible] = useState(false);

  const selection = buildCompanyRegistrationSelection({
    positionName,
    preferredBidNoticeAmountRange: preferredRange,
    representative,
  });

  return (
    <CompanyRegistrationStep onBack={onBack} disabled={submitting} title={<>몇 가지만 확인할까요?<br />이제 마지막이에요!</>} actions={
      <div>
        <Button
          className="h-16 w-full rounded-2xl"
          title="첫 구성원은 선택한 직급과 관계없이 관리자 권한으로 등록됩니다."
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
          {submitting ? "등록 중..." : <><span className="[[data-company-entry=my]_&]:hidden">메이트 시작하기</span><span className="hidden [[data-company-entry=my]_&]:inline">회사 등록하기</span></>}
        </Button>
      </div>
    }>
      <div className="flex items-center gap-1 rounded-xl bg-grayscale-50 p-6 text-sm font-semibold leading-5 text-grayscale-800">
        <Image unoptimized src="/icon/24dp/important.svg" width={20} height={20} alt="" />
        주로 참여하시는 입찰공고 금액을 알려주세요!
      </div>

      <fieldset className="mt-6" disabled={submitting}>
        <legend className="text-lg font-bold leading-[25px] text-grayscale-800">대표자이신가요?</legend>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <ChoiceButton
            label="네, 대표자예요"
            onClick={() => {
              onDraftChange({ ...draft, representative: true, positionName: "" });
              setValidationVisible(false);
            }}
            selected={representative === true}
          />
          <ChoiceButton
            label="아니요"
            onClick={() => {
              onDraftChange({ ...draft, representative: false });
              setValidationVisible(false);
            }}
            selected={representative === false}
          />
        </div>
      </fieldset>

      {representative === false ? (
        <label className="mt-4 block">
          <span className="mb-2 block text-base font-medium leading-[22px] text-grayscale-800">직급</span>
          <TextInput
            className="h-12 w-full text-base font-medium leading-[22px]"
            onValueChange={(value) => {
              onDraftChange({ ...draft, positionName: value });
              setValidationVisible(false);
            }}
            placeholder="예) 사원, 주임, 대리"
            value={positionName}
          />
        </label>
      ) : null}

      <fieldset className="mt-6" disabled={submitting}>
        <legend className="text-lg font-bold leading-[25px] text-grayscale-800">희망하는 입찰공고 금액대가 있나요?</legend>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {preferredBidNoticeAmountOptions.map((option) => (
            <ChoiceButton
              key={option.value}
              label={option.value === "BELOW_100_MILLION" ? "~ 1억 원 미만" : option.value === "ANY" ? "상관없어요!" : option.label}
              onClick={() => {
                onDraftChange({ ...draft, preferredRange: option.value });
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


    </CompanyRegistrationStep>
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
      className={`min-h-12 rounded-xl border px-4 py-3 text-base font-semibold leading-[22px] transition-colors ${
        selected
          ? "border-primary-400 bg-white text-primary-400"
          : "border-grayscale-200 bg-white text-grayscale-800 hover:border-primary-300"
      }`}
      onClick={onClick}
      type="button"
    >
      {label}
    </button>
  );
}

export function CurrentCompanyAmount({
  selected,
  onSelect,
  onBack,
  onSubmit,
  error,
  submitting,
}: {
  readonly selected: PreferredBidNoticeAmountRange | null;
  readonly onSelect: (range: PreferredBidNoticeAmountRange) => void;
  readonly onBack: () => void;
  readonly onSubmit: (range: PreferredBidNoticeAmountRange) => void;
  readonly error?: string | null;
  readonly submitting: boolean;
}) {
  return (
    <div data-registration-options="amount" className="[&_[data-registration-scroll]]:min-h-[434px] [&_[data-onboarding-step-title]]:text-xl/7 [&_[data-onboarding-step-title]]:text-[#343a40] [&_[data-registration-actions]]:mt-12">
      <CompanyRegistrationStep
        title={<>마지막이에요!<br />희망하시는 입찰공고 금액대가 있나요?</>}
        disabled={submitting}
        onBack={onBack}
        actions={
          <Button className="h-16 w-full" size="lg" disabled={submitting || !selected} onClick={() => selected && onSubmit(selected)}>
            {submitting ? "등록 중..." : "회사 등록하기"}
          </Button>
        }
      >
        <div className="grid grid-cols-2 gap-2">
          {preferredBidNoticeAmountOptions.map(option => (
            <button
              key={option.value}
              type="button"
              aria-pressed={selected === option.value}
              disabled={submitting}
              className="h-14 rounded-[14px] border border-grayscale-200 bg-white text-base font-semibold leading-[22px] text-grayscale-700 aria-pressed:border-primary-400 aria-pressed:text-primary-400"
              onClick={() => onSelect(option.value)}
            >
              {option.value === "BELOW_100_MILLION" ? "~ " : ""}{option.label}
            </button>
          ))}
        </div>
        <div className="mt-4 -mr-0.5 flex items-center gap-1 rounded-2xl bg-[#f8f9fa] p-6 text-sm font-semibold leading-5 text-grayscale-700">
          <Image unoptimized src="/icon/24dp/important.svg" width={20} height={20} alt="" />
          주로 참여하시는 입찰공고 금액을 알려주세요.
        </div>
        {error ? <p className="mt-4 type-body-8 text-danger" role="alert">{error}</p> : null}
      </CompanyRegistrationStep>
    </div>
  );
}
