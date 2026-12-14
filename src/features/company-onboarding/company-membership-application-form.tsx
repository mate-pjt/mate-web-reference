"use client";

import { useState } from "react";
import Image from "@/components/ui/figma-image";
import { Button } from "@/components/ui/button";
import { TextInput } from "@/components/ui/input";
import type { CompanyMembershipApplicationContextResponse as Context, CreateCompanyMembershipRequest } from "@/data/company-membership/api-types";
import { buildCompanyMembershipRequest, MEMBERSHIP_MESSAGE_LIMIT, type CompanyMembershipApplicationDraft as Draft } from "@/data/company-membership/application-form-state";
import { CompanySummary } from "./company-search-results";
import { OnboardingStepBack } from "./onboarding-step-back";

type Step = "confirm" | "role" | "message";
const positionOrder = new Map(["사원", "대리", "과장", "차장", "부장", "이사", "실장"].map((name, index) => [name, index]));
const suggestions = ["승인부탁드립니다.", "대표자 권한 확인부탁드려요.", "소속 신청합니다."];
const choiceColor = "bg-grayscale-50 text-grayscale-700 aria-pressed:bg-primary-50 aria-pressed:text-primary-400";

export function CompanyMembershipApplicationForm({ context, initialDraft, initialStep = "confirm", initialMessageCount, my, error, onBack, onSubmit, submitting }: {
  readonly context: Context;
  readonly initialDraft: Draft;
  readonly initialStep?: Step;
  readonly initialMessageCount?: number;
  readonly my: boolean;
  readonly error: string | null;
  readonly onBack: (draft: Draft) => void;
  readonly onSubmit: (command: CreateCompanyMembershipRequest) => void;
  readonly submitting: boolean;
}) {
  const [step, setStep] = useState<Step>(initialStep);
  const [draft, setDraft] = useState(initialDraft);
  const [exampleCount, setExampleCount] = useState(initialMessageCount);
  const { representative, position, message } = draft;
  const command = buildCompanyMembershipRequest(draft);
  const team = representative === false;
  const positions = [...context.positions].sort((a, b) =>
    (positionOrder.get(a.name) ?? positionOrder.size) - (positionOrder.get(b.name) ?? positionOrder.size));
  const titles = {
    confirm: <>이 회사에 소속을<br />신청할까요?</>,
    role: <>회사에서 어떤 {team && !my ? "역할로" : "직급으로"}<br />일하고 있나요?</>,
    message: <>관리자에게<br />남길 메시지가 있나요?</>,
  };

  function editMessage(value: string) {
    setExampleCount(undefined);
    setDraft({ ...draft, message: value });
  }

  function back() {
    setExampleCount(undefined);
    if (step === "confirm") onBack(draft);
    else setStep(step === "message" ? "role" : "confirm");
  }
  function next(event: React.MouseEvent<HTMLButtonElement>) {
    // 직급에서 누른 더블클릭의 두 번째 이벤트가 메시지 단계의 신청까지 보내지 않게 한다.
    if (event.detail > 1) return;
    if (step === "confirm") setStep("role");
    else if (step === "role") setStep("message");
    else if (command) onSubmit(command);
  }

  return <div data-membership-screen={step} data-team={step === "role" && team || undefined} className="flex min-h-[592px] flex-col [[data-company-entry=my]_&]:min-h-[739px] [[data-company-entry=my]_&>[data-onboarding-step-back]]:mb-8 xl:[[data-company-entry=my]_&[data-team]>:is(h2,fieldset,[data-roles])]:translate-x-4">
    <OnboardingStepBack disabled={submitting} onBack={back} />
    <h2 data-onboarding-step-title className="mb-6 font-bold">{titles[step]}</h2>
    {step === "confirm" && <>
      <CompanySummary company={context.company} />
      <dl className="mt-4 grid grid-cols-2 gap-4 rounded-2xl bg-grayscale-50 p-4">
        <AccountInformation label="이름" value={context.accountName} />
        <AccountInformation label="Google확인 이메일" value={context.googleVerifiedEmail} />
      </dl>
    </>}
    {step === "role" && <>
      <div data-roles className="grid grid-cols-2 gap-4">
        {[true, false].map(isRepresentative => <button key={String(isRepresentative)} type="button"
          className={`flex items-center justify-center rounded-3xl bg-grayscale-50 text-xl font-bold leading-7 hover:bg-[#343a40] hover:text-white aria-pressed:bg-[#343a40] aria-pressed:text-white ${team ? "h-[88px] gap-2" : "h-72 flex-col gap-4"}`}
          aria-pressed={representative === isRepresentative}
          onClick={() => setDraft({ ...draft, representative: isRepresentative })}>
          <Image unoptimized alt="" width={team ? 40 : 100} height={team ? 40 : 100} src={isRepresentative ? "/icon/figma/membership-representative.png" : "/icon/figma/membership-teammate.png"} />
          {isRepresentative ? "대표자예요" : "팀원이에요"}
        </button>)}
      </div>
      {team && <fieldset className="mt-6">
        <legend className="sr-only">회사 직급</legend>
        <div className="grid grid-cols-4 gap-2">
          {positions.map(item => <button key={item.positionId} type="button"
            className={`min-h-12 rounded-xl px-1 text-base font-semibold leading-[22px] wrap-anywhere ${choiceColor}`}
            aria-pressed={position.kind === "EXISTING" && position.positionId === item.positionId}
            onClick={() => setDraft({ ...draft, position: { kind: "EXISTING", positionId: item.positionId } })}>{item.name}</button>)}
          <button type="button" className={`min-h-12 rounded-xl text-base font-semibold leading-[22px] ${choiceColor}`}
            aria-pressed={position.kind === "PROPOSED"}
            onClick={() => { if (position.kind !== "PROPOSED") setDraft({ ...draft, position: { kind: "PROPOSED", name: "" } }); }}>직접 입력</button>
        </div>
        {position.kind === "PROPOSED" && <TextInput aria-label="새 직급 이름" clearable={false}
          className="mt-4 w-full! [&>div]:rounded-xl [&>div]:px-[15px] [&_input]:text-lg [&_input]:font-medium [&_input]:text-grayscale-700"
          maxLength={30} onValueChange={name => setDraft({ ...draft, position: { kind: "PROPOSED", name } })}
          placeholder="예)매니저, 팀장" value={position.name} />}
      </fieldset>}
    </>}
    {step === "message" && <fieldset disabled={submitting} className={my ? "" : "mt-6"}>
      <label htmlFor="application-message" className="flex items-center justify-between text-sm font-semibold leading-5 text-grayscale-700">
        {!my && message ? "전달 메시지(선택)" : "전달메시지(선택)"}<span className="font-medium text-primary-400">{exampleCount ?? message.length}/{MEMBERSHIP_MESSAGE_LIMIT}</span>
      </label>
      <div className="relative mt-4">
        <textarea id="application-message" aria-label="관리자에게 전달할 메시지"
          className={`block w-full resize-none rounded-2xl border border-grayscale-200 p-[11px] pr-10 text-base font-medium leading-[22px] text-grayscale-700 outline-none placeholder:text-grayscale-500 ${my ? "h-[200px]" : "h-[150px]"}`}
          maxLength={MEMBERSHIP_MESSAGE_LIMIT} value={message}
          onInput={event => editMessage(event.currentTarget.value)}
          placeholder="예)안녕하세요, 새로 합류한 메이트입니다. 승인 부탁드립니다." />
        {message && <button type="button" aria-label="메시지 지우기" className="absolute top-[14px] right-3" onClick={() => editMessage("")}>
          <Image unoptimized src="/icon/24dp/close_circle.svg" alt="" width={20} height={20} />
        </button>}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {suggestions.map(text => <button type="button" key={text} aria-pressed={message === text}
          className={`${choiceColor} ${my ? "h-12 rounded-xl px-[18px] text-base font-semibold" : "h-8 rounded-lg px-3 text-sm font-medium"}`}
          onClick={() => editMessage(text)}>{text}</button>)}
      </div>
      {error && <p className="mt-4 text-sm text-danger" role="alert">{error}</p>}
    </fieldset>}
    <div className="mt-auto pt-6">
      <Button className="h-16 w-full!" disabled={submitting || (step !== "confirm" && !command)} onClick={next} size="xxl">{submitting ? "신청 중..." : "다음"}</Button>
    </div>
  </div>;
}

function AccountInformation({ label, value }: { readonly label: string; readonly value: string | null }) {
  return <div><dt className="text-sm font-medium leading-5 text-grayscale-600">{label}</dt><dd className="mt-1 wrap-anywhere text-base font-semibold leading-[22px]">{value?.trim() || "미제공"}</dd></div>;
}
