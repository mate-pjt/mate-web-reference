"use client";

import { useEffect, useRef, useState } from "react";
import { FigmaToast } from "@/components/ui/figma-page";
import { ReferenceDialog } from "@/components/ui/reference-dialog";
import { ActionButton } from "@/components/ui/reference-controls";
import { RegistrationUpload } from "@/features/reference-preview/figma-company-steps";
import { OnboardingButton } from "@/features/reference-preview/figma-onboarding-ui";
import { CompanyOnboardingApiError } from "@/data/company-onboarding/client";
import { formatCompanyDocumentSize } from "./company-document-presentation";

export const documentReplacedMessage = "서류가 업데이트되었어요!";

export function useDocumentReplacementToast() {
  const [notice, setNotice] = useState(0);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(0), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  function setUploaded(verified: boolean) {
    setNotice(previous => verified ? previous + 1 : 0);
  }
  return [notice > 0, setUploaded] as const;
}

export function DocumentReplacementToast() {
  return (
    <FigmaToast className="-ml-[0.5px] h-auto! min-h-14 w-[253px] max-w-[calc(100vw-32px)] bg-[#212529]! py-2.5">
      <span className="min-w-0 flex-1 text-center leading-[25px]">{documentReplacedMessage}</span>
    </FigmaToast>
  );
}

export function ReplaceConfirmation({ verified, onClose, onConfirm }: {
  verified: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return <ReferenceDialog variant="notice" footerGap={48} panelClassName="rounded-[20px]! [&>div:last-child]:gap-2!"
    title={verified ? "이미 인증이 완료된 서류예요.\n새로운 서류로 변경할까요?" : "새로운 서류로 변경할까요?"}
    onClose={onClose} footer={<>
      <OnboardingButton secondary onClick={onClose}>유지하기</OnboardingButton>
      <OnboardingButton onClick={onConfirm}>다시 업로드하기</OnboardingButton>
    </>} />;
}

export function DocumentUploadDialog({ onClose, onUpload, onRestart, fromList }: {
  fromList: boolean;
  onRestart?: () => Promise<void>;
  onClose: () => void;
  onUpload: (file: File) => Promise<void>;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [invalidFile, setInvalidFile] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);

  function select(next: File) {
    if (lock.current) return;
    if (!["application/pdf", "image/png", "image/jpeg"].includes(next.type)
      || next.size > 10 * 1024 * 1024 || next.size === 0) {
      setFile(null);
      setInvalidFile(true);
      return;
    }
    setFile(next);
    setError("");
  }

  async function upload() {
    if (!file || lock.current || onRestart) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await onUpload(file);
    } catch (cause) {
      setError(cause instanceof CompanyOnboardingApiError && cause.code === "COMPANY_DOCUMENT_UPLOAD_FAILED"
        ? "파일을 업로드하지 못했어요. 같은 파일로 다시 시도해 주세요."
        : cause instanceof Error ? cause.message : "업로드하지 못했어요. 다시 시도해 주세요.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  if (invalidFile) return <ReferenceDialog variant="notice" icon="warning" title="올릴 수 없는 파일이에요!" onClose={() => setInvalidFile(false)}
    footer={<><OnboardingButton secondary onClick={onClose}>닫기</OnboardingButton><OnboardingButton onClick={() => setInvalidFile(false)}>다시 업로드하기</OnboardingButton></>}>
    사업자등록증명서 파일을 PDF나 이미지(JPG, PNG)로<br />변환해서 10MB 이하로 올려주세요!
  </ReferenceDialog>;

  return <ReferenceDialog title="" variant="form" wide panelClassName="rounded-[20px]!" onClose={() => { if (!lock.current) onClose(); }}
    footer={<><OnboardingButton secondary disabled={busy} onClick={onClose}>닫기</OnboardingButton><OnboardingButton disabled={!file || busy || Boolean(onRestart)} onClick={() => void upload()}>{busy ? "업로드 중…" : "업로드하기"}</OnboardingButton></>}>
    <RegistrationUpload dialog replacementFrom={fromList ? "list" : "detail"} filename={file?.name ?? ""} fileSize={file ? formatCompanyDocumentSize(file.size).replace(" ", "") : ""} disabled={busy}
      onFile={select} onRemove={() => { setFile(null); setError(""); }} />
    {onRestart && <ActionButton className="mt-4" disabled={busy} tone="secondary" onClick={async () => {
      if (lock.current) return;
      lock.current = true;
      setBusy(true);
      try {
        await onRestart();
        setError("최신 문서 상태를 확인했어요. 선택한 파일로 업로드하기를 다시 눌러 주세요.");
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "문서 상태를 확인하지 못했어요.");
      } finally { lock.current = false; setBusy(false); }
    }}>상태 확인 후 새 업로드 시작</ActionButton>}
    {error && <p role="alert" className="mt-4 text-danger">{error}</p>}
  </ReferenceDialog>;
}
