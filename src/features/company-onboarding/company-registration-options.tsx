"use client";

import { useRef, useState } from "react";

import Image from "@/components/ui/figma-image";
import { Button } from "@/components/ui/button";
import { TextInput } from "@/components/ui/input";
import type { CompanyRegistrationSelection, PreferredBidNoticeAmountRange } from "@/data/company-onboarding/api-types";
import { buildCompanyRegistrationSelection, positionNameError, preferredBidNoticeAmountOptions } from "@/data/company-onboarding/company-registration-selection";
import { CompanyRegistrationStep } from "./company-registration-step";
import "./company-registration-options.css";

export type CompanyRegistrationOptionsDraft = {
  readonly representative: boolean | null;
  readonly positionName: string;
  readonly preferredRange: PreferredBidNoticeAmountRange | null;
};

const positions = ["사원", "대리", "과장", "차장", "부장", "이사", "실장"];
const positionClass = "min-h-12 rounded-xl bg-grayscale-50 text-base font-semibold leading-[22px] text-grayscale-700 aria-pressed:bg-[#f6faff] aria-pressed:text-primary-400";
export type RoleStep = "role" | "positions" | "custom";

export function CompanyRegistrationOptions({
  draft, onDraftChange, error, onBack, onSubmit, submitting, fromBusinessNumber, hasManualPerformance, initialStep,
}: {
  readonly draft: CompanyRegistrationOptionsDraft;
  readonly onDraftChange: (draft: CompanyRegistrationOptionsDraft) => void;
  readonly browseHref?: string;
  readonly error?: string | null;
  readonly onBack: (role: RoleStep) => void;
  readonly onSubmit: (selection: CompanyRegistrationSelection) => void;
  readonly submitting: boolean;
  readonly fromBusinessNumber?: boolean;
  readonly hasManualPerformance?: boolean;
  readonly initialStep?: RoleStep | "amount";
}) {
  const { representative, positionName, preferredRange } = draft;
  const [amount, setAmount] = useState(initialStep === "amount");
  const [role, setRole] = useState<RoleStep>(() => {
    if (initialStep && initialStep !== "amount") return initialStep;
    if (representative !== false) return "role";
    return positionName && !positions.includes(positionName) ? "custom" : "positions";
  });
  const customName = useRef(role === "custom" ? positionName : "");
  const posting = useRef(false);
  const team = representative === false && role !== "role";
  const positionError = positionNameError(positionName);
  const selection = buildCompanyRegistrationSelection({ positionName, preferredBidNoticeAmountRange: preferredRange, representative });
  const representativeWithoutEdits = representative === true && !hasManualPerformance;
  const startMate = fromBusinessNumber && representativeWithoutEdits;
  const canContinue = representative === true || (team && !positionError);

  function chooseRepresentative(isRepresentative: boolean) {
    onDraftChange({ ...draft, representative: isRepresentative });
    if (!isRepresentative && role === "role") {
      setRole(positionName && !positions.includes(positionName) ? "custom" : "positions");
    }
  }

  async function next() {
    if (posting.current || submitting || !canContinue) return;
    if (!amount) {
      setAmount(true);
      return;
    }
    if (!selection) return;
    posting.current = true;
    try {
      await onSubmit(selection);
    } finally {
      posting.current = false;
    }
  }

  const title = amount ? <>마지막이에요!<br />희망하시는 입찰공고 금액대가 있나요?</>
    : <>회사에서 어떤 {team
      ? <><span className="[[data-company-entry=my]_&]:hidden">역할로</span><span className="hidden [[data-company-entry=my]_&]:inline">직급으로</span></>
      : "직급으로"}<br />일하고 있나요?</>;

  return <div data-registration-options={amount ? "amount" : representative === false ? "team" : "role"}>
    <CompanyRegistrationStep disabled={submitting} title={title} onBack={amount ? () => setAmount(false) : () => onBack(role)} actions={
      <Button className="h-16 w-full" size="lg" disabled={submitting || (amount ? !selection : !canContinue)}
        title="첫 구성원은 선택한 직급과 관계없이 관리자 권한으로 등록됩니다." onClick={next}>
        {!amount ? "다음" : submitting ? "등록 중..." : startMate
          ? <><span className="[[data-company-entry=my]_&]:hidden">메이트 시작하기</span><span className="hidden [[data-company-entry=my]_&]:inline">회사 등록하기</span></>
          : "회사 등록하기"}
      </Button>
    }>
      {amount ? <>
        <div className="grid grid-cols-2 gap-2">
          {preferredBidNoticeAmountOptions.map(option => (
            <button type="button" key={option.value} aria-pressed={preferredRange === option.value} disabled={submitting}
              className="h-14 rounded-[14px] border border-grayscale-200 bg-white text-base font-semibold leading-[22px] text-grayscale-700 aria-pressed:border-primary-400 aria-pressed:text-primary-400"
              onClick={() => onDraftChange({ ...draft, preferredRange: option.value })}>
              {option.value === "BELOW_100_MILLION" ? "~ " : ""}{option.label}
            </button>
          ))}
        </div>
        <div data-preference-hint={!fromBusinessNumber && representativeWithoutEdits ? "document-representative" : ""}
          className="mt-4 flex items-center gap-1 rounded-2xl bg-[#f8f9fa] p-6 text-sm font-semibold leading-5 text-grayscale-700">
          <Image unoptimized src="/icon/24dp/important.svg" width={20} height={20} alt="" />
          주로 참여하시는 입찰공고 금액을 알려주세요.
        </div>
        {error && <p className="mt-4 type-body-8 text-danger" role="alert">{error}</p>}
      </> : <>
        <div className={`grid grid-cols-2 gap-4 ${team ? "[[data-company-entry=my]_&]:gap-[18px]" : ""}`}>
          {[true, false].map(value => <button key={String(value)} type="button" aria-pressed={value === representative}
            data-initial-team={!value && representative === null ? (fromBusinessNumber ? "number" : "document") : undefined}
            className={`flex items-center justify-center rounded-3xl bg-grayscale-50 text-xl font-bold leading-7 text-[#343a40] aria-pressed:bg-[#343a40] aria-pressed:text-white motion-safe:transition-[height] ${team ? "h-[88px] gap-2" : "h-72 flex-col gap-4"}`}
            onClick={() => chooseRepresentative(value)}>
            <Image unoptimized alt="" width={team ? 40 : 100} height={team ? 40 : 100}
              src={value ? "/icon/figma/membership-representative.png" : "/icon/figma/membership-teammate.png"} />
            <span className="w-[87px]">{value ? "대표자예요" : "팀원이에요"}</span>
          </button>)}
        </div>
        {team && <fieldset className={`mt-6 ${role === "custom" ? "[[data-company-entry=my]_&]:mt-[26px]" : ""}`}>
          <legend className="sr-only">직급</legend>
          <div className="grid grid-cols-4 gap-2">
            {positions.map(name => <button type="button" key={name} className={positionClass}
              aria-pressed={role === "positions" && positionName === name} onClick={() => {
                setRole("positions");
                onDraftChange({ ...draft, positionName: name });
              }}>{name}</button>)}
            <button type="button" className={positionClass} aria-pressed={role === "custom"} onClick={() => {
              setRole("custom");
              onDraftChange({ ...draft, positionName: customName.current });
            }}>직접 입력</button>
          </div>
          {role === "custom" && <>
            <TextInput aria-label="직급" className="mt-4 w-full! [&>div]:rounded-xl [&>div]:px-[15px] [&_input]:text-lg [&_input]:font-medium [&_input]:leading-[25px] [&_input]:text-grayscale-700"
              placeholder={fromBusinessNumber ? "예) 매니저, 팀장" : "예)매니저, 팀장"} value={positionName} clearable={false}
              onValueChange={name => { customName.current = name; onDraftChange({ ...draft, positionName: name }); }} />
            {positionName && positionError && <p role="alert" className="mt-2 text-sm text-danger">{positionError}</p>}
          </>}
        </fieldset>}
      </>}
    </CompanyRegistrationStep>
  </div>;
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
