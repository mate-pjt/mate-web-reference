"use client";

import { useState } from "react";

import { Button, ButtonLink } from "@/components/ui/button";
import { TextInput } from "@/components/ui/input";
import { openingDateLabel } from "@/data/company-profile/basic-information";
import type { CompanyRegistrationProfileResponse } from "@/data/company-onboarding/api-types";

export type CompanyManualProfile = {
  readonly companyName: string;
  readonly baseAddress?: string;
  readonly detailAddress?: string;
  readonly telephoneNumber?: string;
};

export function CompanyManualProfileEntry({
  initialValue,
  onConfirm,
  onRestart,
  profile,
}: {
  readonly initialValue?: CompanyManualProfile | null;
  readonly onConfirm: (profile: CompanyManualProfile) => void;
  readonly onRestart: () => void;
  readonly profile: CompanyRegistrationProfileResponse;
}) {
  const [companyName, setCompanyName] = useState(initialValue?.companyName ?? profile.companyName ?? "");
  const [baseAddress, setBaseAddress] = useState(initialValue?.baseAddress ?? profile.baseAddress ?? "");
  const [detailAddress, setDetailAddress] = useState(initialValue?.detailAddress ?? profile.detailAddress ?? "");
  const [telephoneNumber, setTelephoneNumber] = useState(initialValue?.telephoneNumber ?? profile.telephoneNumber ?? "");
  const [error, setError] = useState<string | null>(null);

  function confirm() {
    const normalizedCompanyName = companyName.trim();
    if (!normalizedCompanyName) {
      setError("회사명을 입력해 주세요.");
      return;
    }

    onConfirm({
      companyName: normalizedCompanyName,
      ...optionalField("baseAddress", baseAddress),
      ...optionalField("detailAddress", detailAddress),
      ...optionalField("telephoneNumber", telephoneNumber),
    });
  }

  return (
    <div>
      <h2 className="type-heading-7 text-grayscale-900">회사 정보를 직접 입력해 주세요</h2>
      <p className="mt-3 type-body-8 text-grayscale-600">
        사업자등록증명 인증은 완료됐지만 나라장터에서 회사 정보를 찾지 못했어요.
        확인된 사업자 정보는 그대로 두고 회사 정보를 입력하면 가입을 계속할 수 있습니다.
      </p>

      <dl className="mt-6 grid grid-cols-2 gap-x-8 gap-y-4 rounded-2xl bg-grayscale-50 p-5">
        <Information label="사업자등록번호" value={formatBusinessNumber(profile.businessNumber)} />
        <Information label="대표자명" value={profile.representativeName} />
        <Information label="개업일" value={openingDateLabel(profile.openingDate)} />
      </dl>

      <div className="mt-6 space-y-5">
        <InputField
          label="회사명"
          maxLength={200}
          onValueChange={(value) => {
            setCompanyName(value);
            setError(null);
          }}
          placeholder="회사명을 입력해 주세요"
          required
          value={companyName}
        />
        <InputField
          label="사업장 주소"
          maxLength={500}
          onValueChange={setBaseAddress}
          placeholder="주소를 입력해 주세요 (선택)"
          value={baseAddress}
        />
        <InputField
          label="상세 주소"
          maxLength={500}
          onValueChange={setDetailAddress}
          placeholder="상세 주소를 입력해 주세요 (선택)"
          value={detailAddress}
        />
        <InputField
          label="전화번호"
          maxLength={30}
          onValueChange={setTelephoneNumber}
          placeholder="전화번호를 입력해 주세요 (선택)"
          value={telephoneNumber}
        />
      </div>

      {error ? <p className="mt-3 type-body-8 text-danger" role="alert">{error}</p> : null}

      <div className="mt-6 grid grid-cols-2 gap-3">
        <Button onClick={onRestart} size="lg" variant="secondary">재업로드</Button>
        <Button onClick={confirm} size="lg">다음</Button>
      </div>
      <ButtonLink className="mt-3 w-full" href="/bids" size="lg" variant="text_gray">
        회사 등록 없이 입찰공고 둘러보기
      </ButtonLink>
    </div>
  );
}

function InputField({
  label,
  maxLength,
  onValueChange,
  placeholder,
  required = false,
  value,
}: {
  readonly label: string;
  readonly maxLength: number;
  readonly onValueChange: (value: string) => void;
  readonly placeholder: string;
  readonly required?: boolean;
  readonly value: string;
}) {
  return (
    <label className="block">
      <span className="mb-2 block type-body-7 text-grayscale-800">
        {label}{required ? <span className="ml-1 text-danger">*</span> : null}
      </span>
      <TextInput
        className="w-full"
        maxLength={maxLength}
        onValueChange={onValueChange}
        placeholder={placeholder}
        value={value}
      />
    </label>
  );
}

function Information({ label, value }: { readonly label: string; readonly value: string | null }) {
  return (
    <div>
      <dt className="type-body-8 text-grayscale-600">{label}</dt>
      <dd className="mt-1 type-body-2 text-grayscale-800">{value?.trim() || "미제공"}</dd>
    </div>
  );
}

function optionalField<Key extends "baseAddress" | "detailAddress" | "telephoneNumber">(
  key: Key,
  value: string,
): Partial<Record<Key, string>> {
  const normalized = value.trim();
  return normalized ? { [key]: normalized } as Partial<Record<Key, string>> : {};
}

function formatBusinessNumber(value: string): string {
  const digits = value.replace(/\D/g, "");
  return digits.length === 10 ? `${digits.slice(0, 3)}-${digits.slice(3, 5)}-${digits.slice(5)}` : value;
}
