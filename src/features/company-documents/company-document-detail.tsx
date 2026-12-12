"use client";

import { FigmaToast } from "@/components/ui/figma-page";
import { FilePreview } from "@/components/ui/file-preview";
import { ResetIcon } from "@/components/icons";
import { retryCompanyDocumentOcr, retryBusinessRegistrationVerification } from "@/data/company-onboarding/client";
import { ActionButton } from "@/components/ui/reference-controls";
import { DocumentActions } from "./document-actions";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import type {
  CompanyDocumentProcessingResponse,
  CompanyDocumentVersionResponse,
} from "@/data/company-documents/api-types";
import {
  CompanyDocumentsApiError,
  getCompanyDocument,
  getCompanyDocumentVersions,
  issueCompanyDocumentPreviewTicket,
} from "@/data/company-documents/client";
import { useCompanyTeamSession } from "@/features/team-preview/company-team-access";

import {
  companyDocumentStatusClass,
  companyDocumentStatusLabel,
  formatCompanyDocumentDateTime,
  formatCompanyDocumentListDate,
  formatCompanyDocumentSize,
} from "./company-document-presentation";

type LoadStatus = "loading" | "ready" | "forbidden" | "not-found" | "error";

export function CompanyDocumentDetail({ documentId, initialReplace = false }: { readonly documentId: string; readonly initialReplace?: boolean }) {
  const { accessToken } = useCompanyTeamSession();
  const [document, setDocument] = useState<CompanyDocumentProcessingResponse | null>(null);
  const [versions, setVersions] = useState<readonly CompanyDocumentVersionResponse[]>([]);
  const [status, setStatus] = useState<LoadStatus>("loading");
  const [openingVersionId, setOpeningVersionId] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ scope: string; url: string } | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [processingError, setProcessingError] = useState("");
  const [uploaded, setUploaded] = useState(false);
  const retryIntent = useRef<{ versionId: string; status: string; key: string } | null>(null);
  const retryLock = useRef(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const previewScope = `${documentId}:${document?.versionId ?? ""}`;
  const previewUrl = preview?.scope === previewScope ? preview.url : null;

  const load = useCallback(async () => {
    setStatus(current => current === "ready" ? current : "loading");
    try {
      const [nextDocument, nextVersions] = await Promise.all([
        getCompanyDocument(accessToken, documentId),
        getCompanyDocumentVersions(accessToken, documentId),
      ]);
      setDocument(nextDocument);
      setVersions(nextVersions);
      setStatus("ready");
    } catch (cause) {
      setDocument(null);
      setVersions([]);
      setStatus(documentLoadErrorStatus(cause));
    }
  }, [accessToken, documentId]);

  useEffect(() => {
    if (!document?.versionId) return;
    let active = true;
    const scope = `${documentId}:${document.versionId}`;
    void issueCompanyDocumentPreviewTicket(accessToken, documentId, document.versionId)
      .then(ticket => { if (active) { setPreview({ scope, url: ticket.url }); setPreviewError(null); } })
      .catch(() => { if (active) setPreviewError("서류 미리보기를 열지 못했어요. 원본 보기 버튼으로 다시 시도해 주세요."); });
    return () => { active = false; };
  }, [accessToken, documentId, document?.versionId]);

  useEffect(() => {
    let active = true;
    void Promise.all([
      getCompanyDocument(accessToken, documentId),
      getCompanyDocumentVersions(accessToken, documentId),
    ]).then(([nextDocument, nextVersions]) => {
      if (!active) return;
      setDocument(nextDocument);
      setVersions(nextVersions);
      setStatus("ready");
    }).catch((cause: unknown) => {
      if (!active) return;
      setDocument(null);
      setVersions([]);
      setStatus(documentLoadErrorStatus(cause));
    });
    return () => {
      active = false;
    };
  }, [accessToken, documentId]);

  const processing = document && ["OCR_PENDING", "OCR_PROCESSING", "OCR_RETRY_WAIT", "OCR_SUCCEEDED", "VERIFICATION_PENDING"].includes(document.status);
  useEffect(() => {
    if (!processing) return;
    let active = true;
    const timer = setTimeout(() => {
      void Promise.all([getCompanyDocument(accessToken, documentId), getCompanyDocumentVersions(accessToken, documentId)]).then(([next, history]) => { if (active) { setDocument(next); setVersions(history); setProcessingError(""); } }).catch(() => { if (active) setProcessingError("처리 상태를 확인하지 못했어요. 상태 새로고침을 눌러 주세요."); });
    }, 3000);
    return () => { active = false; clearTimeout(timer); };
  }, [accessToken, documentId, document?.updatedAt, document?.status, processing, document]);
  async function retryProcessing() {
    if (!document?.canRetry || retryLock.current) return;
    if (document.status !== "OCR_FAILED" && document.status !== "VERIFICATION_FAILED") return;
    if (document.retryExpiresAt && Date.parse(document.retryExpiresAt) <= Date.now()) { setProcessingError("재시도 기한이 지났어요. 새 서류 교체가 가능한지 최신 상태를 확인해 주세요."); return; }
    if (retryIntent.current?.versionId !== document.versionId || retryIntent.current.status !== document.status) retryIntent.current = { versionId: document.versionId, status: document.status, key: crypto.randomUUID() };
    retryLock.current = true; setRetrying(true); setProcessingError("");
    try {
      const action = document.status === "OCR_FAILED" ? retryCompanyDocumentOcr : retryBusinessRegistrationVerification;
      await action(accessToken, retryIntent.current.key, documentId, document.versionId);
      retryIntent.current = null; await load();
    } catch { setProcessingError("재시도 결과를 확인하지 못했어요. 같은 요청으로 재시도하거나 상태를 새로 확인해 주세요."); }
    finally { retryLock.current = false; setRetrying(false); }
  }

  async function openOriginal(versionId: string) {
    if (openingVersionId) return;
    const scope = previewScope;
    setOpeningVersionId(versionId);
    setPreviewError(null);
    try {
      const ticket = await issueCompanyDocumentPreviewTicket(accessToken, documentId, versionId);
      setPreview({ scope, url: ticket.url });
    } catch (cause) {
      setPreviewError(
        cause instanceof CompanyDocumentsApiError && cause.status === 403
          ? "이 문서 원본을 볼 권한이 없어요."
          : "원본 보기 링크를 만들지 못했어요. 잠시 후 다시 시도해 주세요.",
      );
    } finally {
      setOpeningVersionId(null);
    }
  }

  if (status === "loading" || (document && document.documentId !== documentId)) return <StatePanel label="문서 상세와 버전 이력을 불러오고 있어요." loading />;
  if (status === "forbidden") return <StatePanel label="이 회사 문서를 볼 권한이 없어요." />;
  if (status === "not-found") return <StatePanel label="문서를 찾을 수 없어요." />;
  if (status === "error") {
    return <StatePanel label="문서 정보를 불러오지 못했어요."><Button onClick={() => void load()} size="sm">다시 불러오기</Button></StatePanel>;
  }
  if (!document) return <StatePanel label="문서를 찾을 수 없어요." />;

  return <div className="w-full">
    {uploaded && <FigmaToast>서류가 업데이트 되었어요!</FigmaToast>}
    <section className="rounded-[20px] bg-white p-6">
      <div className="flex flex-wrap items-start justify-between gap-4"><div><span className={`inline-flex h-7 items-center rounded-md px-2 text-sm font-semibold leading-5 ${companyDocumentStatusClass(document.status)}`}>{document.status === "VERIFIED" ? "인증" : companyDocumentStatusLabel(document.status)}</span><h1 className="mt-[14px] break-words text-[26px] font-bold leading-9 text-grayscale-900">{document.filename ?? "회사 문서"}</h1><p className="mt-2 text-base font-medium leading-[22px] text-grayscale-600">회사 정보와 실적 조회에 필요한 사업자등록증명 서류</p></div><DocumentActions key={documentId} verificationEvidence={document.verificationEvidence} documentId={documentId} versionId={document.versionId} filename={document.filename ?? undefined} replacesVersionId={versions.find(v => v.current)?.versionId ?? document.versionId} initialReplace={initialReplace} verified={document.status === "VERIFIED"} onChanged={() => { setUploaded(true); void load(); }} /></div>
      <dl className="mt-6 grid grid-cols-2 gap-2 lg:grid-cols-4">{[["업로드일", formatCompanyDocumentListDate(document.uploadedAt)], ["최종수정", formatCompanyDocumentListDate(document.modifiedAt ?? document.updatedAt)], ["파일크기", formatCompanyDocumentSize(document.sizeBytes)], ["업로드한 사람", document.uploaderDisplayName ?? "알 수 없음"]].map(([label, value]) => <div key={label} className="rounded-xl bg-grayscale-50 p-4"><dt className="text-sm font-medium leading-5 text-grayscale-600">{label}</dt><dd className="mt-5 text-base font-semibold leading-[22px]">{value}</dd></div>)}</dl>
    </section>
    {previewError && <p aria-live="polite" className="mt-4 rounded-lg bg-danger-surface px-4 py-3 text-sm text-danger">{previewError}</p>}
    <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,720fr)_minmax(280px,364fr)]">
      <section className="min-h-[944px] min-w-0 rounded-[20px] bg-white p-6">{previewUrl ? <FilePreview title="회사 서류 미리보기" url={previewUrl} className="h-[773px]" variant="company-document" /> : <><h2 className="flex h-9 items-center text-lg font-bold leading-[25px]">미리보기</h2><div className="mt-6 flex h-[773px] items-center justify-center rounded-2xl bg-grayscale-50 p-8 text-center text-sm text-grayscale-500">{previewError ? "다운로드하여 서류를 확인하거나 상태 새로고침으로 다시 시도해 주세요." : "서류 미리보기를 준비하고 있어요."}</div></>}</section>
      <aside className="space-y-4">
        <section className="rounded-[20px] bg-white p-6">
          <div className="mb-6 flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold leading-[25px]">서류정보</h2>
            {document.status !== "VERIFIED" && <button type="button" aria-label="상태 새로고침" title="상태 새로고침" disabled={retrying} onClick={() => void load()} className="flex size-6 items-center justify-center rounded text-grayscale-500 hover:bg-grayscale-50 hover:text-primary-400 disabled:opacity-40">
              <ResetIcon aria-hidden className="size-4" />
            </button>}
          </div>
          <dl className="space-y-4"><Information label="파일형식" value={document.contentType === "application/pdf" ? "PDF 문서" : document.contentType ?? "미제공"} /><Information label="페이지수" value={document.pageCount === null ? "확인 전" : `${document.pageCount} 페이지`} /><Information label="유효기간" value={validityLabel(document.validFrom, document.validUntil)} /></dl>
          {(document.canRetry && ["OCR_FAILED", "VERIFICATION_FAILED"].includes(document.status) || processing || processingError) && <div className="mt-4 space-y-3 border-t border-grayscale-100 pt-4 text-sm">
            {document.canRetry && ["OCR_FAILED", "VERIFICATION_FAILED"].includes(document.status) && <ActionButton disabled={retrying} onClick={() => void retryProcessing()}>{retrying ? "재시도 요청 중…" : document.status === "OCR_FAILED" ? "문서 인식 재시도" : "사업자 검증 재시도"}</ActionButton>}
            {processing && <p role="status">문서를 처리하고 있어요. 상태를 자동으로 확인합니다.</p>}
            {processingError && <p role="alert">{processingError}</p>}
          </div>}
        </section>
        <section className="min-h-[324px] rounded-[20px] bg-white p-6"><h2 className="mb-6 text-lg font-bold leading-[25px]">버전기록</h2>{versions.length ? <ol className="space-y-4">{versions.map(version => <li key={version.versionId} className="relative pl-[22px] before:absolute before:left-1 before:top-2 before:size-1.5 before:rounded-full before:bg-primary-400"><button type="button" disabled={openingVersionId !== null} onClick={() => void openOriginal(version.versionId)} title={`${version.filename} · ${version.uploaderDisplayName ?? "업로더 미제공"}`} className="text-left text-base font-semibold leading-[22px] text-grayscale-900">v{version.versionNumber} {version.current ? "(현재)" : `· ${companyDocumentStatusLabel(version.status)}`}</button><p className="mt-1 text-sm font-medium leading-5 text-grayscale-600">{version.current ? formatCompanyDocumentListDate(version.modifiedAt) : formatCompanyDocumentDateTime(version.modifiedAt)}</p></li>)}</ol> : <p className="text-sm text-grayscale-500">표시할 버전 이력이 없어요.</p>}</section>
        <section className="min-h-[321px] rounded-[20px] bg-white p-6"><h2 className="mb-6 text-lg font-bold leading-[25px]">최근활동</h2><p className="text-sm text-grayscale-500">최근활동 기록은 아직 제공되지 않아요.</p></section>
      </aside>
    </div>
  </div>;
}
function Information({ label, value }: { readonly label: string; readonly value: string }) { return <div><dt className="text-sm font-medium leading-5 text-grayscale-600">{label}</dt><dd className="mt-1 text-base font-semibold leading-[22px]">{value}</dd></div>; }

function validityLabel(validFrom: string | null, validUntil: string | null): string {
  if (!validFrom && !validUntil) return "미제공";
  return `${validFrom ?? "시작일 미제공"} ~ ${validUntil ?? "종료일 미제공"}`;
}

function documentLoadErrorStatus(cause: unknown): LoadStatus {
  if (cause instanceof CompanyDocumentsApiError && cause.status === 403) return "forbidden";
  if (cause instanceof CompanyDocumentsApiError && cause.status === 404) return "not-found";
  return "error";
}

function StatePanel({
  children,
  label,
  loading = false,
}: {
  readonly children?: React.ReactNode;
  readonly label: string;
  readonly loading?: boolean;
}) {
  return (
    <div className="rounded-xl bg-grayscale-50 px-6 py-12 text-center">
      {loading ? <span aria-hidden className="mx-auto mb-4 block size-8 animate-spin rounded-full border-4 border-primary-200 border-t-primary-400" /> : null}
      <p className="type-body-8 text-grayscale-600">{label}</p>
      {children ? <div className="mt-5">{children}</div> : null}
    </div>
  );
}
