"use client";

import { useState } from "react";
import Image from "@/components/ui/figma-image";
import { Button } from "@/components/ui/button";
import { TextInput } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { CompanyMembershipApplicationContextResponse, CreateCompanyMembershipRequest } from "@/data/company-membership/api-types";
import { buildCompanyMembershipRequest, type CompanyMembershipPositionSelection } from "@/data/company-membership/application-form-state";
import { CompanySummary } from "./company-search-results";
import { OnboardingStepBack } from "./onboarding-step-back";

export function CompanyMembershipApplicationForm({ context, error, onBack, onSubmit, submitting }: {
  readonly context: CompanyMembershipApplicationContextResponse;
  readonly error: string | null;
  readonly onBack: () => void;
  readonly onSubmit: (command: CreateCompanyMembershipRequest) => void;
  readonly submitting: boolean;
}) {
  const [representative, setRepresentative] = useState<boolean | null>(null);
  const [positionValue, setPositionValue] = useState("PROPOSED");
  const [proposedPositionName, setProposedPositionName] = useState("");
  const [message, setMessage] = useState("");
  const position: CompanyMembershipPositionSelection = representative
    ? { kind: "NONE" }
    : positionValue === "PROPOSED"
      ? { kind: "PROPOSED", name: proposedPositionName }
      : { kind: "EXISTING", positionId: Number(positionValue) };
  const command = buildCompanyMembershipRequest({ companyId: context.company.companyId, representative, position, message });

  return <div data-membership-screen="form" className="[[data-company-entry=my]_&>[data-onboarding-step-back]]:mb-8">
    <OnboardingStepBack disabled={submitting} onBack={onBack} />
    <div className="relative">
      <div className="[[data-company-entry=my]_&]:h-[621px] [[data-company-entry=my]_&]:overflow-y-auto [[data-company-entry=my]_&]:pb-[90px] [scrollbar-width:none]">
        <h2 data-onboarding-step-title className="text-xl font-bold leading-7">이미 등록된 회사가 있다면<br />통합 요청해볼까요?</h2>
        <div className="mt-6 rounded-2xl border border-grayscale-200 p-[19px]"><CompanySummary company={context.company} /></div>
        <dl className="mt-4 grid grid-cols-2 gap-4 rounded-2xl bg-grayscale-50 p-4">
          <AccountInformation label="이름" value={context.accountName} />
          <AccountInformation label="Google확인 이메일" value={context.googleVerifiedEmail} />
        </dl>
        <fieldset className="mt-6" disabled={submitting}>
          <legend className="text-base font-medium leading-[22px] text-grayscale-800">대표자 여부</legend>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <ChoiceButton label="팀원" selected={representative === false} onClick={() => setRepresentative(false)} />
            <ChoiceButton label="대표자" selected={representative === true} onClick={() => setRepresentative(true)} />
          </div>
        </fieldset>
        <div className="mt-2 flex min-h-[68px] items-center gap-1 rounded-xl bg-[#f8f9fa] p-4 text-sm font-semibold leading-5 text-grayscale-800"><Image unoptimized src="/icon/24dp/important.svg" width={20} height={20} alt="" />대표자는 대표자 직급과 관리자 전체 권한이 자동으로 적용돼요.</div>
        {representative === false && <fieldset className="mt-4" disabled={submitting}>
          <legend className="text-base font-medium leading-[22px] text-grayscale-800">직급</legend>
          <Select ariaLabel="회사 직급" className="mt-2 w-full" boxClassName="h-12! w-full justify-between! text-sm! font-medium! leading-5! [&>svg]:size-6 [&>svg]:text-grayscale-500" menuClassName="w-full"
            value={positionValue} onValueChange={setPositionValue}
            options={[{ value: "PROPOSED", label: "+직접 추가하기" }, ...context.positions.map(item => ({ value: String(item.positionId), label: item.name }))]} />
          {positionValue === "PROPOSED" && <TextInput aria-label="새 직급 이름" className="mt-2 w-full" maxLength={30} disabled={submitting} onValueChange={setProposedPositionName} placeholder="직급을 입력해주세요." value={proposedPositionName} />}
        </fieldset>}
        <label className="mt-6 block rounded-2xl bg-[#f8f9fa] p-6">
          <span className="mb-4 flex items-center gap-1 text-sm font-semibold leading-5 text-grayscale-800"><Image unoptimized src="/icon/24dp/exclamation.svg" width={20} height={20} alt="" />잠시만요! 관리자에게 전달할 메시지가 있나요?</span>
          <textarea aria-label="관리자에게 전달할 메시지" disabled={submitting} className="block h-[150px] w-full resize-none rounded-lg bg-white p-4 text-base font-medium leading-[22px] outline-none placeholder:text-grayscale-500 focus:ring-1 focus:ring-primary-400" maxLength={150} onInput={event => setMessage(event.currentTarget.value)} placeholder="관리자에게 전달할 메시지를 간단히 적어주세요!" value={message} />
          <span className="mt-4 block text-right text-sm font-medium leading-5 text-grayscale-600">{message.length}/150</span>
        </label>
        {error && <p className="mt-4 text-sm text-danger" role="alert">{error}</p>}
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 hidden h-[90px] bg-[linear-gradient(to_bottom,transparent_0%,white_75.556%)] [[data-company-entry=my]_&]:block" />
    </div>
    <Button className="mt-[30px] h-16 w-full rounded-2xl text-lg font-bold [[data-company-entry=my]_&]:mt-0" disabled={submitting || !command} onClick={() => { if (command) onSubmit(command); }} size="lg">{submitting ? "요청 중..." : "통합 요청하기"}</Button>
  </div>;
}

function ChoiceButton({ label, onClick, selected }: { readonly label: string; readonly onClick: () => void; readonly selected: boolean }) {
  return <button aria-pressed={selected} className={`flex h-12 items-center justify-center rounded-xl border bg-white px-3 text-base font-semibold leading-[22px] disabled:opacity-40 ${selected ? "border-primary-400 text-primary-400" : "border-grayscale-200 text-grayscale-800"}`} onClick={onClick} type="button">{label}</button>;
}

function AccountInformation({ label, value }: { readonly label: string; readonly value: string | null }) {
  return <div><dt className="text-sm font-medium leading-5 text-grayscale-600">{label}</dt><dd className="mt-1 break-words text-base font-semibold leading-[22px] text-grayscale-900">{value?.trim() || "미제공"}</dd></div>;
}
