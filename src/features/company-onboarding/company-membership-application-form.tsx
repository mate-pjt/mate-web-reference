"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { TextInput } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type {
  CompanyMembershipApplicationContextResponse,
  CreateCompanyMembershipRequest,
} from "@/data/company-membership/api-types";
import {
  buildCompanyMembershipRequest,
  type CompanyMembershipPositionSelection,
} from "@/data/company-membership/application-form-state";

import { CompanySummary } from "./company-search-results";

type PositionMode = "EXISTING" | "PROPOSED";

export function CompanyMembershipApplicationForm({
  context,
  error,
  onBack,
  onSubmit,
  submitting,
}: {
  readonly context: CompanyMembershipApplicationContextResponse;
  readonly error: string | null;
  readonly onBack: () => void;
  readonly onSubmit: (command: CreateCompanyMembershipRequest) => void;
  readonly submitting: boolean;
}) {
  const [representative, setRepresentative] = useState<boolean | null>(null);
  const [positionMode, setPositionMode] = useState<PositionMode>(
    context.positions.length > 0 ? "EXISTING" : "PROPOSED",
  );
  const [positionId, setPositionId] = useState("");
  const [proposedPositionName, setProposedPositionName] = useState("");
  const [message, setMessage] = useState("");
  const [validationVisible, setValidationVisible] = useState(false);

  const position: CompanyMembershipPositionSelection = representative
    ? { kind: "NONE" }
    : positionMode === "EXISTING" && positionId
      ? { kind: "EXISTING", positionId: Number(positionId) }
      : positionMode === "PROPOSED"
        ? { kind: "PROPOSED", name: proposedPositionName }
        : { kind: "NONE" };
  const command = buildCompanyMembershipRequest({
    companyId: context.company.companyId,
    representative,
    position,
    message,
  });

  return (
    <div>
      <div className="rounded-2xl border border-grayscale-200 p-5">
        <CompanySummary company={context.company} />
      </div>

      <section className="mt-6 rounded-xl bg-grayscale-50 p-5">
        <h2 className="type-body-2 text-grayscale-800">신청자 정보</h2>
        <dl className="mt-4 grid grid-cols-2 gap-4">
          <AccountInformation label="이름" value={context.accountName} />
          <AccountInformation label="Google 확인 이메일" value={context.googleVerifiedEmail} />
        </dl>
      </section>

      <fieldset className="mt-7">
        <legend className="type-body-2 text-grayscale-800">대표자인가요?</legend>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <ChoiceButton
            label="네, 대표자예요"
            onClick={() => {
              setRepresentative(true);
              setPositionId("");
              setProposedPositionName("");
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

      {representative === true ? (
        <p className="mt-4 rounded-xl bg-primary-100 px-4 py-3 type-body-8 text-primary-800">
          대표자로 승인되면 직급은 대표자, 권한은 관리자로 자동 적용됩니다.
        </p>
      ) : null}

      {representative === false ? (
        <fieldset className="mt-7">
          <legend className="type-body-2 text-grayscale-800">회사 직급</legend>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <ChoiceButton
              disabled={context.positions.length === 0}
              label="등록된 직급 선택"
              onClick={() => {
                setPositionMode("EXISTING");
                setProposedPositionName("");
                setValidationVisible(false);
              }}
              selected={positionMode === "EXISTING"}
            />
            <ChoiceButton
              label="새 직급 제안"
              onClick={() => {
                setPositionMode("PROPOSED");
                setPositionId("");
                setValidationVisible(false);
              }}
              selected={positionMode === "PROPOSED"}
            />
          </div>
          {positionMode === "EXISTING" ? (
            <Select
              ariaLabel="회사 직급"
              boxClassName="h-12 w-full justify-between"
              className="mt-3 w-full"
              menuClassName="w-full"
              onValueChange={(value) => {
                setPositionId(value);
                setValidationVisible(false);
              }}
              options={context.positions.map((item) => ({
                label: item.name,
                value: String(item.positionId),
              }))}
              placeholder="직급을 선택해 주세요"
              value={positionId}
            />
          ) : (
            <TextInput
              aria-label="새 직급 이름"
              className="mt-3 w-full"
              maxLength={30}
              onValueChange={(value) => {
                setProposedPositionName(value);
                setValidationVisible(false);
              }}
              placeholder="예: 사원, 대리, 이사"
              value={proposedPositionName}
            />
          )}
        </fieldset>
      ) : null}

      <label className="mt-7 block">
        <span className="type-body-2 text-grayscale-800">회사에 전달할 메시지</span>
        <textarea
          className="mt-3 min-h-28 w-full resize-none rounded-lg border border-grayscale-200 bg-white p-3 type-body-3 text-grayscale-700 outline-none placeholder:text-grayscale-500 focus:border-primary-400"
          maxLength={500}
          onInput={(event) => setMessage(event.currentTarget.value)}
          placeholder="선택 사항입니다. 회사 담당자에게 전달할 내용을 작성해 주세요."
          value={message}
        />
        <span className="mt-1 block text-right type-caption-2 text-grayscale-500">
          {message.length}/500
        </span>
      </label>

      {validationVisible && !command ? (
        <p className="mt-4 type-body-8 text-danger" role="alert">
          대표자 여부와 직급을 확인해 주세요.
        </p>
      ) : null}
      {error ? <p className="mt-4 type-body-8 text-danger" role="alert">{error}</p> : null}

      <div className="mt-7 grid grid-cols-2 gap-3">
        <Button disabled={submitting} onClick={onBack} size="lg" variant="secondary">
          이전
        </Button>
        <Button
          disabled={submitting}
          onClick={() => {
            if (!command) {
              setValidationVisible(true);
              return;
            }
            onSubmit(command);
          }}
          size="lg"
        >
          {submitting ? "신청 중..." : "소속 신청"}
        </Button>
      </div>
    </div>
  );
}

function ChoiceButton({
  disabled = false,
  label,
  onClick,
  selected,
}: {
  readonly disabled?: boolean;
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
      } ${disabled ? "cursor-not-allowed opacity-40" : ""}`}
      disabled={disabled}
      onClick={onClick}
      type="button"
    >
      {label}
    </button>
  );
}

function AccountInformation({ label, value }: { readonly label: string; readonly value: string | null }) {
  return (
    <div>
      <dt className="type-body-8 text-grayscale-500">{label}</dt>
      <dd className="mt-1 truncate type-body-7 text-grayscale-800">{value?.trim() || "미제공"}</dd>
    </div>
  );
}
