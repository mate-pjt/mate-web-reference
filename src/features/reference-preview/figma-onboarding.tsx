"use client";
import Image from "@/components/ui/figma-image";
import { CloseIcon, DownArrowIcon, InfoIcon } from "@/components/icons";
import Link from "@/components/ui/fixture-link";
import { useEffect, useRef, useState, type ReactNode, type CSSProperties } from "react";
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
import { OnboardingButton, OnboardingTitle, BackButton, onboardingInput, ChoiceTiles, CompanySummary, FoundCompany, InfoGrid, SelectChoice, OnboardingHint } from "./figma-onboarding-ui";
import { RegistrationUpload, RegistrationPerformance, RegistrationManual, RegistrationFinal } from "./figma-company-steps";
import { FigmaBidList } from "./figma-bid-list";
import { InvitationDetails, InvitationResult } from "@/features/company-onboarding/company-invitation-acceptance";
import { useReferencePreview } from "./preview-provider";

type PreviewStep = OnboardingStep | "declined";
const previewInvitation = {
  companyName: "(주)파인엠이에스", inviteeDisplayName: "김인중", representative: false,
  position: { positionId: null, name: "사원" }, role: "VIEWER", expiresAt: "2026-09-02", message: null,
} as const;

export function FigmaOnboarding({ frameId = "3162:51271", signup: signupOverride }: { frameId?: string; signup?: boolean }) {
  const initial = onboardingState(frameId);
  const signup = signupOverride ?? initial.signup;
  const invitationFlow = initial.step === "wrong-account" || initial.step === "invitation" || frameId === "3141:56088";
  const [step, setStep] = useState<PreviewStep>(initial.cancel ? "empty" : initial.step);
  const [selected, setSelected] = useState(initial.selectedChoice);
  const [employee, setEmployee] = useState(initial.employee);
  const [positionMode, setPositionMode] = useState("직접 추가하기");
  const [position, setPosition] = useState(initial.positionEmpty ? "" : "사원");
  const [manualError, setManualError] = useState(initial.manualError);
  const [amount, setAmount] = useState(initial.manualMissing ? "" : signup ? "3470000000" : "120000000");
  const [certifications, setCertifications] = useState([false, false, false, false]);
  const [manual, setManual] = useState(initial.step === "manual");
  const [preference, setPreference] = useState(1);
  const [number, setNumber] = useState(initial.numberFilled || initial.numberResult ? initial.numberError ? "305-81-786" : "305-81-78663" : "");
  const [numberResult, setNumberResult] = useState(initial.numberResult);
  const [numberError, setNumberError] = useState(initial.numberError);
  const [keyword, setKeyword] = useState(initial.searched ? "파인" : "");
  const [searched, setSearched] = useState(initial.searched);
  const [searchFailed, setSearchFailed] = useState(initial.searchFailed);
  const [file, setFile] = useState(initial.attached ? { name: signup ? "사업자등록증_파인엠이에스_2024.pdf" : "사업자등록증명서_파인엠이에스_2024.pdf", size: "2.4MB" } : null);
  const [fileError, setFileError] = useState<"preview" | "type" | "size" | null>(
    initial.fileError ? (initial.signup ? "preview" : "type") : null,
  );
  const [toast, setToast] = useState(initial.cancel ? "성공적으로 통합 요청을 취소했어요!" : initial.step === "pending" && !signup ? "관리자에게 통합 요청을 보냈어요!" : "");
  const [message, setMessage] = useState("");
  const [verified, setVerified] = useState(initial.verified);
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
  const go = (next: PreviewStep) => { setSelected(-1); setStep(next); };
  const finish = () => {
    setProfile(current => ({ ...current, preference: (["BELOW_100_MILLION", "FROM_100_MILLION_TO_500_MILLION", "FROM_500_MILLION_TO_1_BILLION", "FROM_1_BILLION_TO_5_BILLION", "AT_LEAST_5_BILLION", "ANY"] as const)[preference],
      capabilities: manual && current.capabilities ? { ...current.capabilities, industries: current.capabilities.industries.map(i => ({ ...i, assessments: i.assessments.map(a => a.assessmentId === current.capabilities?.representativeAssessmentId ? { ...a, amountKrw: Number(amount), representativeLicense: certifications[0] } : a) })) } : current.capabilities,
      certifications: manual && current.certifications ? { items: current.certifications.items.map(c => ({ ...c, status: certifications[c.type === "WOMEN_OWNED" ? 1 : c.type === "DISABLED_OWNED" ? 2 : 3] ? "YES" : "NO" })) } : current.certifications }));
    go("complete");
  };
  const back = () => { const previous: Partial<Record<PreviewStep, PreviewStep>> = { signup: "login", start: signup ? "signup" : "empty", method: "start", upload: "method", number: "method", company: file ? "upload" : "number", performance: "company", manual: "performance", final: "performance", find: "start", join: "find", invitation: "signup" }; go(previous[step] ?? "start"); };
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
  const showSidebar = !signup && ["empty", "pending", "rejected"].includes(step);
  const noBack = processing || ["pending", "rejected", "empty", "complete", "login", "wrong-account", "accepted"].includes(step);
  let title: ReactNode = null, content: ReactNode = null, footer: ReactNode = null;
  if (login) content = <div className="relative -top-[0.5px] w-[420px] max-w-full text-center text-[#343a40]"><h1 className="mb-6 text-[32px] font-bold leading-[45px]">로그인</h1><div className="rounded-[20px] bg-white p-6 shadow-[inset_0_0_0_1px_var(--color-grayscale-200),0_0_40px_#3182f60a]"><button type="button" onClick={() => go("signup")} className="flex h-14 w-full items-center justify-center gap-2.5 rounded-xl border border-grayscale-200 text-base font-bold leading-[22px] text-grayscale-700"><Image unoptimized loading="eager" src="/icon/figma/social-google.png" width={20} height={20} alt="" />Google로 로그인</button><button type="button" onClick={() => go("signup")} className="mt-[10px] flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-provider-naver pr-[13px] pb-[3px] text-base font-bold leading-[22px] text-white"><Image unoptimized loading="eager" src="/icon/figma/social-naver.png" width={18} height={18} alt="" />네이버 로그인</button><p className="mt-[30px] text-sm font-medium leading-5 text-grayscale-600">간편하게 로그인하고 바로 시작해보세요!</p></div></div>;
  if (step === "signup") {
    title = <>소셜 계정으로<br />메이트를 시작해볼까요?</>;
    content = <div className="space-y-4 text-grayscale-800"><label className="block text-base font-medium leading-[22px]">가입 이메일<input disabled value="finemes09@gmail.com" className={`${onboardingInput} mt-2`} /></label><label className="block text-base font-medium leading-[22px]">이름<span className="text-primary-400">*</span><span className="relative mt-2 block"><input className={onboardingInput} value={name} onChange={e => setName(e.target.value)} /><button aria-label="이름 지우기" className="absolute right-3 top-3.5 size-5" onClick={() => setName("")}><Image unoptimized loading="eager" src="/icon/24dp/close_circle.svg" width={20} height={20} alt="" /></button></span></label><label className="block text-base font-medium leading-[22px]">생년월일(선택)<DateField label="생년월일" value={birthday} onChange={setBirthday} max="2026-10-19" placeholder="생년월일을 선택해주세요." className={`${onboardingInput} mt-2`} /></label><div><label className="block text-base font-medium leading-[22px]">휴대폰번호(선택)<input className={`${onboardingInput} mt-2`} value={phone} onChange={e => setPhone(e.target.value)} inputMode="tel" placeholder="휴대폰번호를 입력해주세요." /></label><p className="mt-2 text-sm font-medium leading-5 text-grayscale-500">본인 확인용이 아니니 편하게 적어주세요!</p></div><div className="!mt-[30px] bg-grayscale-50 p-6"><label className="flex h-6 cursor-pointer items-center gap-2 text-base font-bold leading-[22px] text-grayscale-800"><CheckboxSquare ariaLabel="필수 약관에 모두 동의" checked={agreements.every(Boolean)} onCheckedChange={checked => setAgreements([checked, checked])} />필수 약관에 모두 동의</label><div className="mb-4 mt-5 h-px bg-grayscale-200" /><div className="space-y-4">{["[필수] 개인정보처리방침", "[필수] 서비스 이용약관"].map((label, i) => <label key={label} className="flex h-6 cursor-pointer items-center gap-2 text-sm font-medium leading-5 text-grayscale-600"><CheckboxSquare ariaLabel={label} checked={agreements[i]} onCheckedChange={checked => setAgreements(values => values.map((v, j) => i === j ? checked : v))} /><span className="underline">{label}</span></label>)}</div></div></div>;
    footer = <OnboardingButton disabled={!name.trim() || !agreements.every(Boolean)} onClick={() => go(invitationFlow ? "invitation" : "start")}>메이트 시작하기</OnboardingButton>;
  }
  if (step === "empty") content = <div className="w-[369px] max-w-full text-center"><Image unoptimized loading="eager" src="/icon/figma/search-company.png" width={80} height={80} alt="" className="mx-auto" /><h1 className="mt-4 text-xl font-bold leading-7">우리 회사에 딱 맞는 입찰공고,<br />놓치지 않도록 챙겨드릴게요!</h1><p className="mt-2 text-base font-medium leading-[22px] text-grayscale-600">회사 등록부터 통합까지<br />바로 시작해보세요.</p><button onClick={() => go("start")} className="mt-[50px] h-12 rounded-xl bg-primary-400 px-[18px] text-base font-semibold text-white">우리 회사 등록 · 통합하기</button></div>;
  if (step === "start") {
    title = <>반가워요, 김용찬님!<br />메이트를 어떻게 시작할까요?</>;
    const choices = [{ icon: "company", title: "우리 회사 등록하기", description: "우리 회사를 등록하고\n메이트 서비스를 사용해요!", recommend: true }, { icon: "search_color", title: "기존 회사 찾기", description: frameId === "3140:122322" ? "이미 메이트에 등록된 회사를\n찾고 통합요청해요!" : "이미 메이트에 등록된 회사를\n찾고 통합 요청해요!" }, ...(signup ? [{ icon: "mate", title: "메이트 시작하기", description: "회사 정보 입력 없이 바로\n입찰공고를 둘러볼 수 있어요!" }] : [])];
    content = <ChoiceTiles signup={signup} choices={choices} selected={selected} onChoose={i => go(i === 0 ? "method" : i === 1 ? "find" : "bids")} />;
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
  if (step === "number") {
    title = signup ? <>우리 회사를<br />사업자등록번호로 조회 해볼까요?</> : <>반가워요 사장님!<br />사업자등록번호로 우리 회사를 찾아보세요.</>;
    content = <><form className="flex gap-2" onSubmit={e => { e.preventDefault(); if (number.replace(/\D/g, "").length !== 10) setNumberError(true); else { setNumberResult(true); go("company"); } }}><SearchInput aria-label="사업자등록번호" inputMode="numeric" showSearchIcon={false} variant="default" value={number} onValueChange={value => { setNumber(value.replace(/[^\d-]/g, "").slice(0, 12)); setNumberError(false); }} className={`h-12! min-w-0 flex-1 bg-white! [&_input]:text-base [&_input]:font-medium [&_input]:leading-[22px] ${frameId === "3141:52809" ? "[&_input]:text-grayscale-900" : "[&_input]:text-grayscale-800"}`} placeholder={frameId === "3141:52692" ? "사업자등록번호를 10자리를 입력해주세요." : "사업자등록번호 10자리를 입력해주세요."} /><button type="submit" disabled={!number} className="h-12 w-[106px] shrink-0 rounded-xl bg-primary-400 text-base font-semibold leading-[22px] text-white disabled:bg-[#adcdfb]">조회하기</button></form>{numberError && <p className="mt-2 pl-2 text-sm font-normal text-[#e65555]">{frameId === "3141:52809" ? "올바른 사업자등록번호 10자리를 입력해 주세요!" : "올바른 사업자등록번호 10자리를 입력해주세요!"}</p>}{initial.lookupFailed ? <div className="mt-4 flex items-center gap-4 rounded-2xl bg-grayscale-50 p-6"><Image unoptimized loading="eager" src="/icon/24dp/warning.svg" width={48} height={48} alt="" /><div><strong className="text-lg leading-[25px] text-grayscale-800">회사를 찾을 수 없어요!</strong><p className="mt-1 text-base font-medium leading-[22px] text-grayscale-600">번호가 틀렸거나 신규 사업자라면 검색되지 않을 수 있어요.</p></div></div> : <div className="mt-4 rounded-2xl bg-grayscale-50 p-6"><p className="text-sm font-medium leading-5 text-grayscale-600">예시 사업자등록번호:</p><span className="mt-2 inline-block rounded-lg border border-grayscale-200 bg-white px-3 py-[5px] text-sm font-medium leading-5 text-grayscale-800">123-45-67890</span></div>}</>;
  }
  if (step === "company") {
    title = verified ? <>{signup ? "김용찬님!" : "사장님!"}<br />이미 인증된 회사 정보가 있어요!</> : <>(주)파인엠이에스<br />회사가 맞나요?</>;
    content = <>
      {numberResult && !signup && <form className="mb-4 flex gap-2" onSubmit={e => { e.preventDefault(); setNumberError(number.replace(/\D/g, "").length !== 10); }}><SearchInput aria-label="사업자등록번호" showSearchIcon={false} variant="default" className={`h-12! min-w-0 flex-1 bg-white! [&_input]:text-base [&_input]:font-medium [&_input]:leading-[22px] ${frameId === "3141:52809" ? "[&_input]:text-grayscale-900" : "[&_input]:text-grayscale-800"}`} value={number} onValueChange={setNumber} /><button className="h-12 w-[106px] shrink-0 rounded-xl bg-primary-400 text-base font-semibold leading-[22px] text-white">조회하기</button></form>}
      <CompanySummary />
      {verified && <div className="mt-2"><OnboardingHint blue icon="check_circle">서류 검증이 완료된 회사로 {signup ? "통합요청이" : "통합 요청이"} 필요해요.</OnboardingHint></div>}
    </>;
    footer = verified ? <><OnboardingButton secondary onClick={() => setToast("문의 내용을 확인할 수 있는 도움말로 이동해 주세요.")}>메이트 문의하기</OnboardingButton><OnboardingButton onClick={() => go("join")}>{signup ? "팀원으로 합류하기" : "통합 요청하기"}</OnboardingButton></> : <OnboardingButton onClick={() => go("performance")}>다음</OnboardingButton>;
  }
  if (step === "performance") { title = <>불러온 회사 정보와 실적이<br />모두 맞나요?</>; content = <RegistrationPerformance spacedLabels={frameId === "3141:52919"} assessmentNote="-" />; footer = <><OnboardingButton secondary onClick={() => { setManual(true); go("manual"); }}>직접 수정하기</OnboardingButton><OnboardingButton onClick={() => go("final")}>다음</OnboardingButton></>; }
  if (step === "manual") { title = <>{initial.manualLookupFailed ? "실적 정보를 불러오지 못했어요." : "실적 정보가 다른 부분이 있나요?"}<br />{frameId === "3162:51679" ? "최근 실적을 직접 입력해주세요!" : "최근 실적을 직접 입력해 주세요!"}</>; content = <RegistrationManual spacedHint={frameId === "3162:51679"} amount={amount} onAmount={value => { setAmount(value); setManualError(false); }} certifications={certifications} onCertification={(i, value) => setCertifications(v => v.map((c, j) => i === j ? value : c))} error={manualError} />; footer = <OnboardingButton disabled={!amount || !Number(amount) || manualError} onClick={() => go("final")}>다음</OnboardingButton>; }
  if (step === "final") { title = <>몇 가지만 확인할까요?<br />이제 마지막이에요!</>; content = <RegistrationFinal employee={employee} onEmployee={setEmployee} position={position} onPosition={setPosition} preference={preference} onPreference={setPreference} />; footer = <OnboardingButton disabled={employee && !position.trim()} onClick={finish}>{signup ? "메이트 시작하기" : "회사 등록하기"}</OnboardingButton>; }
  if (step === "complete") content = <div className="w-[460px] max-w-full -translate-y-7 text-center"><Image unoptimized loading="eager" src="/icon/24dp/check_circle.svg" width={80} height={80} alt="" className="mx-auto" /><h1 className="mt-6 text-2xl font-bold leading-[34px]">(주)파인엠이에스 사장님!<br />회사 등록을 성공적으로 완료했어요.</h1><Link href="/preview/my" className="mt-[50px] flex h-16 items-center justify-center rounded-2xl bg-primary-400 text-lg font-bold leading-[25px] text-white">마이페이지로 돌아가기</Link></div>;
  if (step === "find") { title = <>이미 등록된 회사가 있다면<br />통합 요청해볼까요?</>; content = <><form className="flex gap-2" onSubmit={e => { e.preventDefault(); setSearched(true); setSearchFailed(!keyword.includes("파인")); }}><div className="relative min-w-0 flex-1"><input aria-label="회사 이름" value={keyword} onChange={e => { setKeyword(e.target.value); setSearched(false); setSearchFailed(false); }} className={onboardingInput} placeholder="회사명 또는 사업자등록번호 10자리" />{signup && keyword && <button type="button" aria-label="회사명 지우기" className="absolute right-3 top-3.5 size-5" onClick={() => { setKeyword(""); setSearched(false); }}><Image unoptimized src="/icon/24dp/close_circle.svg" width={20} height={20} alt="" /></button>}</div><button disabled={!keyword.trim() || (signup && searchFailed)} className="h-12 w-[106px] shrink-0 rounded-xl bg-primary-400 text-base font-semibold leading-[22px] text-white disabled:bg-[#adcdfb]">조회하기</button></form>{<div className="mt-6">{!searched || searchFailed ? <div className="rounded-2xl bg-grayscale-50 p-6 text-center"><Image unoptimized loading="eager" src={searchFailed ? "/icon/24dp/warning.svg" : "/icon/figma/no-result.png"} width={80} height={80} alt="" className="mx-auto" /><p className="mt-4 text-lg font-bold leading-[25px]">{searchFailed ? "검색한 회사를 찾지 못했어요." : "우리 회사, 아직 등록 전인가요?"}</p><p className="mt-2 text-sm font-medium leading-5 text-grayscale-600">{searchFailed ? "사업자등록번호를 다시 확인하거나 새 회사를 등록해 주세요." : "지금 직접 우리 회사를 등록할 수 있어요."}</p><button className="mt-6 h-[38px] rounded-lg bg-primary-400 px-4 text-base font-semibold leading-[22px] text-white" onClick={() => go("method")}>회사 등록하기</button></div> : <FoundCompany><button className="h-10 shrink-0 rounded-lg bg-primary-50 px-4 text-base font-semibold text-primary-400" onClick={() => { setVerified(true); go("join"); }}>통합 요청</button></FoundCompany>}</div>}</>; }
  if (step === "join") { title = <>이미 등록된 회사가 있다면<br />통합 요청해볼까요?</>; content = <><FoundCompany /><div className="mt-4 rounded-2xl bg-grayscale-50 p-4"><InfoGrid items={[["이름", "김인중"], ["Google확인 이메일", "injoong928@gmail.com"]]} /></div><fieldset className="mt-6"><legend className="text-base font-medium leading-[22px] text-grayscale-800">대표자 여부</legend><div className="mt-2 grid grid-cols-2 gap-2">{(signup && frameId === "3140:122094" ? [false, true] : [true, false]).map(value => <SelectChoice key={String(value)} selected={employee === value} onClick={() => setEmployee(value)}>{value ? "팀원" : "대표자"}</SelectChoice>)}</div></fieldset><div className="mt-2"><OnboardingHint compact>대표자는 대표자 직급과 관리자 전체 권한이 자동으로 적용돼요.</OnboardingHint></div>{employee && <label className="mt-4 block text-base font-medium leading-[22px] text-grayscale-800">직급<span className="relative mt-2 block"><select aria-label="직급 선택" className={`${onboardingInput} appearance-none !px-[10px] pr-10! text-sm! leading-5!`} onChange={e => { setPositionMode(e.target.value); setPosition(e.target.value === "직접 추가하기" ? "" : e.target.value); }} value={positionMode}><option value="직접 추가하기">+직접 추가하기</option><option>사원</option><option>대리</option></select><DownArrowIcon className="pointer-events-none absolute right-3 top-3 size-6 text-grayscale-500" /></span>{positionMode === "직접 추가하기" && <input aria-label="직접 입력할 직급" className={`${onboardingInput} mt-2`} value={position} onChange={e => setPosition(e.target.value)} />}</label>}<div className="mt-6 rounded-2xl bg-[#f8f9fa] p-6"><p className="mb-4 flex items-center gap-1 text-sm font-semibold text-grayscale-800"><Image unoptimized loading="eager" src="/icon/24dp/exclamation.svg" width={20} height={20} alt="" />잠시만요! 관리자에게 전달할 메시지가 있나요?</p><textarea aria-label="관리자에게 전달할 메시지" maxLength={150} value={message} onChange={e => setMessage(e.target.value)} placeholder="관리자에게 전달할 메시지를 간단히 적어주세요!" className="block h-[150px] w-full resize-none rounded-lg border border-grayscale-200 bg-white p-3 text-base font-medium outline-none placeholder:text-grayscale-500" /><p className="mt-4 text-right text-sm font-medium leading-5 text-grayscale-600">{message.length}/150</p></div></>; footer = <OnboardingButton disabled={employee && !position.trim()} onClick={() => go("pending")}>통합 요청하기</OnboardingButton>; }
  if (step === "pending" || step === "rejected") { const rejected = step === "rejected"; title = rejected ? <>관리자가 통합 요청을<br />거절했어요!</> : signup ? <>관리자에게<br />통합 요청을보냈어요!</> : <>관리자가 통합 요청을<br />확인하고 있어요!</>; content = <><div className="rounded-2xl border border-grayscale-200 p-[19px]"><div className="[&>div]:border-0 [&>div]:p-0"><FoundCompany status={rejected ? "rejected" : "pending"} /></div><div className="mt-6 rounded-2xl bg-grayscale-50 p-4"><InfoGrid items={[["이름", "김인중"], ["Google확인 이메일", "injoong928@gmail.com"], ["신청구분", employee ? "팀원" : "대표자"], ["신청직급", employee ? position : "대표자(자동)"], ["신청일", "2026.08.26"], ["신청직급", employee ? "팀원으로 신청" : "대표자로 신청"]]} /></div></div>{rejected && <div className="mt-6 rounded-2xl bg-[#fff3f4] p-6"><p className="flex items-center gap-1 text-sm font-semibold text-[#e65555]"><InfoIcon className="size-5" />거절 사유</p><p className="mt-4 text-sm font-medium text-grayscale-800">회사를 잘못 신청 하시는것같습니다.</p></div>}</>; footer = rejected ? <div className="w-full"><OnboardingButton secondary onClick={() => go("find")}>다른 회사 찾기</OnboardingButton><p className="mt-4 flex items-center justify-center gap-2 text-lg font-medium leading-[25px] text-grayscale-600">궁금한점이 있으신가요?<Link href="/preview/qna" className="font-semibold text-grayscale-800 underline">메이트에 문의하기</Link></p></div> : <><OnboardingButton secondary onClick={() => { go("empty"); setToast("성공적으로 통합 요청을 취소했어요!"); }}>통합 요청 취소하기</OnboardingButton>{signup && <Link href="/preview/bids" className="flex h-16 w-full items-center justify-center rounded-2xl bg-primary-400 text-lg font-bold leading-[25px] text-white">입찰공고 보러가기</Link>}</>; }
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
  const shifted = signup && ["find", "join", "pending"].includes(step);
  return <>{header}<div data-figma-screen={frameId} data-figma-onboarding={signup ? "auth" : "company"} className={`relative min-h-[calc(100dvh-56px)] ${signup ? "figma-auth-background" : "bg-white"}`} style={{ "--onboarding-title": signup || ["pending", "rejected"].includes(step) ? "20px" : "24px", "--onboarding-leading": signup || ["pending", "rejected"].includes(step) ? "28px" : "34px" } as CSSProperties}>
    {showSidebar && <div className="absolute inset-x-0 top-0"><MyPageShell preview current="company" visible={["company", "alerts", "settings"]}><span /></MyPageShell></div>}
    {centered ? <div className="relative flex min-h-[calc(100dvh-56px)] items-center justify-center px-5 py-8">{content}</div> : <div className={signup ? "flex min-h-[calc(100dvh-56px)] items-center justify-center p-6" : `mx-auto w-full max-w-[594px] px-4 pb-10 sm:px-0 ${step === "pending" ? "pt-[266px] !max-w-[592px]" : step === "rejected" ? "pt-[202px] !max-w-[592px] translate-x-[10px]" : "pt-[142px]"}`}><section className={signup ? `relative w-full rounded-[20px] bg-white p-6 shadow-[inset_0_0_0_1px_var(--color-grayscale-200)] ${cardWidth} ${step === "signup" ? "min-h-[859px]" : ""} ${step !== "start" && step !== "company" && (!shifted || step === "pending") ? "pr-[22px]" : ""} ${shifted ? employee && step === "join" ? "xl:-translate-x-[26px] !pb-[30px]" : "xl:-translate-x-7" : ""}` : "w-full"}>
      {signup && step === "manual" && <button aria-label="실적 직접 입력 닫기" onClick={() => go("performance")} className="absolute right-6 top-6 size-6"><CloseIcon className="size-6" /></button>}
      {!noBack && <div className={signup ? "mb-6" : "h-[54px]"}><BackButton onClick={back} iconOffset={["3141:52750", "3141:52809", "3141:53001"].includes(frameId) ? -5 : 0} /></div>}
      <div className={!signup && footer && !["pending", "rejected"].includes(step) ? "relative" : ""}><div ref={scroll} className={!signup && footer && !["pending", "rejected"].includes(step) ? `${step === "upload" ? "h-[620px]" : "h-[621px]"} overflow-y-auto pb-[90px] [scrollbar-width:none]` : signup && step === "company" ? "min-h-[452px]" : ""}>
      <OnboardingTitle>{title}</OnboardingTitle><div className={`mt-6 ${signup && step === "join" && employee ? "max-h-[689px] overflow-y-auto [scrollbar-width:none]" : ""}`}>{content}</div>
      </div>{!signup && footer && !["pending", "rejected"].includes(step) && <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[90px] bg-[linear-gradient(to_bottom,transparent_0%,white_75.556%)]" />}</div>
      {footer && <div className={`${signup && step === "pending" ? "grid grid-cols-2" : "flex"} gap-2 [&>*]:min-w-0 [&>*]:flex-1 ${signup || ["pending", "rejected"].includes(step) ? "mt-[30px]" : ""}`}>{footer}</div>}
    </section></div>}
    {fileErrorDialog}
    {toast && <FigmaToast>{toast}</FigmaToast>}
  </div></>;
}
