"use client";
import Image from "@/components/ui/figma-image";
import { AddIcon, MinusIcon, LeftArrowIcon, RightArrowIcon } from "@/components/icons";
import Link from "@/components/ui/fixture-link";
import { useEffect, useRef, useState } from "react";
import { DocumentHistory } from "@/features/company-documents/document-history";
import { DocumentReplacementToast, documentReplacedMessage, ReplaceConfirmation } from "@/features/company-documents/document-upload-dialog";
import { FilePreview } from "@/components/ui/file-preview";
import { revokedMessage } from "@/features/company-documents/document-deletion";
import { DocumentDeletionDialog, DocumentDeletionToast } from "@/features/company-documents/document-deletion-feedback";
import { ReferenceDialog } from "@/components/ui/reference-dialog";
import { FigmaToast } from "@/components/ui/figma-page";
import { OnboardingButton, CompanySummary, BackButton } from "./figma-onboarding-ui";
import { FigmaPerformance, previewSummary, applyPreviewPerformance } from "./figma-performance";
import { useReferencePreview } from "./preview-provider";
import { RegistrationUpload } from "./figma-company-steps";
import { CompanyRegistrationOptions } from "@/features/company-onboarding/company-registration-options";
import type { CompanyRegistrationSelection } from "@/data/company-onboarding/api-types";
import { previewDocumentOptions } from "./figma-registration-options";

type DocumentModal = "upload" | "replace" | "error" | "load-error" | "loading" | "company" | "performance" | "manual" | "final" | "delete" | "complete" | null;
function initialModal(id: string): DocumentModal {
  if (id === "3135:75587") return "complete";
  if (["3135:75651", "3135:75691", "3135:75938", "3135:76219"].includes(id)) return "upload";
  if (["3135:75757", "3135:76061"].includes(id)) return "replace";
  if (id === "3135:75671") return "error";
  if (id === "3135:79553") return "load-error";
  if (["3135:75963", "3135:75711", "3135:82426"].includes(id)) return "loading";
  if (["3135:75991", "3135:82974"].includes(id)) return "company";
  if (["3135:78459", "3135:80670", "4052:70146", "4052:67406"].includes(id)) return "performance";
  if (["4052:69367", "4052:69649", "4052:69881", "3135:81589", "3135:82035", "4052:67081"].includes(id)) return "manual";
  if (id === "3135:79000") return "final";
  if (id === "3135:76377") return "delete";
  return null;
}
export function FigmaDocuments({ frameId = "3135:75734" }: { frameId?: string }) {
  const { setProfile } = useReferencePreview();
  const [performance, setPerformance] = useState(() => previewSummary(frameId));
  const [exists, setExists] = useState(!["3135:75612", "3135:80545", "3135:75651", "3135:75671", "3135:75691", "3135:79553", "3135:75711"].includes(frameId));
  const [detail, setDetail] = useState(["3135:75782", "3135:83161", "3135:76061", "3135:76219", "3135:82426", "3135:76377"].includes(frameId));
  const initial = initialModal(frameId);
  // 예전 사원 시안 번호를 실적 입력 단계에서 재사용하면 직급과 금액을 미리 선택하지 않는다.
  const preset = previewDocumentOptions(initial === null || initial === "final" ? frameId : undefined);
  const [modal, setModal] = useState<DocumentModal>(initial ?? (preset.step ? "final" : null));
  const [replacing, setReplacing] = useState(["3135:75757", "3135:76061", "3135:75938", "3135:76219", "3135:75963", "3135:82426", "3135:82974"].includes(frameId));
  const [filename, setFilename] = useState(frameId === "3135:75691" ? "사업자등록증_파인엠이에스_2024.pdf" : frameId === "3135:75711" ? "사업자등록증명서_파인엠이에스_2024.pdf" : "");
  const [savedName, setSavedName] = useState("사업자등록증명서_파인엠이에스_2024.pdf");
  const [url, setUrl] = useState("");
  const [toast, setToast] = useState(frameId === "3135:80545" ? revokedMessage : ["3135:83161", "3135:83447"].includes(frameId) ? documentReplacedMessage : "");
  const [options, setOptions] = useState(preset.draft);
  const [optionsStep, setOptionsStep] = useState(preset.step);
  const [zoom, setZoom] = useState(100);
  const pendingFile = useRef<File | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 5000); return () => clearTimeout(t); }, [toast]);
  function saveFile() {
    if (!filename) return;
    setSavedName(filename);
    if (pendingFile.current) setUrl(URL.createObjectURL(pendingFile.current));
    pendingFile.current = null;
  }
  function load() {
    setModal("loading");
    timer.current = setTimeout(() => setModal("company"), 1200);
  }
  function confirmCompany() {
    if (!replacing) { setModal("performance"); return; }
    saveFile();
    setToast(documentReplacedMessage);
    setModal(null);
  }
  function download() {
    const link = document.createElement("a");
    link.href = url || "/fixtures/company-certificate/download";
    link.download = savedName;
    link.referrerPolicy = "no-referrer";
    document.body.appendChild(link);
    try { link.click(); } finally { link.remove(); }
  }
  const close = () => { pendingFile.current = null; setModal(null); };
  function finishRegistration(selection: CompanyRegistrationSelection) {
    setProfile(current => applyPreviewPerformance({ ...current,
      basic: { ...current.basic, verificationStatus: "VERIFIED" },
      preference: selection.preferredBidNoticeAmountRange,
    }, performance));
    setExists(true);
    saveFile();
    setModal("complete");
  }
  return <div data-figma-screen={frameId} className={`min-h-[calc(100dvh-56px)] bg-grayscale-50 text-grayscale-900 [--grayscale-900:#343a40] [--grayscale-800:#495057] px-5 pb-[86px] pt-[30px] ${detail ? "min-h-[1388px]" : ""}`}><div className="mx-auto max-w-[1100px]">
    <nav aria-label="현재 위치" className="mb-4 flex h-[22px] items-center gap-1 text-base font-medium leading-[22px]"><Link href="/preview/my" className="text-grayscale-600">마이페이지</Link><RightArrowIcon className="size-4 text-grayscale-600" /><button onClick={() => setDetail(false)} className={detail ? "text-grayscale-600" : "font-bold text-grayscale-800"}>{frameId === "3135:75587" ? "나의서류함" : "서류함"}</button>{detail && <><RightArrowIcon className="size-4 text-grayscale-600" /><span className="font-bold text-grayscale-800">사업자등록증명서</span></>}</nav>
    {!detail ? <section className="rounded-[20px] bg-white p-6 shadow-[0_0_24px_#f1f3f5]"><h1 className="text-lg font-bold leading-[25px]">{frameId === "3135:75587" ? "나의 서류함" : "서류함"}</h1><div className={`mt-6 flex items-center gap-2 rounded-xl px-6 ${exists ? "min-h-[86px] flex-wrap bg-primary-50 py-5" : "h-[70px] bg-grayscale-50"}`}>{exists ? <><Image unoptimized loading="eager" src="/icon/24dp/check_circle.svg" width={20} height={20} alt="" /><span className="text-base font-semibold text-grayscale-800">사업자등록증명서</span><span className="ml-2 text-sm font-medium text-primary-400">2026.04.06 등록</span><div className="ml-auto flex flex-wrap gap-2"><SmallButton onClick={() => setDetail(true)}>미리보기</SmallButton><SmallButton primary onClick={() => { setReplacing(true); setModal("replace"); }}>다시 업로드</SmallButton></div></> : <button className="flex w-full items-center gap-2 text-base font-semibold text-grayscale-800" onClick={() => { setReplacing(false); setFilename(""); setModal("upload"); }}><AddIcon className="size-5 shrink-0" />사업자등록증명서</button>}</div></section> : <>
      <section className="relative rounded-[20px] bg-white p-6 shadow-[0_0_24px_#f1f3f5]"><span className="inline-flex h-7 items-center rounded-md bg-[#eeffeb] px-2 text-sm font-semibold text-[#24c304]">인증</span><h1 className={`${modal === "replace" || modal === "upload" || modal === "loading" || modal === "delete" ? "mt-[14px]" : "mt-4"} max-w-[770px] text-[26px] font-bold leading-9 text-grayscale-900`}>{savedName}</h1><p className="mt-2 text-base font-medium leading-[22px] text-grayscale-600">회사 정보와 실적 조회에 필요한 사업자등록증명 서류</p><div className="absolute right-6 top-6 flex gap-2"><SmallButton gray onClick={() => setModal("delete")}>지우기</SmallButton><SmallButton blue onClick={download}>다운로드</SmallButton><SmallButton primary onClick={() => { setReplacing(true); setModal("replace"); }}>다시 업로드</SmallButton></div><dl className="mt-6 grid grid-cols-4 gap-2">{[["업로드일", "2024.03.15"], ["최종수정", frameId === "3135:76219" ? "2024년 3월 20일" : "2024.03.20"], ["파일크기", "2.4 MB"], ["업로드한 사람", "파인엠이에스"]].map(([label, value]) => <div key={label} className="rounded-xl bg-grayscale-50 p-4"><dt className="text-sm font-medium leading-5 text-grayscale-600">{label}</dt><dd className="mt-5 text-base font-semibold leading-[22px]">{value}</dd></div>)}</dl></section>
      <div className="mt-4 grid gap-4 lg:grid-cols-[720px_1fr]"><section className="min-w-0 rounded-[20px] bg-white p-6 shadow-[0_0_24px_#f1f3f5]"><div className="flex h-9 items-center justify-between"><h2 className="text-lg font-bold leading-[25px]">미리보기</h2><div className="flex items-center gap-2"><button aria-label="문서 확대" onClick={() => setZoom(v => Math.min(150, v + 25))} className="grid size-8 place-items-center text-grayscale-600"><AddIcon className="size-5" /></button><button aria-label="문서 축소" onClick={() => setZoom(v => Math.max(50, v - 25))} className="grid size-8 place-items-center text-grayscale-600"><MinusIcon className="size-5" /></button><span className="w-[60.085px] text-center text-sm font-medium">{zoom}%</span></div></div><div className="mt-6 h-[773px] overflow-auto rounded-2xl bg-grayscale-50 px-9 py-12">{url ? <FilePreview url={url} title={savedName} className="h-[690px]" /> : <div aria-label="기획 화면의 예시 사업자등록증명서" className="mx-auto h-[677px] w-[600px] max-w-full origin-top rounded bg-white px-12 pt-12 text-[#212529] shadow-[0_2px_8px_#00000026]" style={{ transform: `scale(${zoom / 100})` }}><h3 className="text-center text-2xl font-bold leading-9">사업자등록증명서</h3><p className="mt-2 text-center text-sm leading-[21px] text-grayscale-600">Business Registration Certificate</p><dl className="mt-[18px]">{[["상호명", "(주)파인엠이에스"], ["대표자", "김철수"], ["사업자등록번호", "305-81-78663"], ["개업일자", "2000년 2월 1일"], ["사업장소재지", "대전광역시 대덕구 대화로20 제8상가"]].map(([label, value]) => <div key={label} className="grid h-[50px] grid-cols-[140px_1fr] items-center border-b border-grayscale-200 text-sm leading-[21px]"><dt className="text-grayscale-600">{label}</dt><dd>{value}</dd></div>)}</dl><p className="mt-[30px] border-t border-grayscale-200 pt-6 text-center text-xs text-grayscale-600">국세청장 [직인]</p></div>}</div><div className="mt-6 flex h-9 items-center justify-center gap-1.5 text-sm font-semibold text-grayscale-600"><button aria-label="이전 문서 페이지" className="grid size-[30px] place-items-center" disabled><LeftArrowIcon className="size-5" /></button><span className="grid size-[30px] place-items-center rounded-full bg-grayscale-50 text-grayscale-800">1</span><button aria-label="다음 문서 페이지" className="grid size-[30px] place-items-center" disabled><RightArrowIcon className="size-5" /></button></div></section><aside className="flex flex-col gap-4"><section className="rounded-[20px] bg-white p-6 shadow-[0_0_24px_#f1f3f5]"><h2 className="text-lg font-bold leading-[25px]">서류정보</h2><dl className="mt-6 space-y-4">{[["파일형식", "PDF 문서"], ["페이지수", "1 페이지"], ["유효기간", "무기한"]].map(([label, value]) => <div key={label}><dt className="text-sm font-medium leading-5 text-grayscale-600">{label}</dt><dd className="mt-1 text-base font-semibold leading-[22px]">{value}</dd></div>)}</dl></section><DocumentHistory versions={[{ id: "current", label: "v0 (현재)", date: "2024.03.20" }]} registration={{ label: "4주 전" }} /></aside></div>
    </>}
    {modal === "upload" && <ReferenceDialog title="" variant="form" wide panelClassName={replacing ? "rounded-[20px]!" : ""} onClose={close} footer={<><OnboardingButton secondary onClick={close}>닫기</OnboardingButton><OnboardingButton disabled={!filename} onClick={load}>업로드하기</OnboardingButton></>}><RegistrationUpload dialog replacementFrom={replacing ? (detail ? "detail" : "list") : undefined} filename={filename} onRemove={() => { pendingFile.current = null; setFilename(""); }} onFile={f => { if (!["application/pdf", "image/jpeg", "image/png"].includes(f.type) || f.size > 10 * 1024 * 1024) { setModal("error"); return; } pendingFile.current = f; setFilename(f.name); }} /></ReferenceDialog>}
    {modal === "loading" && <div role="status" className="fixed inset-0 z-[70] grid place-items-center bg-black/30 text-white"><div className={`text-center ${replacing && !detail ? "translate-y-2" : ""}`}><Image unoptimized loading="eager" src="/icon/figma/search-company.png" width={replacing && !detail ? 80 : 120} height={replacing && !detail ? 80 : 120} alt="" className="mx-auto" /><p className={`mt-4 text-xl font-bold leading-7 ${replacing && !detail ? "w-[286px] text-center" : ""}`}>{(!replacing || detail) ? "사업자등록증명서 텍스트 스캔 중..." : "파인엠이에스 회사 정보 확인 중..."}</p></div></div>}
    {modal === "replace" && <ReplaceConfirmation verified onClose={close} onConfirm={() => { setToast(""); setFilename(""); setModal("upload"); }} />}
    {(modal === "error" || modal === "load-error") && <ReferenceDialog variant="notice" icon="warning" title={modal === "error" ? "올릴 수 없는 파일 형식이에요!" : "파일의 정보를 불러오지 못했어요!"} onClose={close} footer={<><OnboardingButton secondary onClick={close}>닫기</OnboardingButton><OnboardingButton onClick={() => { setFilename(""); setModal("upload"); }}>다시 업로드하기</OnboardingButton></>}>{modal === "load-error" ? <>서류 확인이 어려워 정보를 불러오지 못했어요.<br />정확한 사업자등록증명서 파일을 다시 첨부해주세요.</> : <>사업자등록증명서 파일을 PDF나 이미지(JPG, PNG)로<br />변환해서 다시 올려주세요!</>}</ReferenceDialog>}
    {modal === "delete" && <DocumentDeletionDialog verificationEvidence onClose={close} onRemove={() => {
      setExists(false);
      setDetail(false);
      setProfile(current => ({ ...current, basic: { ...current.basic, verificationStatus: "UNVERIFIED" } }));
      close();
      setToast(revokedMessage);
    }} />}
    {modal === "complete" && <ReferenceDialog variant="notice" icon="check_circle" title="회사 등록이 완료되었어요!" titleClassName="text-2xl! leading-[34px]!" onClose={close} footer={<OnboardingButton onClick={close}>확인</OnboardingButton>}>서류 첨부와 함께 회사 등록이<br />한 번에 완료되었어요.</ReferenceDialog>}
    {modal === "company" && <ReferenceDialog variant="flow" title={"(주)파인엠이에스\n회사가 맞나요?"} leading={<BackButton onClick={() => setModal("upload")} />} panelClassName="pr-6! [--grayscale-900:#343a40] [&>button]:sr-only [&>button:focus-visible]:not-sr-only" titleClassName="-mt-0.5" footerGap={128} onClose={close} footer={<><OnboardingButton secondary onClick={() => setModal("upload")}>다시 업로드하기</OnboardingButton><OnboardingButton onClick={confirmCompany}>다음</OnboardingButton></>}><CompanySummary /></ReferenceDialog>}
    {(modal === "performance" || modal === "manual") && <ReferenceDialog variant="flow" title="실적 정보" titleClassName="sr-only" onClose={close}
      panelClassName="[&>button]:hidden [&>div]:mt-0!">
      <div data-company-entry="documents">
        <FigmaPerformance frameId={frameId} manual={modal === "manual"} draft={performance}
          onBack={() => setModal(modal === "manual" ? "performance" : "company")}
          onEdit={() => setModal("manual")} onSave={draft => { setPerformance(draft); setModal("performance"); }}
          onNext={() => setModal("final")} onRetry={() => setModal("upload")} />
      </div>
    </ReferenceDialog>}
    {modal === "final" && <ReferenceDialog variant="flow" title="직급과 희망 입찰공고 금액" titleClassName="sr-only" onClose={close}
      panelClassName="pr-6! [&>button]:hidden [&>div]:mt-0!">
      <div data-company-entry="documents">
        <CompanyRegistrationOptions draft={options} onDraftChange={setOptions} initialStep={optionsStep}
          hasManualPerformance={Boolean(performance) || preset.manual}
          onBack={step => { setOptionsStep(step); setModal("performance"); }} onSubmit={finishRegistration} submitting={false} />
      </div>
    </ReferenceDialog>}
    {toast === documentReplacedMessage ? <DocumentReplacementToast /> : toast === revokedMessage ? <DocumentDeletionToast message={toast} /> : toast && <FigmaToast>{toast}</FigmaToast>}
  </div></div>;
}
function SmallButton({ primary, blue, gray = false, children, onClick }: { primary?: boolean; blue?: boolean; gray?: boolean; children: React.ReactNode; onClick: () => void }) { return <button className={`h-[38px] rounded-lg px-4 text-base font-semibold leading-[22px] ${primary ? "bg-primary-400 text-white" : blue ? "bg-primary-50 text-primary-400" : `text-grayscale-800 ${gray ? "bg-grayscale-50" : "bg-white ring-1 ring-inset ring-grayscale-200"}`}`} onClick={onClick}>{children}</button>; }
