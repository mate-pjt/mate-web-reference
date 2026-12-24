"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "@/lib/fixture-aware-router";
import { fixtureFileUnavailable, isFixtureFileAllowed } from "@/data/reference-preview/fixture-files";
import { ReplacementReview } from "./replacement-review";
import { DocumentUploadDialog, ReplaceConfirmation } from "./document-upload-dialog";
import { useCompanyTeamSession } from "@/features/team-preview/company-team-access";
import { DocumentDeletionDialog } from "./document-deletion-feedback";
import { rememberDeletion } from "./document-deletion";
import { CompanyDocumentsApiError, deleteCompanyDocument, issueCompanyDocumentDownloadTicket } from "@/data/company-documents/client";
import { sha256Hex } from "@/data/company-onboarding/client";
import { companyDocumentFilename } from "@/data/company-onboarding/document-upload-execution";
import { executeReplacementUpload, restartReplacementAttempt, type ReplacementAttempt } from "@/data/company-documents/replacement-upload";
type Action = "replace" | "delete" | null
  | { step: "upload"; current: string; reviewed?: boolean }
  | { step: "review"; current: string; candidate: string; dismissed?: boolean };

export function DocumentActions({ documentId, versionId, replacesVersionId, filename, initialReplace = false, verified = false, verificationEvidence = false, replaceOnly = false, refreshing = false, onChanged }: { documentId: string; versionId: string; replacesVersionId: string; filename?: string; initialReplace?: boolean; verified?: boolean; verificationEvidence?: boolean; replaceOnly?: boolean; refreshing?: boolean; onChanged: (verified: boolean) => void | Promise<void> }) {
  const router = useRouter();
  const { accessToken, accountId, companyId } = useCompanyTeamSession();
  const [modal, setModal] = useState<Action>(initialReplace ? "replace" : null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [restartRequired, setRestartRequired] = useState(false);
  const uploadAttempt = useRef<ReplacementAttempt | null>(null);
  const uploadLock = useRef(false);
  const deletion = useRef<symbol | null>(null);
  useEffect(() => () => { deletion.current = null; }, []);

  function closeDelete() {
    if (deletion.current) return;
    setModal(null);
    setError("");
  }

  async function remove() {
    if (deletion.current) return;
    const attempt = Symbol();
    deletion.current = attempt;
    setBusy(true);
    setError("");
    try {
      const result = await deleteCompanyDocument(accessToken, documentId);
      if (deletion.current !== attempt) return;
      rememberDeletion(accountId, companyId, result.verificationRevoked === true);
      router.replace("/my/documents");
    } catch (cause) {
      if (deletion.current !== attempt) return;
      deletion.current = null;
      setError(deletionError(cause));
      setBusy(false);
    }
  }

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
      const metadata = { replacesVersionId: active.current, originalFilename: companyDocumentFilename(file), contentType: file.type, sizeBytes: file.size, sha256: await sha256Hex(file) };
      if (!uploadAttempt.current || JSON.stringify(uploadAttempt.current.metadata) !== JSON.stringify(metadata)) uploadAttempt.current = { key: crypto.randomUUID(), metadata };
      const candidate = await executeReplacementUpload(accessToken, documentId, file, uploadAttempt.current);
      uploadAttempt.current = null;
      setModal({ step: "review", current: active.current, candidate });
    } catch (cause) { if (uploadAttempt.current?.expired) { setRestartRequired(true); throw new Error("업로드 세션이 만료됐어요. 아래에서 상태를 확인하고 새 업로드를 시작해 주세요."); } throw cause; } finally { uploadLock.current = false; }
  }
  const buttonClass = "h-[38px] rounded-lg px-4 text-base font-semibold leading-[22px] disabled:opacity-50";
  const replaceClass = `${buttonClass} bg-primary-400 text-white`;
  return <>
    <div className="flex flex-wrap gap-2">
      {!replaceOnly && <button className={`${buttonClass} bg-grayscale-50 text-grayscale-700`} disabled={busy} onClick={() => { setError(""); setModal("delete"); }}>지우기</button>}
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
    {modal === "replace" && <ReplaceConfirmation verified={verified} onClose={() => setModal(null)}
      onConfirm={() => setModal({ step: "upload", current: replacesVersionId })} />}
    {active?.step === "upload" && <DocumentUploadDialog fromList={replaceOnly} onRestart={restartRequired ? async () => { if (!uploadAttempt.current) return; uploadAttempt.current = await restartReplacementAttempt(accessToken, documentId, uploadAttempt.current); setRestartRequired(false); } : undefined} onClose={() => active.reviewed === undefined ? setModal(null) : finish(active.reviewed)} onUpload={replace} />}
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
    {modal === "delete" && <DocumentDeletionDialog
      verificationEvidence={verificationEvidence}
      busy={busy}
      error={error}
      onClose={closeDelete}
      onRemove={remove}
    />}
  </>;
}

function deletionError(cause: unknown) {
  if (cause instanceof CompanyDocumentsApiError) {
    if (cause.status === 409 && cause.code === "COMPANY_MERGE_COMPANY_CHANGE_LOCKED") {
      return "회사 통합 검토 중에는 서류를 지울 수 없어요. 검토가 끝난 후 다시 시도해 주세요.";
    }
    if (cause.status === 409 && cause.code === "C007") {
      return "사업자등록번호나 인증 정보가 다른 회사와 충돌해요. 회사 정보를 확인해 주세요.";
    }
    if (cause.status === 403) return "서류를 지울 권한이 없어요.";
    if (cause.status === 404) return "서류를 찾을 수 없어요. 서류함을 다시 확인해 주세요.";
  }
  return "서류 삭제 결과를 확인하지 못했어요. 서류함을 확인한 후 다시 시도해 주세요.";
}
