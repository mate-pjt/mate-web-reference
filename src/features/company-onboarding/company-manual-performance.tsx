"use client";
import { useEffect, useRef, useState } from "react";
import Link from "@/components/ui/fixture-link";
import Image from "@/components/ui/figma-image";
import { CloseIcon } from "@/components/icons";
import { DigitAmountInput } from "@/components/ui/digit-amount-input";
import { ActionButton } from "@/components/ui/reference-controls";
import { Button } from "@/components/ui/button";
import { amountInputLabel } from "@/data/company-profile/money";
import { BooleanChoice, moneyLabel } from "@/features/company-profile/company-profile-screen";
import type { CompanyRegistrationProfileResponse } from "@/data/company-onboarding/api-types";
import { saveRegistrationManualProfile, type RegistrationManualProfile } from "@/data/company-profile/registration-manual-profile";
import { useAuthSession } from "@/features/auth/session/auth-session-provider";
import { CompanyRegistrationStep } from "./company-registration-step";

export function ManualPerformanceEntry({ profile, initial, onBack, onConfirm }: { profile: CompanyRegistrationProfileResponse; initial: RegistrationManualProfile | null; onBack: () => void; onConfirm: (draft: RegistrationManualProfile) => void }) {
  const [draft, setDraft] = useState<RegistrationManualProfile>(() => initial ?? {
    amountKrw: profile.capability.amountKrw === null ? "" : String(profile.capability.amountKrw), assessmentYear: profile.capability.assessmentYear,
    representativeLicense: profile.capability.representativeLicenseStatus === "UNKNOWN" ? null : profile.capability.representativeLicenseStatus === "YES",
    primaryIndustryCode: profile.primaryIndustry?.code ?? null,
    certifications: Object.fromEntries(Object.entries(profile.certifications).map(([type, fact]) => [type, fact.status === "UNKNOWN" ? null : fact.status === "YES"])),
  });
  return <form className="relative" onSubmit={e => { e.preventDefault(); onConfirm(draft); }}>
    <button className="absolute right-0 top-0 z-10 size-6 [[data-company-entry=my]_&]:hidden" aria-label="실적 직접 입력 닫기" onClick={onBack} type="button"><CloseIcon className="size-6" /></button>
    <CompanyRegistrationStep onBack={onBack} title={<>실적 정보가 다른 부분이 있나요?<br /><span className="[[data-company-entry=my]_&]:hidden">최근 실적을 직접 입력해 주세요!</span><span className="hidden [[data-company-entry=my]_&]:inline">최근 실적을 직접 입력해주세요!</span></>} actions={<Button className="h-16 w-full rounded-2xl" size="lg" type="submit">다음</Button>}>
    <div className="mb-6 flex items-center gap-1 rounded-xl bg-grayscale-50 p-6 text-sm font-semibold leading-5 text-grayscale-800"><Image unoptimized src="/icon/24dp/important.svg" width={20} height={20} alt="" /><span className="[[data-company-entry=my]_&]:hidden">시공능력평가액을 입력해야 맞춤공고를 추천받을 수 있어요!</span><span className="hidden [[data-company-entry=my]_&]:inline">시공능력평가액을 입력해야 맞춤공고를 추천 받을 수 있어요!</span></div>
    <div><p className="mb-3 text-lg font-bold leading-[25px] text-grayscale-800">회사의 가장 최근 시공능력평가액은 얼마인가요?</p><DigitAmountInput showLeadingSeparators maxLength={20} required={false} value={draft.amountKrw} onChange={amountKrw => setDraft({ ...draft, amountKrw })} /></div>
    <p className="mt-2 h-5 text-right text-sm font-semibold leading-5 text-primary-400">{draft.amountKrw ? amountInputLabel(draft.amountKrw, { compactMan: true }) : "원"}</p>
    <div className="mt-5 space-y-6 bg-grayscale-50 px-6 pb-4 pt-6 [&>fieldset]:min-h-[90px] [&_legend]:mb-3"><fieldset><BooleanChoice label="회사를 대표하는 면허를 가지고 있나요?" value={draft.representativeLicense} onChange={value => setDraft({ ...draft, representativeLicense: value })} /></fieldset>{([["WOMEN_OWNED", "여성기업"], ["DISABLED_OWNED", "장애인기업"], ["SOCIAL_ENTERPRISE", "사회적기업"]] as const).map(([type, label]) => <BooleanChoice key={type} label={`회사가 ${label}에 해당하시나요?`} value={draft.certifications[type] ?? null} onChange={value => setDraft({ ...draft, certifications: { ...draft.certifications, [type]: value } })} />)}</div>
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
