"use client";

import Image from "next/image";
import { useId, type ChangeEvent } from "react";

import { Button } from "@/components/ui/button";
import { TextInput } from "@/components/ui/input";
import type { CompanyRegistrationProfileResponse } from "@/data/company-onboarding/api-types";
import "./business-number-lookup.css";

type LookupCompany = Pick<CompanyRegistrationProfileResponse, "companyName" | "representativeName" | "baseAddress">;

type LookupProps = {
  readonly digits: string;
  readonly state: "input" | "looking" | "found" | "missing" | "error";
  readonly profile: LookupCompany | null;
  readonly error: string | null;
  readonly busy: boolean;
  readonly onChange: (digits: string) => void;
  readonly onClear: () => void;
  readonly onRetry?: () => void;
  readonly onNext: () => void;
};

function formatNumber(digits: string) {
  return [digits.slice(0, 3), digits.slice(3, 5), digits.slice(5)].filter(Boolean).join("-");
}

export function maskRepresentative(name: string) {
  const letters = Array.from(name);
  if (letters.length === 1) return "*";
  if (letters.length === 2) return letters[0] + "*";
  return letters[0] + "*".repeat(letters.length - 2) + letters.at(-1);
}

export function BusinessNumberLookup({
  digits, state, profile, error, busy, onChange, onClear, onRetry, onNext,
}: LookupProps) {
  const inputId = useId();
  const hintId = useId();
  const value = formatNumber(digits);
  const company = state === "found" ? profile : null;
  const missing = state === "missing";
  const tooLong = digits.length > 10;
  const readOnly = busy || !!profile || (state !== "input" && !missing);

  function clearNumber() {
    onClear();
    document.getElementById(inputId)?.focus();
  }

  function editNumber(event: ChangeEvent<HTMLInputElement>) {
    if (readOnly) return;
    const input = event.currentTarget;
    const offset = input.selectionStart ?? input.value.length;
    let next = input.value.replace(/\D/g, "");
    let before = input.value.slice(0, offset).replace(/\D/g, "").length;

    // 자동으로 붙인 하이픈만 지우면 삭제 방향에 있는 숫자를 함께 지운다.
    const { inputType } = event.nativeEvent as InputEvent;
    if (next === digits && value[offset] === "-" &&
        (inputType === "deleteContentBackward" || inputType === "deleteContentForward")) {
      if (inputType === "deleteContentBackward") before--;
      next = digits.slice(0, before) + digits.slice(before + 1);
    }

    const formatted = formatNumber(next);
    let caret = formatNumber(next.slice(0, before)).length;
    if (input.value[offset - 1] === "-" && formatted[caret] === "-") caret++;
    input.value = formatted;
    input.setSelectionRange(caret, caret);
    if (next !== digits) onChange(next);
  }

  return (
    <div data-business-number-lookup={digits ? "filled" : "empty"} className="flex flex-col">
      <h1 data-onboarding-step-title className="mb-6 whitespace-pre-line font-bold text-[#343a40] [[data-company-entry=my]_&]:mt-2">
        {"우리 회사를\n사업자등록번호로 조회해 볼까요?"}
      </h1>
      <div className="min-h-[402px] pb-6 [[data-company-entry=my]_&]:min-h-[529px]">
        <TextInput
          id={inputId}
          aria-label="사업자등록번호"
          aria-describedby={hintId}
          aria-invalid={missing || tooLong}
          autoComplete="off"
          className="flex! w-full! [&_input]:leading-[22px]"
          fieldClassName="px-[11px]!"
          clearable={false}
          inputMode="numeric"
          onChange={editNumber}
          placeholder="사업자등록번호 10자리를 입력해 주세요."
          readOnly={readOnly}
          value={value}
          suffix={digits && (
            <button
              aria-label="입력값 지우기"
              className="flex size-5 cursor-pointer"
              disabled={busy}
              onClick={clearNumber}
              type="button"
            >
              <Image unoptimized src="/icon/24dp/close_circle.svg" width={20} height={20} alt="" />
            </button>
          )}
        />
        <p id={hintId} role="status" className="mt-2 pl-2 text-sm font-semibold leading-5 text-grayscale-600">
          {tooLong ? <span className="font-medium text-[#e65555]">사업자등록번호는 숫자 10자리만 입력해 주세요.</span>
            : missing ? <span className="font-medium text-[#e65555]">조회되지 않는 번호예요.</span>
            : !digits ? "숫자 10자리를 입력하면 바로 찾아 드려요."
            : digits.length < 10 ? <><span className="mr-1 text-primary-400">{digits.length}/10</span>자리를 입력했어요.</>
            : <span className="text-primary-400">모두 입력했어요.</span>}
        </p>
        <div
          className={`mt-6 flex min-h-[113px] max-w-[592px] items-center gap-6 rounded-2xl py-4 pr-6 text-sm font-medium leading-5 text-grayscale-600 [[data-company-entry=my]_&]:mt-4 ${
            company ? "border border-grayscale-200 pl-[23px]" : missing ? "bg-grayscale-50 pl-[23px]" : "bg-grayscale-50 pl-6"
          }`}
          aria-live="polite"
        >
          <Image unoptimized className="shrink-0" src={missing || state === "error" ? "/icon/24dp/warning.svg" : "/icon/24dp/company.svg"} width={48} height={48} alt="" />
          {company ? (
            <CompanySummary company={company} number={value} />
          ) : missing ? (
            <div>
              <h2 className="text-base font-bold leading-[22px] text-[#343a40]">회사를 찾을 수 없어요!</h2>
              <p>번호가 틀렸거나 신규 사업자라면 검색되지 않을 수 있어요.</p>
            </div>
          ) : state === "looking" ? (
            <p>회사 정보를 불러오고 있어요.</p>
          ) : state === "error" ? (
            <div>
              <p>{error}</p>
              <Button className="mt-2" disabled={busy} onClick={onRetry ?? clearNumber} variant="secondary">
                {onRetry ? "다시 시도" : "조회 지우고 다시 입력"}
              </Button>
            </div>
          ) : (
            <div>
              <h2 className="text-base font-bold leading-[22px] text-grayscale-700">사업자등록번호는 어디서 확인하나요?</h2>
              <p className="mt-1">사업자등록증 위 등록번호 10자리예요.</p>
            </div>
          )}
        </div>
      </div>
      <Button className="h-16 w-full! py-0! leading-[25px]" disabled={busy || !company} onClick={onNext} size="xxl">
        다음
      </Button>
    </div>
  );
}

function CompanySummary({ company, number }: { company: LookupCompany; number: string }) {
  const representative = company.representativeName?.trim();
  const region = company.baseAddress?.trim().split(/\s+/, 2).join(" ");
  return (
    <div className="min-w-0 break-words">
      <h2 className="text-base font-bold leading-[22px] text-[#343a40]">{company.companyName?.trim() || "회사명 미제공"}</h2>
      <p>{number}{representative && ` · 대표 ${maskRepresentative(representative)}`}</p>
      {region && <p className="mt-1 text-xs leading-[17px] text-grayscale-500">{region}</p>}
    </div>
  );
}
