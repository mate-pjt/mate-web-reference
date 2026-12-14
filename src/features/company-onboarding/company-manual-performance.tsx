"use client";
import { useEffect, useId, useRef, useState } from "react";
import Link from "@/components/ui/fixture-link";
import Image from "@/components/ui/figma-image";
import { CheckIcon } from "@/components/icons";
import { ActionButton } from "@/components/ui/reference-controls";
import { Button } from "@/components/ui/button";
import { amountInputLabel, moneyLabel } from "@/data/company-profile/money";
import type { CompanyRegistrationProfileResponse } from "@/data/company-onboarding/api-types";
import { saveRegistrationManualProfile, type RegistrationManualProfile } from "@/data/company-profile/registration-manual-profile";
import { useAuthSession } from "@/features/auth/session/auth-session-provider";
import { companyTypes } from "./registration-company-types";
import { CompanyRegistrationStep } from "./company-registration-step";
import "./registration-performance.css";

const noCertifications = { WOMEN_OWNED: false, DISABLED_OWNED: false, SOCIAL_ENTERPRISE: false };
const additions = [["+1천 만원", 10_000_000, 99], ["+1억 원", 100_000_000, 86], ["+10억 원", 1_000_000_000, 96]] as const;
const titles = {
  amount: <>가장 최근 시공능력평가액이<br />얼마인가요?</>,
  license: <>우리 회사가 대표 면허를<br />가지고 있나요?</>,
  certifications: <>우리 회사에 해당하는<br />기업 유형을 모두 골라 주세요!</>,
};

function amountError(value: string) {
  if (value.length > 20) return "시공능력평가액은 20자리 이하 숫자로 입력해 주세요.";
  if (/^0{2,}$/.test(value)) return "시공능력평가액을 입력해 주세요.";
  return "";
}

function AmountField({ value, deferred, onChange, onDefer }: {
  value: string;
  deferred: boolean;
  onChange: (value: string) => void;
  onDefer: () => void;
}) {
  const hintId = useId();
  const amount = deferred ? "0" : value;
  const error = amountError(amount);
  const formatted = amount.length > 20 ? amount : amount.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return <>
    <label className={`flex h-14 items-center rounded-xl text-lg font-medium leading-[25px] shadow-[inset_0_0_0_1px_#e9ecef] focus-within:ring-1 focus-within:ring-primary-400 ${deferred ? "gap-1 bg-grayscale-50 px-3 text-grayscale-500" : "gap-2 bg-white px-4 text-grayscale-700 has-placeholder-shown:gap-1"}`}>
      <input aria-label="시공능력평가액" aria-describedby={hintId} aria-invalid={!!error}
        inputMode="numeric" autoComplete="off" disabled={deferred} placeholder="예)120,000,000"
        className="min-w-0 flex-1 text-right outline-none placeholder:text-grayscale-500"
        value={formatted} onKeyDown={event => {
          const field = event.currentTarget;
          const at = field.selectionStart;
          if (at === null || at !== field.selectionEnd) return;
          if (event.key === "Backspace" && formatted[at - 1] === ",") field.setSelectionRange(at - 1, at - 1);
          if (event.key === "Delete" && formatted[at] === ",") field.setSelectionRange(at + 1, at + 1);
        }} onChange={event => {
          const field = event.currentTarget;
          const tail = field.value.slice(field.selectionStart ?? field.value.length).replace(/\D/g, "").length;
          onChange(field.value.replace(/\D/g, ""));
          if (tail) requestAnimationFrame(() => {
            let cursor = field.value.length;
            for (let remaining = tail; cursor && remaining; ) if (field.value[--cursor] !== ",") remaining--;
            field.setSelectionRange(cursor, cursor);
          });
        }} />
      원
    </label>
    <p id={hintId} aria-live="polite" className={`mt-2 text-right text-base font-semibold leading-[22px] ${error ? "text-[#e65555]" : deferred ? "text-grayscale-600" : amount ? "text-primary-400" : "text-grayscale-500"}`}>
      {deferred ? "나중에 입력할게요." : error || (amount ? amountInputLabel(amount, { compactMan: true }).replace("천만 원", "천 만원") : "숫자만 입력하면 돼요.")}
    </p>
    {!amount && <p aria-hidden className="mt-5 hidden text-base font-semibold leading-[22px] text-grayscale-500 [[data-company-entry=documents]_&]:block">숫자만 입력하면 돼요.</p>}
    <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-base font-semibold leading-[22px]">
      <div className="flex flex-wrap gap-2">
        {additions.map(([label, increase, width]) => {
          const total = amount.length <= 20 ? String(BigInt(amount || "0") + BigInt(increase)) : "";
          return <button key={label} type="button" style={{ width }} className="h-12 rounded-xl bg-grayscale-50 text-grayscale-700 enabled:hover:bg-grayscale-100 disabled:opacity-40"
            disabled={!total || total.length > 20} onClick={() => onChange(total)}>{label}</button>;
        })}
      </div>
      <button type="button" aria-pressed={deferred} onClick={onDefer} className="flex min-w-[124px] items-center justify-center gap-1 rounded-lg px-4 py-2 text-grayscale-600 underline aria-pressed:text-[#2562b9]">
        {deferred && <CheckIcon aria-hidden className="size-4" />}잘 모르겠어요!
      </button>
    </div>
    <div className={`flex items-center gap-1 rounded-2xl bg-[#f8f9fa] p-6 text-sm font-semibold leading-5 text-grayscale-700 mt-4 ${!amount ? "[[data-company-entry=documents]_&]:mt-2.5" : ""}`}>
      <Image unoptimized src="/icon/24dp/important.svg" width={20} height={20} alt="" />
      시공능력평가액을 입력해야 맞춤공고를 추천받을 수 있어요.
    </div>
  </>;
}

function Choice({ label, icon, selected, onClick, large = false }: {
  label: string; icon: string; selected: boolean; onClick: () => void; large?: boolean;
}) {
  const size = large ? 100 : 64;
  return <button type="button" aria-pressed={selected} onClick={onClick}
    className={`flex flex-col items-center justify-center gap-4 rounded-3xl bg-grayscale-50 font-bold text-[#343a40] aria-pressed:bg-[#343a40] aria-pressed:text-white ${large ? "h-72 text-xl leading-7" : "h-[169px] text-lg leading-[25px]"}`}>
    <Image unoptimized src={`/icon/figma/${icon}.png`} width={size} height={size} alt="" />
    {label}
  </button>;
}

export function ManualPerformanceEntry({ profile, initial, initialStep = "amount", lookupFailed = false, onBack, onConfirm }: {
  profile: CompanyRegistrationProfileResponse;
  initial: RegistrationManualProfile | null;
  initialStep?: keyof typeof titles;
  lookupFailed?: boolean;
  onBack: () => void;
  onConfirm: (draft: RegistrationManualProfile) => void;
}) {
  const [step, setStep] = useState(initialStep);
  const [draft, setDraft] = useState<RegistrationManualProfile>(() => initial ?? {
    amountKrw: profile.capability.amountKrw === null ? "" : String(profile.capability.amountKrw),
    assessmentYear: profile.capability.assessmentYear,
    representativeLicense: profile.capability.representativeLicenseStatus === "UNKNOWN" ? null : profile.capability.representativeLicenseStatus === "YES",
    primaryIndustryCode: profile.primaryIndustry?.code ?? null,
    certifications: Object.fromEntries(Object.entries(profile.certifications).map(([type, fact]) => [type, fact.status === "UNKNOWN" ? null : fact.status === "YES"])),
  });
  const [deferred, setDeferred] = useState(initial?.amountKrw === "");
  const [none, setNone] = useState(() => companyTypes.every(([type]) => draft.certifications[type] === false));
  const hasSelection = none || companyTypes.some(([type]) => draft.certifications[type]);
  const disabled = step === "amount" ? !deferred && (!draft.amountKrw || !!amountError(draft.amountKrw))
    : step === "license" ? draft.representativeLicense === null : !hasSelection;
  function back() {
    if (step === "amount") onBack();
    else setStep(step === "license" ? "amount" : "license");
  }
  function next() {
    if (disabled) return;
    if (step === "certifications") {
      onConfirm(deferred ? { ...draft, amountKrw: "" } : draft);
      return;
    }
    setStep(step === "amount" ? "license" : "certifications");
  }
  return <form data-registration-performance={step} data-performance-lookup-failed={lookupFailed} onSubmit={event => { event.preventDefault(); next(); }}>
    <CompanyRegistrationStep onBack={back} title={titles[step]} actions={
      <Button className="h-16 w-full rounded-2xl" size="lg" type="submit" disabled={disabled}>
        {step === "certifications" ? <><span className="[[data-company-entry=my]_&]:hidden">저장</span><span className="hidden [[data-company-entry=my]_&]:inline">다음</span></> : "다음"}
      </Button>
    }>
      {step === "amount" && <AmountField value={draft.amountKrw} deferred={deferred} onDefer={() => setDeferred(!deferred)}
        onChange={amountKrw => { setDraft({ ...draft, amountKrw }); setDeferred(false); }} />}
      {step === "license" && <div className="grid grid-cols-2 gap-4 [[data-company-entry=signup]_&]:mr-0.5 [[data-company-entry=documents]_&]:mr-0.5">
        <Choice large label="네, 있어요" icon="user-license" selected={draft.representativeLicense === true} onClick={() => setDraft({ ...draft, representativeLicense: true })} />
        <Choice large label="아니요, 없어요" icon="user-without-license" selected={draft.representativeLicense === false} onClick={() => setDraft({ ...draft, representativeLicense: false })} />
      </div>}
      {step === "certifications" && <div className="grid grid-cols-2 gap-4">
        {companyTypes.map(([type, label, icon]) => <Choice key={type} label={label} icon={icon} selected={draft.certifications[type] === true} onClick={() => {
          setDraft({ ...draft, certifications: { ...draft.certifications, [type]: !draft.certifications[type] } });
          setNone(false);
        }} />)}
        <Choice label="해당 없어요" icon="no-certification" selected={none} onClick={() => {
          setDraft({ ...draft, certifications: noCertifications });
          setNone(!none);
        }} />
      </div>}
    </CompanyRegistrationStep>
  </form>;
}

export function RegistrationManualSave({ companyId, draft, children, hideSavedNotice = false, renderStage }: {
  hideSavedNotice?: boolean;
  companyId: number;
  draft: RegistrationManualProfile | null;
  children?: React.ReactNode;
  renderStage?: (content: React.ReactNode, saving: boolean) => React.ReactNode;
}) {
  const { authentication } = useAuthSession();
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<"saving" | "saved" | "error">("saving");
  const [error, setError] = useState("");
  const token = authentication?.accessToken;
  const tokenRef = useRef(token);
  const tokenReady = Boolean(token);
  useEffect(() => { tokenRef.current = token; }, [token]);
  useEffect(() => {
    const currentToken = tokenRef.current;
    if (!draft || !currentToken) return;
    let active = true;
    // Deferring avoids duplicate writes during React's development effect probe.
    const timer = setTimeout(() => { void saveRegistrationManualProfile(currentToken, companyId, draft).then(() => { if (active) setStatus("saved"); }).catch(e => { if (active) { setStatus("error"); setError(e instanceof Error && !e.message.startsWith("COMPANY_PROFILE_HTTP") ? e.message : "직접 입력한 실적·인증 정보를 저장하지 못했어요."); } }); }, 0);
    return () => { active = false; clearTimeout(timer); };
  }, [companyId, draft, tokenReady, attempt]);
  if (!draft) return renderStage ? renderStage(children, false) : children ?? null;
  const notice = <><div role="status" className={hideSavedNotice && status === "saved" ? "sr-only" : "my-5 rounded-xl bg-primary-100 p-4 text-left text-sm"}><p>{status === "saved" ? "직접 입력한 실적·인증 정보도 저장했어요." : !token ? "로그인 상태를 확인한 뒤 입력 정보 저장을 재시도해 주세요." : status === "saving" ? "회사 등록은 완료됐어요. 직접 입력한 실적·인증 정보를 저장하고 있어요." : `회사 등록은 완료됐어요. ${error}`}</p>{status === "error" ? <div className="mt-3 flex flex-wrap items-center gap-3"><ActionButton tone="secondary" onClick={() => { setStatus("saving"); setAttempt(v => v + 1); }}>입력 정보 저장 재시도</ActionButton><Link href="/my/company/edit" className="text-primary-500 underline">회사 정보에서 확인</Link></div> : null}</div>{status === "error" && <p className="mb-3 text-sm">입력한 평가액: {draft.amountKrw === "" ? "미입력" : moneyLabel(draft.amountKrw)}. 저장되지 않은 항목을 확인하고 다시 시도해 주세요.</p>}</>;
  const content = status === "saved" ? <>{notice}{children}</> : notice;
  return renderStage ? renderStage(content, status === "saving" && tokenReady) : content;
}
