"use client";
import { useRef, useState } from "react";
import { useRouter } from "@/lib/fixture-aware-router";
import { fixtureFileUnavailable, isFixtureFileAllowed } from "@/data/reference-preview/fixture-files";
import { OnboardingButton } from "@/features/reference-preview/figma-onboarding-ui";
import { ReferenceDialog } from "@/components/ui/reference-dialog";
import { ReplacementReview } from "./replacement-review";
import { DocumentUploadDialog } from "./document-upload-dialog";
import { useCompanyTeamSession } from "@/features/team-preview/company-team-access";
import { deleteCompanyDocument, issueCompanyDocumentDownloadTicket } from "@/data/company-documents/client";
import { sha256Hex } from "@/data/company-onboarding/client";
import { executeReplacementUpload, restartReplacementAttempt, type ReplacementAttempt } from "@/data/company-documents/replacement-upload";
type Action = "replace" | "delete" | null
  | { step: "upload"; current: string; reviewed?: boolean }
  | { step: "review"; current: string; candidate: string; dismissed?: boolean };

export function DocumentActions({ documentId, versionId, replacesVersionId, filename, initialReplace = false, verified = false, replaceOnly = false, refreshing = false, onChanged }: { documentId: string; versionId: string; replacesVersionId: string; filename?: string; initialReplace?: boolean; verified?: boolean; replaceOnly?: boolean; refreshing?: boolean; onChanged: (verified: boolean) => void | Promise<void> }) {
  const router = useRouter();
  const { accessToken } = useCompanyTeamSession();
  const [modal, setModal] = useState<Action>(initialReplace ? "replace" : null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [restartRequired, setRestartRequired] = useState(false);
  const uploadAttempt = useRef<ReplacementAttempt | null>(null);
  const uploadLock = useRef(false);
  const active = modal && typeof modal === "object" ? modal : null;

  async function finish(verified: boolean) {
    setModal(null);
    setBusy(true);
    try {
      await onChanged(verified);
    } finally {
      setBusy(false);
    }
  }

  async function replace(file: File) {
    if (active?.step !== "upload") return;
    if (uploadLock.current) throw new Error("업로드가 진행 중이에요.");
    uploadLock.current = true;
    try {
      const metadata = { replacesVersionId: active.current, originalFilename: file.name, contentType: file.type, sizeBytes: file.size, sha256: await sha256Hex(file) };
      if (!uploadAttempt.current || JSON.stringify(uploadAttempt.current.metadata) !== JSON.stringify(metadata)) uploadAttempt.current = { key: crypto.randomUUID(), metadata };
      const candidate = await executeReplacementUpload(accessToken, documentId, file, uploadAttempt.current);
      uploadAttempt.current = null;
      setModal({ step: "review", current: active.current, candidate });
    } catch (cause) { if (uploadAttempt.current?.expired) { setRestartRequired(true); throw new Error("업로드 세션이 만료됐어요. 아래에서 상태를 확인하고 새 업로드를 시작해 주세요."); } throw cause; } finally { uploadLock.current = false; }
  }
  const buttonClass = "h-9 rounded-lg px-4 text-base font-semibold leading-[22px] disabled:opacity-50";
  const replaceClass = `${buttonClass} bg-primary-400 text-white`;
  return <>
    <div className="flex flex-wrap gap-2">
      {!replaceOnly && <button className={`${buttonClass} border border-grayscale-200 bg-grayscale-50 text-grayscale-800`} disabled={busy} onClick={() => { setError(""); setModal("delete"); }}>지우기</button>}
      {!replaceOnly && <button className={`${buttonClass} bg-primary-50 text-primary-400`} disabled={busy} onClick={async () => {
        setBusy(true); setError("");
        try {
          const ticket = await issueCompanyDocumentDownloadTicket(accessToken, documentId, versionId);
          if (!isFixtureFileAllowed(ticket.url)) throw new Error(fixtureFileUnavailable);
          // Cross-origin storage URLs use the ticket's attachment disposition.
          const link = document.createElement("a");
          link.href = ticket.url;
          link.download = filename ?? "회사-서류.pdf";
          link.referrerPolicy = "no-referrer";
          document.body.appendChild(link);
          try { link.click(); } finally { link.remove(); }
        }
        catch { setError("다운로드 링크를 만들지 못했어요."); }
        finally { setBusy(false); }
      }}>다운로드</button>}
      {!(active?.step === "review" && active.dismissed) && <button className={replaceClass} disabled={busy || refreshing || active?.step === "review"} onClick={() => { setError(""); setModal("replace"); }}>다시 업로드</button>}
    </div>
    {error && modal !== "delete" ? <p role="alert" className="mt-3 text-sm text-danger">{error}</p> : null}
    {modal === "replace" && <ReferenceDialog variant="notice" title={verified ? "이미 인증이 완료된 서류예요.\n새로운 서류로 변경할까요?" : "새로운 서류로 변경할까요?"} onClose={() => setModal(null)}
      footer={<><OnboardingButton secondary onClick={() => setModal(null)}>유지하기</OnboardingButton><OnboardingButton onClick={() => setModal({ step: "upload", current: replacesVersionId })}>다시 업로드하기</OnboardingButton></>} />}
    {active?.step === "upload" && <DocumentUploadDialog onRestart={restartRequired ? async () => { if (!uploadAttempt.current) return; uploadAttempt.current = await restartReplacementAttempt(accessToken, documentId, uploadAttempt.current); setRestartRequired(false); } : undefined} onClose={() => active.reviewed === undefined ? setModal(null) : finish(active.reviewed)} onUpload={replace} />}
    {active?.step === "review" && <ReplacementReview
      documentId={documentId}
      versionId={active.candidate}
      fromList={replaceOnly}
      dismissed={active.dismissed}
      onDismiss={() => setModal({ ...active, dismissed: true })}
      actionClass={replaceClass}
      onFinish={finish}
      onReupload={current => setModal({ step: "upload", current: current ?? active.current, reviewed: current !== undefined })}
    />}
    {modal === "delete" && <ReferenceDialog variant="notice" icon="warning" title="올리신 서류를 지울까요?" onClose={() => { if (!busy) setModal(null); }}
      footer={<><OnboardingButton secondary disabled={busy} onClick={async () => {
        setBusy(true); setError("");
        try { await deleteCompanyDocument(accessToken, documentId); router.replace("/my/documents?deleted=1"); }
        catch { setError("서류를 삭제하지 못했어요. 권한과 문서 상태를 확인해 주세요."); setBusy(false); }
      }}>{busy ? "지우는 중…" : "지우기"}</OnboardingButton><OnboardingButton disabled={busy} onClick={() => setModal(null)}>유지하기</OnboardingButton></>}>
      서류를 지워도 입력한 정보는 유지돼요.<br />삭제한 서류는 서류함에서 볼 수 없어요.
      {error && <p className="mt-3 text-danger" role="alert">{error}</p>}
    </ReferenceDialog>}
  </>;
}
