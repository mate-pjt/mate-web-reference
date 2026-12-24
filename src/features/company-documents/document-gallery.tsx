"use client";
import { AddIcon } from "@/components/icons";
import { DocumentActions } from "./document-actions";
import Image from "@/components/ui/figma-image";
import Link from "@/components/ui/fixture-link";
import type { CompanyDocumentBoxItemResponse } from "@/data/company-documents/api-types";
import { formatCompanyDocumentDate, companyDocumentTypeLabel, companyDocumentStatusLabel } from "./company-document-presentation";
export function DocumentGallery({ documents, preview = false, onUpload, onOpen, onChanged, refreshingIds = [] }: { documents: readonly CompanyDocumentBoxItemResponse[]; preview?: boolean; onUpload?: () => void; onOpen?: (id: string) => void; onChanged?: (documentId: string, verified: boolean) => void; refreshingIds?: readonly string[] }) {
  const buttonClass = "flex h-[38px] items-center justify-center rounded-lg px-4 text-base font-semibold leading-[22px]";
  return <div className="space-y-3">{documents.map(document => {
    const href = `${preview ? "/preview" : ""}/my/documents/${document.documentId}`;
    return <div key={document.documentId} className="flex min-h-[86px] flex-wrap items-center gap-2 rounded-xl bg-primary-50 px-6 py-5">
      <Image src="/icon/24dp/check_circle.svg" width={20} height={20} alt="" /><span className="text-base font-semibold leading-[22px] text-grayscale-700">{companyDocumentTypeLabel(document.documentType)}</span>
      <span className="ml-2 text-sm font-medium leading-5 text-primary-400">{formatCompanyDocumentDate(document.uploadedAt)} 등록</span>
      {document.status !== "VERIFIED" && <span className="text-sm text-grayscale-600">{companyDocumentStatusLabel(document.status)}</span>}
      <div className="ml-auto flex flex-wrap gap-2">{onOpen ? <button type="button" className={`${buttonClass} ring-1 ring-inset ring-grayscale-200 bg-white text-grayscale-700`} onClick={() => onOpen(document.documentId)}>미리보기</button> : <Link className={`${buttonClass} ring-1 ring-inset ring-grayscale-200 bg-white text-grayscale-700`} href={href}>미리보기</Link>}{document.current && onChanged ? <DocumentActions replaceOnly documentId={document.documentId} versionId={document.versionId} replacesVersionId={document.versionId} verified={document.status === "VERIFIED"} refreshing={refreshingIds.includes(document.documentId)} onChanged={verified => onChanged(document.documentId, verified)} /> : <Link className={`${buttonClass} bg-primary-400 text-white`} href={`${href}?replace=1`}>다시 업로드</Link>}</div>
    </div>;
  })}{onUpload && <button onClick={onUpload} className="flex min-h-[70px] w-full items-center gap-2 rounded-xl bg-grayscale-50 px-6 text-left text-base font-semibold leading-[22px] text-grayscale-700"><AddIcon aria-hidden className="size-5 shrink-0" />사업자등록증명서</button>}</div>;
}
