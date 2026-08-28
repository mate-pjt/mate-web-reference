"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import type {
  CompanyDocumentBoxItemResponse,
  CompanyDocumentBoxPageResponse,
} from "@/data/company-documents/api-types";
import {
  CompanyDocumentsApiError,
  getCompanyDocumentBox,
} from "@/data/company-documents/client";
import { useCompanyTeamSession } from "@/features/team-preview/company-team-access";

import {
  companyDocumentStatusClass,
  companyDocumentStatusLabel,
  companyDocumentTypeLabel,
  formatCompanyDocumentDateTime,
  formatCompanyDocumentSize,
} from "./company-document-presentation";

const PAGE_SIZE = 20;

type LoadStatus = "loading" | "ready" | "forbidden" | "error";

export function CompanyDocumentBox() {
  const { accessToken, companyId } = useCompanyTeamSession();
  const [page, setPage] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState<CompanyDocumentBoxPageResponse | null>(null);
  const [status, setStatus] = useState<LoadStatus>("loading");

  useEffect(() => {
    let active = true;
    void getCompanyDocumentBox(accessToken, companyId, page, PAGE_SIZE)
      .then((next) => {
        if (!active) return;
        setResult(next);
        setStatus("ready");
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setResult(null);
        setStatus(cause instanceof CompanyDocumentsApiError && cause.status === 403 ? "forbidden" : "error");
      });
    return () => {
      active = false;
    };
  }, [accessToken, companyId, page, reloadKey]);

  return (
    <div className="w-full">
      <div className="mb-8">
        <p className="type-caption-1 text-primary-400">나의 메이트</p>
        <h1 className="mt-3 type-heading-5 text-grayscale-900">회사 서류함</h1>
        <p className="mt-3 type-body-8 text-grayscale-500">
          회사에 등록된 문서와 교체 처리 중인 버전을 확인합니다.
        </p>
      </div>

      {status === "loading" ? <StatePanel label="회사 서류를 불러오고 있어요." loading /> : null}
      {status === "forbidden" ? (
        <StatePanel label="회사 서류를 관리할 권한이 없어요. 회사 관리자에게 권한을 요청해 주세요." />
      ) : null}
      {status === "error" ? (
        <StatePanel label="회사 서류를 불러오지 못했어요.">
          <Button
            onClick={() => {
              setStatus("loading");
              setReloadKey((current) => current + 1);
            }}
            size="sm"
          >다시 불러오기</Button>
        </StatePanel>
      ) : null}
      {status === "ready" && result?.content.length === 0 ? (
        <StatePanel label="회사에 등록된 서류가 아직 없어요." />
      ) : null}
      {status === "ready" && result && result.content.length > 0 ? (
        <section aria-label="회사 서류 목록">
          <div className="mb-4 flex items-center justify-between">
            <p className="type-body-7 text-grayscale-600">전체 {result.totalElements.toLocaleString("ko-KR")}개</p>
            <p className="type-caption-3 text-grayscale-500">한 문서당 현재 표시 버전 한 건을 보여줍니다.</p>
          </div>
          <div className="overflow-x-auto rounded-2xl border border-grayscale-100 bg-white">
            <table className="w-full min-w-[1040px] table-fixed text-left">
              <thead className="bg-grayscale-50 text-grayscale-500">
                <tr className="type-caption-1">
                  <th className="w-[250px] px-5 py-4">문서</th>
                  <th className="w-[125px] px-4 py-4">상태</th>
                  <th className="w-[155px] px-4 py-4">파일 정보</th>
                  <th className="w-[115px] px-4 py-4">업로더</th>
                  <th className="w-[200px] px-4 py-4">등록·변경 시각</th>
                  <th className="w-[110px] px-4 py-4">적용 여부</th>
                  <th className="w-[85px] px-4 py-4"><span className="sr-only">상세</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-grayscale-100">
                {result.content.map((document) => <DocumentRow document={document} key={document.documentId} />)}
              </tbody>
            </table>
          </div>
          {result.totalPages > 1 ? (
            <div className="mt-8 flex justify-center">
              <Pagination
                ariaLabel="회사 서류 페이지"
                onPageChange={(nextPage) => {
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

function DocumentRow({ document }: { readonly document: CompanyDocumentBoxItemResponse }) {
  return (
    <tr className="align-top type-body-8 text-grayscale-700 hover:bg-grayscale-50/70">
      <td className="px-5 py-5">
        <Link className="type-body-6 text-grayscale-900 hover:text-primary-500" href={`/my/documents/${document.documentId}`}>
          {document.filename}
        </Link>
        <p className="mt-1 type-caption-3 text-grayscale-500">
          {companyDocumentTypeLabel(document.documentType)} · 버전 {document.versionNumber}
        </p>
      </td>
      <td className="px-4 py-5">
        <span className={`inline-flex rounded-full px-2.5 py-1 type-caption-2 ${companyDocumentStatusClass(document.status)}`}>
          {companyDocumentStatusLabel(document.status)}
        </span>
      </td>
      <td className="px-4 py-5">
        <p>{formatCompanyDocumentSize(document.sizeBytes)}</p>
        <p className="mt-1 type-caption-3 text-grayscale-500">
          {document.pageCount === null ? "페이지 확인 전" : `${document.pageCount}페이지`} · {document.contentType}
        </p>
      </td>
      <td className="px-4 py-5">{document.uploaderDisplayName ?? "알 수 없음"}</td>
      <td className="px-4 py-5">
        <p>등록 {formatCompanyDocumentDateTime(document.uploadedAt)}</p>
        <p className="mt-1 type-caption-3 text-grayscale-500">변경 {formatCompanyDocumentDateTime(document.modifiedAt)}</p>
      </td>
      <td className="px-4 py-5">
        <VersionRole current={document.current} />
      </td>
      <td className="px-4 py-5 text-right">
        <Link className="type-body-6 text-primary-500 hover:text-primary-700" href={`/my/documents/${document.documentId}`}>
          상세 보기
        </Link>
      </td>
    </tr>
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
