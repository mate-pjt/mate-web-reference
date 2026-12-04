import type { Metadata } from "next";

import { CompanyDocumentDetail } from "@/features/company-documents/company-document-detail";
import { CompanyTeamAccess } from "@/features/team-preview/company-team-access";
import { CompanySubpage } from "@/features/company-profile/company-subpage";
import { noIndexRobots } from "@/lib/metadata";

export const metadata: Metadata = { title: "회사 문서 상세", robots: noIndexRobots };

type CompanyDocumentDetailPageProps = {
  readonly params: Promise<{ readonly documentId: string }>;
  readonly searchParams: Promise<{ readonly replace?: string }>;
};

export default async function CompanyDocumentDetailPage({ params, searchParams }: CompanyDocumentDetailPageProps) {
  const { documentId } = await params;
  const { replace } = await searchParams;
  const validDocumentId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(documentId);

  return (
    <CompanyTeamAccess returnTo={`/my/documents/${documentId}`}><CompanySubpage breadcrumbs={[{ label: "마이페이지", href: "/my" }, { label: "서류함", href: "/my/documents" }, { label: "사업자등록증명서" }]}>
      {validDocumentId ? (
        <CompanyDocumentDetail documentId={documentId} initialReplace={replace === "1"} />
      ) : (
        <div className="rounded-xl bg-grayscale-50 px-6 py-12 text-center type-body-8 text-grayscale-600">
          회사 문서 주소를 확인해 주세요.
        </div>
      )}
    </CompanySubpage></CompanyTeamAccess>
  );
}
