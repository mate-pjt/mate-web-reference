"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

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
  companyDocumentTypeLabel,
  formatCompanyDocumentDateTime,
  formatCompanyDocumentSize,
} from "./company-document-presentation";
import { VersionRole } from "./company-document-box";

type LoadStatus = "loading" | "ready" | "forbidden" | "not-found" | "error";

export function CompanyDocumentDetail({ documentId }: { readonly documentId: string }) {
  const { accessToken } = useCompanyTeamSession();
  const [document, setDocument] = useState<CompanyDocumentProcessingResponse | null>(null);
  const [versions, setVersions] = useState<readonly CompanyDocumentVersionResponse[]>([]);
  const [status, setStatus] = useState<LoadStatus>("loading");
  const [openingVersionId, setOpeningVersionId] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setStatus("loading");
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

  async function openOriginal(versionId: string) {
    if (openingVersionId) return;
    const previewWindow = window.open("about:blank", "_blank");
    if (previewWindow) {
      previewWindow.opener = null;
      previewWindow.document.title = "원본을 불러오고 있어요";
    }
    setOpeningVersionId(versionId);
    setPreviewError(null);
    try {
      const ticket = await issueCompanyDocumentPreviewTicket(accessToken, documentId, versionId);
      if (previewWindow) previewWindow.location.replace(ticket.url);
      else window.location.assign(ticket.url);
    } catch (cause) {
      previewWindow?.close();
      setPreviewError(
        cause instanceof CompanyDocumentsApiError && cause.status === 403
          ? "이 문서 원본을 볼 권한이 없어요."
          : "원본 보기 링크를 만들지 못했어요. 잠시 후 다시 시도해 주세요.",
      );
    } finally {
      setOpeningVersionId(null);
    }
  }

  if (status === "loading") return <StatePanel label="문서 상세와 버전 이력을 불러오고 있어요." loading />;
  if (status === "forbidden") return <StatePanel label="이 회사 문서를 볼 권한이 없어요." />;
  if (status === "not-found") return <StatePanel label="문서를 찾을 수 없어요." />;
  if (status === "error") {
    return <StatePanel label="문서 정보를 불러오지 못했어요."><Button onClick={() => void load()} size="sm">다시 불러오기</Button></StatePanel>;
  }
  if (!document) return <StatePanel label="문서를 찾을 수 없어요." />;

  return (
    <div className="w-full">
      <Link className="type-body-7 text-grayscale-500 hover:text-grayscale-800" href="/my/documents">← 회사 서류함</Link>
      <div className="mt-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="type-caption-1 text-primary-400">{companyDocumentTypeLabel(document.documentType)}</p>
          <h1 className="mt-3 type-heading-5 text-grayscale-900">{document.filename ?? "회사 문서"}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className={`inline-flex rounded-full px-2.5 py-1 type-caption-2 ${companyDocumentStatusClass(document.status)}`}>
              {companyDocumentStatusLabel(document.status)}
            </span>
            <VersionRole current={document.current} />
            <span className="type-caption-3 text-grayscale-500">표시 버전 {document.versionNumber}</span>
          </div>
        </div>
        <Button
          disabled={openingVersionId !== null}
          onClick={() => void openOriginal(document.versionId)}
          size="sm"
          variant="secondary"
        >
          {openingVersionId === document.versionId ? "원본 여는 중" : "표시 버전 원본 보기"}
        </Button>
      </div>

      {previewError ? <p aria-live="polite" className="mt-5 rounded-lg bg-danger-surface px-4 py-3 type-body-8 text-danger">{previewError}</p> : null}

      <section className="mt-8 rounded-2xl border border-grayscale-100 bg-white p-8">
        <h2 className="type-heading-9 text-grayscale-900">문서 상세</h2>
        <div className="mt-6 grid gap-x-12 gap-y-6 md:grid-cols-2">
          <Information label="문서 종류" value={companyDocumentTypeLabel(document.documentType)} />
          <Information label="파일 형식" value={document.contentType ?? "미제공"} />
          <Information label="파일 크기" value={formatCompanyDocumentSize(document.sizeBytes)} />
          <Information label="페이지 수" value={document.pageCount === null ? "확인 전" : `${document.pageCount}페이지`} />
          <Information label="업로더" value={document.uploaderDisplayName ?? "알 수 없음"} />
          <Information label="업로드 시각" value={formatCompanyDocumentDateTime(document.uploadedAt)} />
          <Information label="변경 시각" value={formatCompanyDocumentDateTime(document.modifiedAt ?? document.updatedAt)} />
          <Information label="유효 기간" value={validityLabel(document.validFrom, document.validUntil)} />
        </div>
      </section>

      <section className="mt-8">
        <div className="mb-4 flex items-end justify-between gap-4">
          <div>
            <h2 className="type-heading-9 text-grayscale-900">버전 이력</h2>
            <p className="mt-2 type-body-8 text-grayscale-500">각 버전의 상태를 확인하고 해당 원본을 열 수 있습니다.</p>
          </div>
          <span className="type-caption-2 text-grayscale-500">{versions.length}개 버전</span>
        </div>
        {versions.length === 0 ? (
          <StatePanel label="표시할 버전 이력이 없어요." />
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-grayscale-100 bg-white">
            <table className="w-full min-w-[900px] table-fixed text-left">
              <thead className="bg-grayscale-50 text-grayscale-500">
                <tr className="type-caption-1">
                  <th className="w-[230px] px-5 py-4">버전·파일</th>
                  <th className="w-[135px] px-4 py-4">상태</th>
                  <th className="w-[150px] px-4 py-4">파일 정보</th>
                  <th className="w-[125px] px-4 py-4">업로더</th>
                  <th className="w-[180px] px-4 py-4">변경 시각</th>
                  <th className="w-[105px] px-4 py-4"><span className="sr-only">원본 보기</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-grayscale-100">
                {versions.map((version) => (
                  <tr className="align-top type-body-8 text-grayscale-700" key={version.versionId}>
                    <td className="px-5 py-5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="type-body-6 text-grayscale-900">버전 {version.versionNumber}</span>
                        <HistoryVersionRole current={version.current} status={version.status} />
                      </div>
                      <p className="mt-1 truncate type-caption-3 text-grayscale-500" title={version.filename}>{version.filename}</p>
                    </td>
                    <td className="px-4 py-5">
                      <span className={`inline-flex rounded-full px-2.5 py-1 type-caption-2 ${companyDocumentStatusClass(version.status)}`}>
                        {companyDocumentStatusLabel(version.status)}
                      </span>
                    </td>
                    <td className="px-4 py-5">
                      <p>{formatCompanyDocumentSize(version.sizeBytes)}</p>
                      <p className="mt-1 type-caption-3 text-grayscale-500">{version.pageCount === null ? "페이지 확인 전" : `${version.pageCount}페이지`}</p>
                    </td>
                    <td className="px-4 py-5">{version.uploaderDisplayName ?? "알 수 없음"}</td>
                    <td className="px-4 py-5">{formatCompanyDocumentDateTime(version.modifiedAt)}</td>
                    <td className="px-4 py-5 text-right">
                      <Button
                        disabled={openingVersionId !== null}
                        onClick={() => void openOriginal(version.versionId)}
                        size="xs"
                        variant="tertiary"
                      >
                        {openingVersionId === version.versionId ? "여는 중" : "원본 보기"}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function Information({ label, value }: { readonly label: string; readonly value: string }) {
  return <div><p className="type-caption-1 text-grayscale-400">{label}</p><p className="mt-2 type-body-6 text-grayscale-800">{value}</p></div>;
}

function validityLabel(validFrom: string | null, validUntil: string | null): string {
  if (!validFrom && !validUntil) return "미제공";
  return `${validFrom ?? "시작일 미제공"} ~ ${validUntil ?? "종료일 미제공"}`;
}

function HistoryVersionRole({
  current,
  status,
}: Pick<CompanyDocumentVersionResponse, "current" | "status">) {
  if (current) return <VersionRole current />;
  if (status !== "REPLACED") return <VersionRole current={false} />;
  return <span className="inline-flex rounded-full bg-grayscale-100 px-2.5 py-1 type-caption-2 text-grayscale-600">이전 버전</span>;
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
