"use client";
import Image from "@/components/ui/figma-image";
import { CloseIcon } from "@/components/icons";
import Link from "@/components/ui/fixture-link";
import { useEffect, useRef, useState, type ReactNode, type CSSProperties } from "react";
import { MyPageShell } from "@/components/my-page-shell";
import { SearchInput } from "@/components/ui/input";
import { DateField } from "@/components/ui/date-field";
import { CheckboxSquare } from "@/components/ui/checkbox";
import { ReferenceDialog } from "@/components/ui/reference-dialog";
import { FigmaToast } from "@/components/ui/figma-page";
import { onboardingState, type OnboardingStep } from "@/data/reference-preview/figma-onboarding";
import { OnboardingButton, OnboardingTitle, BackButton, onboardingInput, ChoiceTiles, CompanySummary, InfoGrid, OnboardingHint } from "./figma-onboarding-ui";
import { RegistrationUpload, RegistrationPerformance, RegistrationManual, RegistrationFinal } from "./figma-company-steps";
import { FigmaBidList } from "./figma-bid-list";
import { useReferencePreview } from "./preview-provider";
import { FigmaMembership } from "./figma-membership";

const cancellation = "성공적으로  소속 신청을 취소했어요!";
const submitted = "관리자에게 소속 신청을 보냈어요!";

export function FigmaOnboarding({ frameId = "3162:51271", signup: signupOverride }: { frameId?: string; signup?: boolean }) {
  const initial = onboardingState(frameId);
  const signup = signupOverride ?? initial.signup;
  const [step, setStep] = useState<OnboardingStep>(initial.step);
  const [selected, setSelected] = useState(initial.selectedChoice);
  const [employee, setEmployee] = useState(initial.employee);
  const [membership, setMembership] = useState(initial.membership ?? "empty");
  const [position, setPosition] = useState(initial.positionEmpty ? "" : "사원");
  const [manualError, setManualError] = useState(initial.manualError);
  const [amount, setAmount] = useState(initial.manualMissing ? "" : signup ? "3470000000" : "120000000");
  const [certifications, setCertifications] = useState([false, false, false, false]);
  const [manual, setManual] = useState(initial.step === "manual");
  const [preference, setPreference] = useState(1);
  const [number, setNumber] = useState(initial.numberFilled || initial.numberResult ? initial.numberError ? "305-81-786" : "305-81-78663" : "");
  const [numberResult, setNumberResult] = useState(initial.numberResult);
  const [numberError, setNumberError] = useState(initial.numberError);
  const [file, setFile] = useState(initial.attached ? "사업자등록증명서_파인엠이에스_2024.pdf" : "");
  const [fileError, setFileError] = useState(initial.fileError);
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
  const go = (next: OnboardingStep) => {
    setSelected(-1);
    if (next === "membership") setMembership(step === "company" ? "confirm" : "empty");
    setStep(next);
  };
  const finish = () => {
    setProfile(current => ({ ...current, preference: (["BELOW_100_MILLION", "FROM_100_MILLION_TO_500_MILLION", "FROM_500_MILLION_TO_1_BILLION", "FROM_1_BILLION_TO_5_BILLION", "AT_LEAST_5_BILLION", "ANY"] as const)[preference],
      capabilities: manual && current.capabilities ? { ...current.capabilities, industries: current.capabilities.industries.map(i => ({ ...i, assessments: i.assessments.map(a => a.assessmentId === current.capabilities?.representativeAssessmentId ? { ...a, amountKrw: Number(amount), representativeLicense: certifications[0] } : a) })) } : current.capabilities,
      certifications: manual && current.certifications ? { items: current.certifications.items.map(c => ({ ...c, status: certifications[c.type === "WOMEN_OWNED" ? 1 : c.type === "DISABLED_OWNED" ? 2 : 3] ? "YES" : "NO" })) } : current.certifications }));
    go("complete");
  };
  const back = () => { const previous: Partial<Record<OnboardingStep, OnboardingStep>> = { signup: "login", start: signup ? "signup" : "empty", method: "start", upload: "method", number: "method", company: file ? "upload" : "number", performance: "company", manual: "performance", final: "performance", invitation: "signup" }; go(previous[step] ?? "start"); };
  if (step === "bids") return <><FigmaBidList frameId="3140:121033" /><FigmaToast icon="figma/confetti-toast" bottom={44}>반가워요! 꼭 필요한 맞춤공고만 모아서 준비했어요.</FigmaToast></>;
  const centered = ["empty", "complete", "loading", "login", "wrong-account", "accepted"].includes(step);
  const showSidebar = !signup && step === "empty";
  const noBack = centered;
  const membershipToast = toast === submitted || toast === cancellation;
  let title: ReactNode = null, content: ReactNode = null, footer: ReactNode = null;
  if (step === "login") content = <div className="w-[420px] max-w-full text-center"><h1 className="mb-6 text-[32px] font-bold leading-[45px]">로그인</h1><div className="rounded-[20px] bg-white p-6 shadow-[inset_0_0_0_1px_var(--color-grayscale-200)]"><button type="button" onClick={() => go("signup")} className="flex h-14 w-full items-center justify-center gap-2.5 rounded-xl border border-grayscale-200 text-base font-bold leading-[22px] text-grayscale-800"><Image unoptimized loading="eager" src="/icon/figma/social-google.png" width={20} height={20} alt="" />Google로 로그인</button><button type="button" onClick={() => go("signup")} className="mt-[10px] flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-[#03c75a] pr-[13px] text-base font-bold leading-[22px] text-white"><Image unoptimized loading="eager" src="/icon/figma/social-naver.png" width={18} height={18} alt="" />네이버 로그인</button><p className="mt-[30px] text-sm font-medium leading-5 text-grayscale-600">간편하게 로그인하고 바로 시작해보세요!</p></div></div>;
  if (step === "signup") {
    title = <>소셜 계정으로<br />메이트를 시작해볼까요?</>;
    content = <div className="space-y-4 text-grayscale-800"><label className="block text-base font-medium leading-[22px]">가입 이메일<input disabled value="finemes09@gmail.com" className={`${onboardingInput} mt-2`} /></label><label className="block text-base font-medium leading-[22px]">이름<span className="text-primary-400">*</span><span className="relative mt-2 block"><input className={onboardingInput} value={name} onChange={e => setName(e.target.value)} /><button aria-label="이름 지우기" className="absolute right-3 top-3.5 size-5" onClick={() => setName("")}><Image unoptimized loading="eager" src="/icon/24dp/close_circle.svg" width={20} height={20} alt="" /></button></span></label><label className="block text-base font-medium leading-[22px]">생년월일(선택)<DateField label="생년월일" value={birthday} onChange={setBirthday} max="2026-10-19" placeholder="생년월일을 선택해주세요." className={`${onboardingInput} mt-2`} /></label><div><label className="block text-base font-medium leading-[22px]">휴대폰번호(선택)<input className={`${onboardingInput} mt-2`} value={phone} onChange={e => setPhone(e.target.value)} inputMode="tel" placeholder="휴대폰번호를 입력해주세요." /></label><p className="mt-2 text-sm font-medium leading-5 text-grayscale-500">본인 확인용이 아니니 편하게 적어주세요!</p></div><div className="!mt-[30px] bg-grayscale-50 p-6"><label className="flex h-6 cursor-pointer items-center gap-2 text-base font-bold leading-[22px] text-grayscale-800"><CheckboxSquare ariaLabel="필수 약관에 모두 동의" checked={agreements.every(Boolean)} onCheckedChange={checked => setAgreements([checked, checked])} />필수 약관에 모두 동의</label><div className="mb-4 mt-5 h-px bg-grayscale-200" /><div className="space-y-4">{["[필수] 개인정보처리방침", "[필수] 서비스 이용약관"].map((label, i) => <label key={label} className="flex h-6 cursor-pointer items-center gap-2 text-sm font-medium leading-5 text-grayscale-600"><CheckboxSquare ariaLabel={label} checked={agreements[i]} onCheckedChange={checked => setAgreements(values => values.map((v, j) => i === j ? checked : v))} /><span className="underline">{label}</span></label>)}</div></div></div>;
    footer = <OnboardingButton disabled={!name.trim() || !agreements.every(Boolean)} onClick={() => go(frameId === "3141:56088" ? "invitation" : "start")}>메이트 시작하기</OnboardingButton>;
  }
  if (step === "empty") content = <div className="w-[369px] max-w-full text-center"><Image unoptimized loading="eager" src="/icon/figma/search-company.png" width={80} height={80} alt="" className="mx-auto" /><h1 className="mt-4 text-xl font-bold leading-7">우리 회사에 딱 맞는 입찰공고,<br />놓치지 않도록 챙겨드릴게요!</h1><p className="mt-2 text-base font-medium leading-[22px] text-grayscale-600">회사 등록부터 소속 신청까지<br />바로 시작해 보세요.</p><button onClick={() => go("start")} className="mt-[50px] h-12 rounded-xl bg-primary-400 px-[18px] text-base font-semibold text-white">우리 회사 찾기</button></div>;
  if (step === "start" || step === "method") {
    title = step === "start" ? <>반가워요, 김용찬님!<br />메이트를 어떻게 시작할까요?</> : <>우리 회사를<br />어떤 방법으로 등록할까요?</>;
    const choices = step === "start" ? [{ icon: "company", title: "우리 회사 등록하기", description: "우리 회사를 등록하고\n메이트 서비스를 사용해요!", recommend: true }, { icon: "search_color", title: "기존 회사 찾기", description: "이미 메이트에 등록된 회사를\n찾고 소속 신청해요." }, ...(signup ? [{ icon: "mate", title: "메이트 시작하기", description: "회사 정보 입력 없이 바로\n입찰공고를 둘러볼 수 있어요!" }] : [])] : [{ icon: "figma/documents", title: "사업자등록증명서로 등록하기", description: "사업자등록증명을 확인하고\n인증 회사로 등록해요!", recommend: true }, { icon: "figma/company-number", title: "사업자등록번호로 조회하기", description: frameId === "3140:123776" ? "회사정보를 먼저 확인한 뒤,\n미인증 회사로 등록해요!" : "회사 정보를 먼저 확인한 뒤,\n미인증 회사로 등록해요!" }];
    content = <ChoiceTiles signup={signup} choices={choices} selected={selected} onChoose={i => { setSelected(i); go(step === "start" ? i === 0 ? "method" : i === 1 ? "membership" : "bids" : i === 0 ? "upload" : "number"); }} />;
  }
  if (step === "upload") { title = <>사업자등록증명서 한 장만 올리면<br />회사 정보와 실적까지 한 번에 채워줘요!</>; content = <RegistrationUpload wideFilename={signup} filename={file} onRemove={() => setFile("")} onFile={f => { if (!["application/pdf", "image/jpeg", "image/png"].includes(f.type) || f.size > 10 * 1024 * 1024) setFileError(true); else setFile(f.name); }} />; footer = <OnboardingButton disabled={!file} onClick={() => { go("loading"); setTimeout(() => go("company"), 1200); }}>정보 불러오기</OnboardingButton>; }
  if (step === "loading") content = <div className="-translate-y-5 text-center"><Image unoptimized loading="eager" src="/icon/figma/search-company.png" width={80} height={80} alt="" className="mx-auto" /><h1 className="mt-4 text-xl font-bold leading-7">{initial.loadingSecond ? "파인엠이에스 회사 정보 확인 중..." : "사업자등록증명서 텍스트 스캔 중..."}</h1></div>;
  if (step === "number") {
    title = signup ? <>우리 회사를<br />사업자등록번호로 조회 해볼까요?</> : <>반가워요 사장님!<br />사업자등록번호로 우리 회사를 찾아보세요.</>;
    content = <><form className="flex gap-2" onSubmit={e => { e.preventDefault(); if (number.replace(/\D/g, "").length !== 10) setNumberError(true); else { setNumberResult(true); go("company"); } }}><SearchInput aria-label="사업자등록번호" inputMode="numeric" showSearchIcon={false} variant="default" value={number} onValueChange={value => { setNumber(value.replace(/[^\d-]/g, "").slice(0, 12)); setNumberError(false); }} className={`h-12! min-w-0 flex-1 bg-white! [&_input]:text-base [&_input]:font-medium [&_input]:leading-[22px] ${frameId === "3141:52809" ? "[&_input]:text-grayscale-900" : "[&_input]:text-grayscale-800"}`} placeholder={frameId === "3141:52692" ? "사업자등록번호를 10자리를 입력해주세요." : "사업자등록번호 10자리를 입력해주세요."} /><button type="submit" disabled={!number} className="h-12 w-[106px] shrink-0 rounded-xl bg-primary-400 text-base font-semibold leading-[22px] text-white disabled:bg-[#adcdfb]">조회하기</button></form>{numberError && <p className="mt-2 pl-2 text-sm font-normal text-[#e65555]">{frameId === "3141:52809" ? "올바른 사업자등록번호 10자리를 입력해 주세요!" : "올바른 사업자등록번호 10자리를 입력해주세요!"}</p>}{initial.lookupFailed ? <div className="mt-4 flex items-center gap-4 rounded-2xl bg-grayscale-50 p-6"><Image unoptimized loading="eager" src="/icon/24dp/warning.svg" width={48} height={48} alt="" /><div><strong className="text-lg leading-[25px] text-grayscale-800">회사를 찾을 수 없어요!</strong><p className="mt-1 text-base font-medium leading-[22px] text-grayscale-600">번호가 틀렸거나 신규 사업자라면 검색되지 않을 수 있어요.</p></div></div> : <div className="mt-4 rounded-2xl bg-grayscale-50 p-6"><p className="text-sm font-medium leading-5 text-grayscale-600">예시 사업자등록번호:</p><span className="mt-2 inline-block rounded-lg border border-grayscale-200 bg-white px-3 py-[5px] text-sm font-medium leading-5 text-grayscale-800">123-45-67890</span></div>}</>;
  }
  if (step === "company") {
    title = verified ? <>이미 등록된 회사예요!<br />소속 신청을 해볼까요?</> : <>(주)파인엠이에스<br />회사가 맞나요?</>;
    content = <>
      {numberResult && !signup && <form className="mb-4 flex gap-2" onSubmit={e => { e.preventDefault(); setNumberError(number.replace(/\D/g, "").length !== 10); }}><SearchInput aria-label="사업자등록번호" showSearchIcon={false} variant="default" className={`h-12! min-w-0 flex-1 bg-white! [&_input]:text-base [&_input]:font-medium [&_input]:leading-[22px] ${frameId === "3141:52809" ? "[&_input]:text-grayscale-900" : "[&_input]:text-grayscale-800"}`} value={number} onValueChange={setNumber} /><button className="h-12 w-[106px] shrink-0 rounded-xl bg-primary-400 text-base font-semibold leading-[22px] text-white">조회하기</button></form>}
      <CompanySummary />
      {verified && <div className="mt-2"><OnboardingHint blue icon="check_circle">{signup ? "서류 검증이 끝난 회사예요. 소속을 신청해 주세요." : "서류 검증이 완료된 회사로 소속 신청이 필요해요."}</OnboardingHint></div>}
    </>;
    footer = verified ? <><OnboardingButton secondary onClick={() => setToast("문의 내용을 확인할 수 있는 도움말로 이동해 주세요.")}>메이트 문의하기</OnboardingButton><OnboardingButton onClick={() => go("membership")}>소속 신청하기</OnboardingButton></> : <OnboardingButton onClick={() => go("performance")}>다음</OnboardingButton>;
  }
  if (step === "performance") { title = <>불러온 회사 정보와 실적이<br />모두 맞나요?</>; content = <RegistrationPerformance spacedLabels={frameId === "3141:52919"} assessmentNote="-" />; footer = <><OnboardingButton secondary onClick={() => { setManual(true); go("manual"); }}>직접 수정하기</OnboardingButton><OnboardingButton onClick={() => go("final")}>다음</OnboardingButton></>; }
  if (step === "manual") { title = <>{initial.manualLookupFailed ? "실적 정보를 불러오지 못했어요." : "실적 정보가 다른 부분이 있나요?"}<br />{frameId === "3162:51679" ? "최근 실적을 직접 입력해주세요!" : "최근 실적을 직접 입력해 주세요!"}</>; content = <RegistrationManual spacedHint={frameId === "3162:51679"} amount={amount} onAmount={value => { setAmount(value); setManualError(false); }} certifications={certifications} onCertification={(i, value) => setCertifications(v => v.map((c, j) => i === j ? value : c))} error={manualError} />; footer = <OnboardingButton disabled={!amount || !Number(amount) || manualError} onClick={() => go("final")}>다음</OnboardingButton>; }
  if (step === "final") { title = <>몇 가지만 확인할까요?<br />이제 마지막이에요!</>; content = <RegistrationFinal employee={employee} onEmployee={setEmployee} position={position} onPosition={setPosition} preference={preference} onPreference={setPreference} />; footer = <OnboardingButton disabled={employee && !position.trim()} onClick={finish}>{signup ? "메이트 시작하기" : "회사 등록하기"}</OnboardingButton>; }
  if (step === "complete") content = <div className="w-[460px] max-w-full -translate-y-7 text-center"><Image unoptimized loading="eager" src="/icon/24dp/check_circle.svg" width={80} height={80} alt="" className="mx-auto" /><h1 className="mt-6 text-2xl font-bold leading-[34px]">(주)파인엠이에스 사장님!<br />회사 등록을 성공적으로 완료했어요.</h1><Link href="/preview/my" className="mt-[50px] flex h-16 items-center justify-center rounded-2xl bg-primary-400 text-lg font-bold leading-[25px] text-white">마이페이지로 돌아가기</Link></div>;
  if (step === "wrong-account" || step === "accepted") { const accepted = step === "accepted"; content = <div className="w-[420px] max-w-full rounded-3xl bg-white p-6 text-center"><Image unoptimized loading="eager" src={`/icon/figma/${accepted ? "confetti" : "user-sad"}.png`} width={80} height={80} alt="" className="mx-auto" /><h1 className="mt-4 text-xl font-bold leading-7">{accepted ? <>(주)파인엠이에스 팀에<br />합류했어요!</> : "초대받은 Google 계정이 아니에요!"}</h1><p className="mt-2 text-base font-medium leading-[22px] text-grayscale-600">{accepted ? "새로운 팀에 오신 걸 환영해요!" : "초대받은 이메일 계정으로 다시 로그인해 주세요."}</p>{accepted ? <Link href="/preview/my/team" className="mt-[30px] flex h-16 items-center justify-center rounded-2xl bg-primary-400 text-lg font-bold leading-[25px] text-white">팀원 화면으로 이동하기</Link> : <OnboardingButton className="mt-[30px]" onClick={() => go("signup")}>다른 Google 계정으로 로그인</OnboardingButton>}</div>; }
  if (step === "invitation") { title = <>(주)파인엠이에스에서<br />보낸 초대가 도착했어요!</>; content = <div className="rounded-2xl bg-grayscale-50 p-4"><InfoGrid items={[["이름", "김인중"], ["직급", "사원"], ["역할", "뷰어"], ["만료", "2026.09.02"]]} /></div>; footer = <><OnboardingButton secondary onClick={() => go("start")}>초대 거절하기</OnboardingButton><OnboardingButton onClick={() => go("accepted")}>초대 수락하기</OnboardingButton></>; }
  const cardWidth = step === "start" && signup ? "max-w-[692px]" : "max-w-[640px]";
  return <div data-figma-screen={frameId} data-figma-onboarding={signup ? "auth" : "company"} className={`relative min-h-[calc(100dvh-56px)] ${signup ? "figma-auth-background" : "bg-white"}`} style={{ "--onboarding-title": signup ? "20px" : "24px", "--onboarding-leading": signup ? "28px" : "34px" } as CSSProperties}>
    {showSidebar && <div className="absolute inset-x-0 top-0"><MyPageShell preview current="company" visible={["company", "alerts", "settings"]}><span /></MyPageShell></div>}
    {step === "membership" ? <FigmaMembership frame={membership} my={!signup}
      onBack={() => go("start")} onRegister={() => go("method")}
      onSubmitted={() => { if (!signup) setToast(submitted); }}
      onBackToCompany={verified && membership === "confirm" ? () => go("company") : undefined}
      onCancel={() => { if (!signup) go("empty"); else setMembership("empty"); setToast(cancellation); }} /> : centered ? <div className="relative flex min-h-[calc(100dvh-56px)] items-center justify-center px-5 py-8">{content}</div> : <div className={signup ? "flex min-h-[calc(100dvh-56px)] items-center justify-center p-6" : "mx-auto w-full max-w-[594px] px-4 pb-10 pt-[142px] sm:px-0"}><section className={signup ? `relative w-full rounded-[20px] bg-white p-6 shadow-[inset_0_0_0_1px_var(--color-grayscale-200)] ${cardWidth} ${step === "signup" ? "min-h-[859px]" : ""} ${step !== "start" && step !== "company" ? "pr-[22px]" : ""}` : "w-full"}>
      {signup && step === "manual" && <button aria-label="실적 직접 입력 닫기" onClick={() => go("performance")} className="absolute right-6 top-6 size-6"><CloseIcon className="size-6" /></button>}
      {!noBack && <div className={signup ? "mb-6" : "h-[54px]"}><BackButton onClick={back} iconOffset={["3141:52750", "3141:52809", "3141:53001"].includes(frameId) ? -5 : 0} /></div>}
      <div className={!signup && footer ? "relative" : ""}><div ref={scroll} className={!signup && footer ? `${step === "upload" ? "h-[620px]" : "h-[621px]"} overflow-y-auto pb-[90px] [scrollbar-width:none]` : signup && step === "company" ? "min-h-[452px]" : ""}>
      <OnboardingTitle>{title}</OnboardingTitle><div className="mt-6">{content}</div>
      </div>{!signup && footer && <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[90px] bg-[linear-gradient(to_bottom,transparent_0%,white_75.556%)]" />}</div>
      {footer && <div className={`flex gap-2 [&>*]:min-w-0 [&>*]:flex-1 ${signup ? "mt-[30px]" : ""}`}>{footer}</div>}
    </section></div>}
    {fileError && <ReferenceDialog variant="notice" icon="warning" title="올릴 수 없는 파일 형식이에요!" onClose={() => setFileError(false)} footer={<OnboardingButton onClick={() => setFileError(false)}>확인</OnboardingButton>}>사업자등록증명서 파일을 PDF나 이미지(JPG, PNG)로<br />변환해서 다시 올려주세요!</ReferenceDialog>}
    {toast && <FigmaToast className={membershipToast ? "w-max max-w-[calc(100vw-2rem)] h-auto! min-h-14 py-2 break-keep whitespace-pre-wrap bg-[#212529]! [&>img]:shrink-0" : ""}>{toast}</FigmaToast>}
  </div>;
}
