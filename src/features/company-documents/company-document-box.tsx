"use client";

import { DocumentEntry } from "./document-entry";
import { DocumentEntrySuccess } from "./document-entry-dialog";
import { DocumentDeletionToast } from "./document-deletion-feedback";
import { takeDeletionNotice } from "./document-deletion";
import { DocumentGallery } from "./document-gallery";
import { DocumentReplacementToast, useDocumentReplacementToast } from "./document-upload-dialog";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import type {
  CompanyDocumentBoxPageResponse,
} from "@/data/company-documents/api-types";
import {
  CompanyDocumentsApiError,
  getCompanyDocumentBox,
} from "@/data/company-documents/client";
import { useCompanyTeamSession } from "@/features/team-preview/company-team-access";


const PAGE_SIZE = 20;

type LoadStatus = "loading" | "ready" | "forbidden" | "error";

export function CompanyDocumentBox() {
  const { accessToken, accountId, companyId, hasPermission } = useCompanyTeamSession();
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const message = takeDeletionNotice(accountId, companyId);
    if (message) queueMicrotask(() => setNotice(message));
  }, [accountId, companyId]);
  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(""), 5000);
    return () => window.clearTimeout(timeout);
  }, [notice]);
  const [entry, setEntry] = useState<"open" | "registered" | null>(null);
  const canUpload = hasPermission("COMPANY_VERIFICATION_DOCUMENT_MANAGE");
  const [page, setPage] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);
  const [refreshingIds, setRefreshingIds] = useState<string[]>([]);
  const [result, setResult] = useState<CompanyDocumentBoxPageResponse | null>(null);
  const [status, setStatus] = useState<LoadStatus>("loading");
  const [uploaded, setUploaded] = useDocumentReplacementToast();

  useEffect(() => {
    let active = true;
    void getCompanyDocumentBox(accessToken, companyId, page, PAGE_SIZE)
      .then((next) => {
        if (!active) return;
        setResult(next);
        setRefreshingIds([]);
        setStatus("ready");
      })
      .catch((cause: unknown) => {
        if (!active) return;
        if (cause instanceof CompanyDocumentsApiError && cause.status < 500) {
          setResult(null);
          setRefreshingIds([]);
        }
        setStatus(cause instanceof CompanyDocumentsApiError && cause.status === 403 ? "forbidden" : "error");
      });
    return () => {
      active = false;
    };
  }, [accessToken, companyId, page, reloadKey]);

  const refreshing = refreshingIds.length > 0;

  function reload(documentId?: string) {
    if (documentId) setRefreshingIds(ids => [...ids, documentId]);
    setStatus("loading");
    setReloadKey(current => current + 1);
  }

  return (
    <div className="w-full [--grayscale-900:#343a40] [--grayscale-800:#495057] rounded-[20px] bg-white p-6 shadow-[0_0_24px_#f1f3f5]">
      {notice && <DocumentDeletionToast message={notice} />}
      {uploaded && <DocumentReplacementToast />}
      <h1 className="mb-6 text-lg font-bold leading-[25px] text-grayscale-900">서류함</h1>
      {entry === "registered" && <DocumentEntrySuccess onClose={() => setEntry(null)} />}
      {entry === "open" && canUpload && <DocumentEntry onClose={action => {
        setEntry(action === "registered" ? "registered" : null);
        if (action !== "close") setStatus("loading");
        setReloadKey(current => current + 1);
      }} />}
      {status === "loading" && !refreshing ? <StatePanel label="회사 서류를 불러오고 있어요." loading /> : null}
      {status === "forbidden" ? (
        <StatePanel label="회사 서류를 관리할 권한이 없어요. 회사 관리자에게 권한을 요청해 주세요." />
      ) : null}
      {status === "error" ? (
        <StatePanel label="회사 서류를 불러오지 못했어요.">
          <Button onClick={() => reload()} size="sm">다시 불러오기</Button>
        </StatePanel>
      ) : null}
      {status === "ready" && result?.content.length === 0 ? (
        canUpload
          ? <DocumentGallery documents={[]} onUpload={() => setEntry("open")} />
          : <StatePanel label="서류를 등록하려면 회사 관리자에게 권한을 요청해 주세요." />
      ) : null}
      {(status === "ready" || refreshing) && result && result.content.length > 0 ? (
        <section aria-label="회사 서류 목록">
          <DocumentGallery documents={result.content} refreshingIds={refreshingIds} onChanged={(documentId, verified) => { setUploaded(verified); reload(documentId); }} />
          {result.totalPages > 1 ? (
            <div className="mt-8 flex justify-center">
              <Pagination
                ariaLabel="회사 서류 페이지"
                onPageChange={(nextPage) => {
                  setRefreshingIds([]);
                  setStatus("loading");
                  setPage(nextPage - 1);
                }}
                page={result.page + 1}
                totalPages={result.totalPages}
              />
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}

export function VersionRole({ current }: { readonly current: boolean }) {
  return current ? (
    <span className="inline-flex rounded-full bg-[#eaf8ed] px-2.5 py-1 type-caption-2 text-[#17803d]">현재 적용</span>
  ) : (
    <span className="inline-flex rounded-full bg-[#fff4e8] px-2.5 py-1 type-caption-2 text-[#b85c00]">교체 처리 중</span>
  );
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
