"use client";
import Image from "@/components/ui/figma-image";
import { CloseIcon } from "@/components/icons";
import Link from "@/components/ui/fixture-link";
import { useEffect, useRef, useState, type ReactNode, type CSSProperties } from "react";
import { retainIndustryPerformance, type RegistrationIndustries } from "@/data/company-onboarding/registration-industries";
import { CompanyRegistrationIndustries } from "@/features/company-onboarding/company-registration-industries";
import { BusinessNumberLookup } from "@/features/company-onboarding/business-number-lookup";
import { OnboardingStepBack } from "@/features/company-onboarding/onboarding-step-back";
import { SignupAttachmentStep } from "@/features/company-onboarding/company-registration-step";
import { MyPageShell } from "@/components/my-page-shell";
import { SearchInput } from "@/components/ui/input";
import { DateField } from "@/components/ui/date-field";
import { CheckboxSquare } from "@/components/ui/checkbox";
import { ReferenceDialog } from "@/components/ui/reference-dialog";
import { CompanyDocumentProgress } from "@/features/company-onboarding/company-registration-step";
import { FigmaToast } from "@/components/ui/figma-page";
import { CompanyRegistrationMethods } from "@/features/company-onboarding/company-option-card";
import { onboardingState, type OnboardingStep } from "@/data/reference-preview/figma-onboarding";
import { OnboardingButton, OnboardingTitle, BackButton, onboardingInput, ChoiceTiles, CompanySummary, OnboardingHint } from "./figma-onboarding-ui";
import { RegistrationUpload } from "./figma-company-steps";
import { CompanyRegistrationOptions } from "@/features/company-onboarding/company-registration-options";
import { previewOptions } from "./figma-registration-options";
import { FigmaPerformance, previewSummary, applyPreviewPerformance } from "./figma-performance";
import { FigmaBidList } from "./figma-bid-list";
import { InvitationDetails, InvitationResult } from "@/features/company-onboarding/company-invitation-acceptance";
import { useReferencePreview } from "./preview-provider";
import { FigmaMembership } from "./figma-membership";
import { previewIndustryCatalog } from "./live-fixtures/company";

const emptyIndustries: RegistrationIndustries = { items: [], primaryIndustryCode: null };
const previewCompany = { companyName: "(주)파인엠이에스", representativeName: "김용찬", baseAddress: "대전광역시 대덕구" };
const cancellation = "성공적으로  소속 신청을 취소했어요!";
const submitted = "관리자에게 소속 신청을 보냈어요!";

type PreviewStep = OnboardingStep | "declined";
const previewInvitation = {
  companyName: "(주)파인엠이에스", inviteeDisplayName: "김인중", representative: false,
  position: { positionId: null, name: "사원" }, role: "VIEWER", expiresAt: "2026-09-02", message: null,
} as const;

export function FigmaOnboarding({ frameId = "3162:51271", signup: signupOverride }: { frameId?: string; signup?: boolean }) {
  const initial = onboardingState(frameId);
  const signup = signupOverride ?? initial.signup;
  const invitationFlow = initial.step === "wrong-account" || initial.step === "invitation" || frameId === "3141:56088";
  const [step, setStep] = useState<PreviewStep>(initial.step);
  const [selected, setSelected] = useState(initial.selectedChoice);
  const [membership, setMembership] = useState(initial.membership ?? "empty");
  const preset = previewOptions(frameId);
  const [industries, setIndustries] = useState(emptyIndustries);
  const [performance, setPerformance] = useState(() => previewSummary(preset.performanceFrame));
  const [options, setOptions] = useState(preset.draft);
  const [optionsStep, setOptionsStep] = useState(preset.step);
  const [number, setNumber] = useState<string>(initial.number);
  const [confirmedNumber, setConfirmedNumber] = useState<string>();
  const [registrationMethod, setRegistrationMethod] = useState(initial.registrationMethod);
  const withIndustries = initial.step === "industries" && registrationMethod === "number";
  const [numberError, setNumberError] = useState(initial.numberError);
  const [file, setFile] = useState(initial.attached ? { name: signup ? "사업자등록증_파인엠이에스_2024.pdf" : "사업자등록증명서_파인엠이에스_2024.pdf", size: "2.4MB" } : null);
  const [fileError, setFileError] = useState<"preview" | "type" | "size" | null>(
    initial.fileError ? (initial.signup ? "preview" : "type") : null,
  );
  const [toast, setToast] = useState(initial.cancel ? cancellation : initial.membership === "pending" && !signup ? submitted : "");
  const verified = initial.verified;
  const [name, setName] = useState("김용찬");
  const [birthday, setBirthday] = useState(frameId === "3140:120573" ? "1994-09-28" : "");
  const [phone, setPhone] = useState(frameId === "3140:120573" ? "01032396709" : "");
  const [agreements, setAgreements] = useState([initial.signupFilled || initial.signupPartial, initial.signupFilled || initial.signupPartial]);
  const { setProfile } = useReferencePreview();
  const scroll = useRef<HTMLDivElement>(null);
  useEffect(() => { window.scrollTo({ top: 0 }); scroll.current?.scrollTo({ top: 0 }); }, [step]);
  useEffect(() => { if (!toast) return; const timer = setTimeout(() => setToast(""), 5000); return () => clearTimeout(timer); }, [toast]);
  useEffect(() => {
    // 직접 연 대기 시안은 그대로 두고, 첨부를 제출했을 때만 두 단계를 진행한다.
    if (step !== "scanning" && step !== "checking") return;
    const timer = setTimeout(() => setStep(step === "scanning" ? "checking" : "company"), 1200);
    return () => clearTimeout(timer);
  }, [step]);
  const go = (next: PreviewStep) => {
    if (next === "number" || next === "upload") {
      setRegistrationMethod(next);
      setIndustries(emptyIndustries);
      setPerformance(null);
    }
    setSelected(-1);
    if (next === "membership") setMembership(step === "company" ? "confirm" : "empty");
    setStep(next);
  };
  const finish = () => {
    setProfile(current => ({ ...applyPreviewPerformance(current, performance, withIndustries ? industries : undefined), preference: options.preferredRange }));
    go("complete");
  };
  const back = () => { const previous: Partial<Record<PreviewStep, PreviewStep>> = { signup: "login", start: signup ? "signup" : "empty", method: "start", upload: "method", number: "method", company: registrationMethod, industries: "company", performance: withIndustries ? "industries" : "company", manual: "performance", final: "performance", invitation: "signup" }; go(previous[step] ?? "start"); };
  const login = step === "login";
  const header = signup && initial.step !== "bids" && (
    <header className={`figma-auth-background flex h-14 items-center justify-between pl-[68px] ${login ? "pr-[67px]" : "pr-[60px]"}`}>
      <Link className="flex items-center gap-[10px]" href="/preview/home">
        <Image src="/icon/mate-brand.svg" width={31.38} height={24} alt="" />
        <span className={`text-[18.46px] font-bold leading-[22px] ${login ? "text-primary-400" : ""}`}>메이트</span>
      </Link>
      <Link aria-label="가입 닫기" href="/preview/home" className={`grid place-items-center ${login ? "size-6 text-grayscale-700" : "size-8"}`}>
        <CloseIcon className={login ? "size-6" : "size-8"} />
      </Link>
    </header>
  );
  if (step === "bids") return <>{header}<FigmaBidList frameId="3140:121033" /><FigmaToast icon="figma/confetti-toast" bottom={44}>반가워요! 꼭 필요한 맞춤공고만 모아서 준비했어요.</FigmaToast></>;
  const processing = step === "loading" || step === "scanning" || step === "checking";
  const centered = processing || ["empty", "complete", "login", "wrong-account", "invitation", "accepted", "declined"].includes(step);
  const showSidebar = !signup && step === "empty";
  const noBack = centered;
  const membershipToast = toast === submitted || toast === cancellation;
  let title: ReactNode = null, content: ReactNode = null, footer: ReactNode = null;
  if (login) content = <div className="relative -top-[0.5px] w-[420px] max-w-full text-center text-[#343a40]"><h1 className="mb-6 text-[32px] font-bold leading-[45px]">로그인</h1><div className="rounded-[20px] bg-white p-6 shadow-[inset_0_0_0_1px_var(--color-grayscale-200),0_0_40px_#3182f60a]"><button type="button" onClick={() => go("signup")} className="flex h-14 w-full items-center justify-center gap-2.5 rounded-xl border border-grayscale-200 text-base font-bold leading-[22px] text-grayscale-700"><Image unoptimized loading="eager" src="/icon/figma/social-google.png" width={20} height={20} alt="" />Google로 로그인</button><button type="button" onClick={() => go("signup")} className="mt-[10px] flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-provider-naver pr-[13px] pb-[3px] text-base font-bold leading-[22px] text-white"><Image unoptimized loading="eager" src="/icon/figma/social-naver.png" width={18} height={18} alt="" />네이버 로그인</button><p className="mt-[30px] text-sm font-medium leading-5 text-grayscale-600">간편하게 로그인하고 바로 시작해보세요!</p></div></div>;
  if (step === "signup") {
    title = <>소셜 계정으로<br />메이트를 시작해볼까요?</>;
    content = <div className="space-y-4 text-grayscale-700"><label className="block text-base font-medium leading-[22px]">가입 이메일<input disabled value="finemes09@gmail.com" className={`${onboardingInput} mt-2`} /></label><label className="block text-base font-medium leading-[22px]">이름<span className="text-primary-400">*</span><span className="relative mt-2 block"><input className={onboardingInput} value={name} onChange={e => setName(e.target.value)} /><button aria-label="이름 지우기" className="absolute right-3 top-3.5 size-5" onClick={() => setName("")}><Image unoptimized loading="eager" src="/icon/24dp/close_circle.svg" width={20} height={20} alt="" /></button></span></label><label className="block text-base font-medium leading-[22px]">생년월일(선택)<DateField label="생년월일" value={birthday} onChange={setBirthday} max="2026-10-19" placeholder="생년월일을 선택해주세요." className={`${onboardingInput} mt-2`} /></label><div><label className="block text-base font-medium leading-[22px]">휴대폰번호(선택)<input className={`${onboardingInput} mt-2`} value={phone} onChange={e => setPhone(e.target.value)} inputMode="tel" placeholder="휴대폰번호를 입력해주세요." /></label><p className="mt-2 text-sm font-medium leading-5 text-grayscale-500">본인 확인용이 아니니 편하게 적어주세요!</p></div><div className="!mt-[30px] bg-grayscale-50 p-6"><label className="flex h-6 cursor-pointer items-center gap-2 text-base font-bold leading-[22px] text-grayscale-700"><CheckboxSquare ariaLabel="필수 약관에 모두 동의" checked={agreements.every(Boolean)} onCheckedChange={checked => setAgreements([checked, checked])} />필수 약관에 모두 동의</label><div className="mb-4 mt-5 h-px bg-grayscale-200" /><div className="space-y-4">{["[필수] 개인정보처리방침", "[필수] 서비스 이용약관"].map((label, i) => <label key={label} className="flex h-6 cursor-pointer items-center gap-2 text-sm font-medium leading-5 text-grayscale-600"><CheckboxSquare ariaLabel={label} checked={agreements[i]} onCheckedChange={checked => setAgreements(values => values.map((v, j) => i === j ? checked : v))} /><span className="underline">{label}</span></label>)}</div></div></div>;
    footer = <OnboardingButton disabled={!name.trim() || !agreements.every(Boolean)} onClick={() => go(invitationFlow ? "invitation" : "start")}>메이트 시작하기</OnboardingButton>;
  }
  if (step === "empty") content = <div className="w-[369px] max-w-full text-center"><Image unoptimized loading="eager" src="/icon/figma/search-company.png" width={80} height={80} alt="" className="mx-auto" /><h1 className="mt-4 text-xl font-bold leading-7">우리 회사에 딱 맞는 입찰공고,<br />놓치지 않도록 챙겨드릴게요!</h1><p className="mt-2 text-base font-medium leading-[22px] text-grayscale-600">회사 등록부터 소속 신청까지<br />바로 시작해 보세요.</p><button onClick={() => go("start")} className="mt-[50px] h-12 rounded-xl bg-primary-400 px-[18px] text-base font-semibold text-white">우리 회사 찾기</button></div>;
  if (step === "start") {
    title = <>반가워요, 김용찬님!<br />메이트를 어떻게 시작할까요?</>;
    const choices = [{ icon: "company", title: "우리 회사 등록하기", description: "우리 회사를 등록하고\n메이트 서비스를 사용해요!", recommend: true }, { icon: "search_color", title: "기존 회사 찾기", description: "이미 메이트에 등록된 회사를\n찾고 소속 신청해요." }, ...(signup ? [{ icon: "mate", title: "메이트 시작하기", description: "회사 정보 입력 없이 바로\n입찰공고를 둘러볼 수 있어요!" }] : [])];
    content = <ChoiceTiles signup={signup} choices={choices} selected={selected} onChoose={i => go(i === 0 ? "method" : i === 1 ? "membership" : "bids")} />;
  }
  if (step === "method") {
    title = <span className="text-[#343a40]">우리 회사를<br />어떤 방법으로 등록할까요?</span>;
    content = <CompanyRegistrationMethods preview={{ signup, selected, onChoose: i => go(i === 0 ? "upload" : "number") }} />;
  }
  if (step === "upload") {
    title = <span className={signup ? "" : "text-[#343a40]"}>사업자등록증명서 한 장만 올리면<br />회사 정보와 실적까지 한 번에 채워줘요!</span>;
    content = <RegistrationUpload signup={signup} invalid={Boolean(fileError)} filename={file?.name ?? ""} fileSize={file?.size} onRemove={() => setFile(null)} onFile={f => {
      const error = !["application/pdf", "image/jpeg", "image/png"].includes(f.type) ? "type"
        : f.size < 1 || f.size > 10 * 1024 * 1024 ? "size" : null;
      setFileError(error);
      setFile(error ? null : { name: f.name, size: `${(f.size / 1024 / 1024).toFixed(1)}MB` });
    }} />;
    footer = <OnboardingButton
      className={signup ? "" : "disabled:bg-grayscale-50! disabled:text-grayscale-600 disabled:opacity-40"}
      disabled={!file}
      onClick={() => go("scanning")}
    >정보 불러오기</OnboardingButton>;
  }
  if (processing) content = <CompanyDocumentProgress
    phase={step === "checking" || initial.loadingSecond ? "checking" : "scanning"}
    companyName="파인엠이에스"
  />;
  function confirmNumber() {
    const digits = number.replace(/\D/g, "");
    setNumberError(digits.length !== 10);
    if (digits.length !== 10) return;
    const formatted = digits.replace(/^(\d{3})(\d{2})(\d{5})$/, "$1-$2-$3");
    setNumber(formatted);
    setConfirmedNumber(formatted);
    if (step === "number") go("company");
  }
  if (step === "industries" || (step === "number" && !initial.manualLookup)) {
    const digits = number.replace(/\D/g, "");
    const state = digits.length !== 10 ? "input" : numberError ? "missing" : "found";
    function changeNumber(next: string) {
      setNumber(next);
      setNumberError(false);
    }
    return <div data-company-entry={signup ? "signup" : "my"}>
      {header}
      <div data-figma-screen={frameId} data-figma-onboarding={signup ? "auth" : "company"}
        className={signup ? "figma-auth-background flex min-h-[calc(100dvh-56px)] items-center justify-center p-4" : "mx-auto w-full max-w-[594px] px-4 pb-10 sm:px-0"}>
        <section className={signup ? "w-full max-w-[640px] rounded-[20px] bg-white p-6 shadow-[inset_0_0_0_1px_var(--color-grayscale-200)] [&_[data-onboarding-step-title]]:text-xl/7"
          : "[&_[data-onboarding-step-title]]:text-2xl/[34px]"}>
          {step === "industries" ? <CompanyRegistrationIndustries
            companyName={previewCompany.companyName} currentCompany={null} draft={industries}
            onSearchIndustries={async () => previewIndustryCatalog} onChange={setIndustries} onBack={back}
            onConfirm={confirmed => {
              setIndustries(confirmed);
              setPerformance(retainIndustryPerformance(performance, confirmed));
              go("performance");
            }}
          /> : <>
            <OnboardingStepBack onBack={back} />
            <BusinessNumberLookup digits={digits} state={state} profile={state === "found" ? previewCompany : null}
              error={null} busy={false} onChange={changeNumber} onClear={() => changeNumber("")} onNext={confirmNumber} />
          </>}
        </section>
      </div>
    </div>;
  }
  if (step === "number") {
    title = signup ? <>우리 회사를<br />사업자등록번호로 조회 해볼까요?</> : <>반가워요 사장님!<br />사업자등록번호로 우리 회사를 찾아보세요.</>;
    content = <><form className="flex gap-2" onSubmit={e => { e.preventDefault(); confirmNumber(); }}><SearchInput aria-label="사업자등록번호" inputMode="numeric" showSearchIcon={false} variant="default" value={number} onValueChange={value => { setNumber(value.replace(/[^\d-]/g, "").slice(0, 12)); setNumberError(false); }} className="h-12! min-w-0 flex-1 bg-white! [&_input]:text-base [&_input]:font-medium [&_input]:leading-[22px] [&_input]:text-grayscale-700" placeholder="사업자등록번호 10자리를 입력해주세요." /><button type="submit" disabled={!number} className="h-12 w-[106px] shrink-0 rounded-xl bg-primary-400 text-base font-semibold leading-[22px] text-white disabled:bg-[#adcdfb]">조회하기</button></form>{numberError && <p className="mt-2 pl-2 text-sm font-normal text-[#e65555]">올바른 사업자등록번호 10자리를 입력해주세요!</p>}{initial.lookupFailed ? <div className="mt-4 flex items-center gap-4 rounded-2xl bg-grayscale-50 p-6"><Image unoptimized loading="eager" src="/icon/24dp/warning.svg" width={48} height={48} alt="" /><div><strong className="text-lg leading-[25px] text-grayscale-700">회사를 찾을 수 없어요!</strong><p className="mt-1 text-base font-medium leading-[22px] text-grayscale-600">번호가 틀렸거나 신규 사업자라면 검색되지 않을 수 있어요.</p></div></div> : <div className="mt-4 rounded-2xl bg-grayscale-50 p-6"><p className="text-sm font-medium leading-5 text-grayscale-600">예시 사업자등록번호:</p><span className="mt-2 inline-block rounded-lg border border-grayscale-200 bg-white px-3 py-[5px] text-sm font-medium leading-5 text-grayscale-700">123-45-67890</span></div>}</>;
  }
  if (step === "company") {
    title = verified ? <>이미 등록된 회사예요!<br />소속 신청을 해볼까요?</> : <>(주)파인엠이에스<br />회사가 맞나요?</>;
    content = <>
      {registrationMethod === "number" && !signup && <form className="mb-4 flex gap-2" onSubmit={e => { e.preventDefault(); confirmNumber(); }}><SearchInput aria-label="사업자등록번호" showSearchIcon={false} variant="default" className="h-12! min-w-0 flex-1 bg-white! [&_input]:text-base [&_input]:font-medium [&_input]:leading-[22px] [&_input]:text-grayscale-700" value={number} onValueChange={setNumber} /><button className="h-12 w-[106px] shrink-0 rounded-xl bg-primary-400 text-base font-semibold leading-[22px] text-white">조회하기</button></form>}
      <CompanySummary businessNumber={registrationMethod === "number" ? confirmedNumber : undefined} />
      {verified && <div className="mt-2"><OnboardingHint blue icon="check_circle">{signup ? "서류 검증이 끝난 회사예요. 소속을 신청해 주세요." : "서류 검증이 완료된 회사로 소속 신청이 필요해요."}</OnboardingHint></div>}
    </>;
    footer = verified ? <><OnboardingButton secondary onClick={() => setToast("문의 내용을 확인할 수 있는 도움말로 이동해 주세요.")}>메이트 문의하기</OnboardingButton><OnboardingButton onClick={() => go("membership")}>소속 신청하기</OnboardingButton></> : <OnboardingButton onClick={() => go(withIndustries ? "industries" : "performance")}>다음</OnboardingButton>;
  }
  if (step === "performance" || step === "manual") {
    return <>{header}<div data-figma-screen={frameId} data-figma-onboarding={signup ? "auth" : "company"} data-company-entry={signup ? "signup" : "my"}
      className={signup ? "figma-auth-background flex min-h-[calc(100dvh-56px)] items-center justify-center p-4" : "mx-auto w-full max-w-[594px] px-4 pt-[142px] sm:px-0"}>
      <section className={signup ? "w-full max-w-[640px] rounded-[20px] bg-white p-6" : ""}>
        <FigmaPerformance frameId={frameId} manual={step === "manual"} draft={performance} onBack={back}
          industries={withIndustries ? industries : undefined}
          onEdit={() => go("manual")} onSave={draft => { setPerformance(draft); go("performance"); }}
          fromBusinessNumber={registrationMethod === "number"} onNext={() => go("final")} onRetry={() => go(registrationMethod)} />
      </section>
    </div></>;
  }
  if (step === "final") {
    return <>{header}<div data-figma-screen={frameId} data-figma-onboarding={signup ? "auth" : "company"} data-company-entry={signup ? "signup" : "my"}
      className={signup ? "figma-auth-background flex min-h-[calc(100dvh-56px)] items-center justify-center p-4" : "mx-auto w-full max-w-[594px] px-4 pt-[142px] sm:px-0"}>
      <section className={signup ? "w-full max-w-[640px] rounded-[20px] bg-white p-6" : ""}>
        <CompanyRegistrationOptions draft={options} onDraftChange={setOptions} initialStep={optionsStep}
          fromBusinessNumber={registrationMethod === "number"}
          hasManualPerformance={Boolean(performance)}
          onBack={current => { setOptionsStep(current); back(); }} onSubmit={finish} submitting={false} />
      </section>
    </div></>;
  }
  if (step === "complete") content = <div className="w-[460px] max-w-full -translate-y-7 text-center"><Image unoptimized loading="eager" src="/icon/24dp/check_circle.svg" width={80} height={80} alt="" className="mx-auto" /><h1 className="mt-6 text-2xl font-bold leading-[34px]">(주)파인엠이에스 사장님!<br />회사 등록을 성공적으로 완료했어요.</h1><Link href="/preview/my" className="mt-[50px] flex h-16 items-center justify-center rounded-2xl bg-primary-400 text-lg font-bold leading-[25px] text-white">마이페이지로 돌아가기</Link></div>;
  if (step === "wrong-account") content = <InvitationResult state="wrong-account" onSwitch={() => go("signup")} />;
  if (step === "invitation") content = <InvitationDetails invitation={previewInvitation} back={<BackButton onClick={back} />}
    action={null} onDecide={kind => go(kind === "accept" ? "accepted" : "declined")} />;
  if (step === "accepted") content = <InvitationResult state="accepted" companyName={previewInvitation.companyName}>
    <Link href="/preview/my/team" className="flex h-16 items-center justify-center rounded-2xl bg-primary-400 text-lg font-bold leading-[25px] text-white">팀원 화면으로 이동하기</Link>
  </InvitationResult>;
  if (step === "declined") content = <InvitationResult state="declined">
    <Link href="/preview/bids" className="inline-flex rounded-xl bg-primary-400 px-[18px] py-2.5 text-xl font-bold text-white">입찰공고 보러가기</Link>
  </InvitationResult>;
  const closeError = () => setFileError(null);
  const fileErrorDialog = fileError && <ReferenceDialog variant="notice" icon="warning" footerGap={48} titleClassName={signup ? "" : "text-[#343a40]!"}
    title={fileError === "preview" ? "회사 정보만 먼저 불러왔어요!" : fileError === "type" ? "올릴 수 없는 파일 형식이에요!" : "파일 크기를 확인해주세요!"}
    onClose={closeError} footer={<OnboardingButton onClick={closeError}>확인</OnboardingButton>}>
    {fileError === "size" ? <>내용이 있는 10MB 이하 파일을<br />다시 올려주세요!</>
      : <>사업자등록증명서 파일을 PDF나 이미지(JPG, PNG)로<br />변환해서 다시 올려주세요.</>}
  </ReferenceDialog>;
  if (signup && step === "upload") {
    return <>{header}<div data-figma-screen={frameId} data-figma-onboarding="auth" className="figma-auth-background flex min-h-[calc(100dvh-56px)] items-center justify-center px-4 pb-14">
      <section className="w-full max-w-[640px] rounded-[20px] bg-white p-6">
        <SignupAttachmentStep title={title} actions={footer} back={
          <button type="button" aria-label="서류 첨부 닫기" onClick={back} className="size-6 text-grayscale-700"><CloseIcon className="size-6" /></button>
        }>{content}</SignupAttachmentStep>
      </section>
      {fileErrorDialog}
    </div></>;
  }
  const cardWidth = step === "start" && signup ? "max-w-[692px]" : step === "method" ? "max-w-[640px] pr-6! shadow-[inset_0_0_0_1px_#e9ecef,0_0_40px_#3182f60a]!" : "max-w-[640px]";
  return <>{header}<div data-figma-screen={frameId} data-figma-onboarding={signup ? "auth" : "company"} className={`relative min-h-[calc(100dvh-56px)] ${signup ? "figma-auth-background" : "bg-white"}`} style={{ "--onboarding-title": signup ? "20px" : "24px", "--onboarding-leading": signup ? "28px" : "34px" } as CSSProperties}>
    {showSidebar && <div className="absolute inset-x-0 top-0"><MyPageShell preview current="company" visible={["company", "alerts", "settings"]}><span /></MyPageShell></div>}
    {step === "membership" ? <FigmaMembership frame={membership} my={!signup}
      onBack={() => go("start")} onRegister={() => go("method")}
      onSubmitted={() => { if (!signup) setToast(submitted); }}
      onBackToCompany={verified && membership === "confirm" ? () => go("company") : undefined}
      onCancel={() => { if (!signup) go("empty"); else setMembership("empty"); setToast(cancellation); }} /> : centered ? <div className="relative flex min-h-[calc(100dvh-56px)] items-center justify-center px-5 py-8">{content}</div> : <div className={signup ? "flex min-h-[calc(100dvh-56px)] items-center justify-center p-6" : "mx-auto w-full max-w-[594px] px-4 pb-10 pt-[142px] sm:px-0"}><section className={signup ? `relative w-full rounded-[20px] bg-white p-6 shadow-[inset_0_0_0_1px_var(--color-grayscale-200)] ${cardWidth} ${step === "signup" ? "min-h-[859px]" : ""} ${step !== "start" && step !== "company" ? "pr-[22px]" : ""}` : "w-full"}>
      {!noBack && <div className={signup ? "mb-6" : "h-[54px]"}><BackButton onClick={back} iconOffset={["3141:52750", "3141:52809", "3141:53001"].includes(frameId) ? -5 : 0} /></div>}
      <div className={!signup && footer ? "relative" : ""}><div ref={scroll} className={!signup && footer ? `${step === "upload" ? "h-[620px]" : "h-[621px]"} overflow-y-auto pb-[90px] [scrollbar-width:none]` : signup && step === "company" ? "min-h-[452px]" : ""}>
      <OnboardingTitle>{title}</OnboardingTitle><div className="mt-6">{content}</div>
      </div>{!signup && footer && <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[90px] bg-[linear-gradient(to_bottom,transparent_0%,white_75.556%)]" />}</div>
      {footer && <div className={`flex gap-2 [&>*]:min-w-0 [&>*]:flex-1 ${signup ? "mt-[30px]" : ""}`}>{footer}</div>}
    </section></div>}
    {fileErrorDialog}
    {toast && <FigmaToast className={membershipToast ? "w-max max-w-[calc(100vw-2rem)] h-auto! min-h-14 py-2 break-keep whitespace-pre-wrap bg-[#212529]! [&>img]:shrink-0" : ""}>{toast}</FigmaToast>}
  </div></>;
}
