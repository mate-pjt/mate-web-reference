import type { Metadata } from "next";

import { CompanyDocumentDetail } from "@/features/company-documents/company-document-detail";
import { CompanyTeamAccess } from "@/features/team-preview/company-team-access";
import { TeamPreviewLayout } from "@/features/team-preview/team-preview-layout";
import { noIndexRobots } from "@/lib/metadata";

export const metadata: Metadata = { title: "회사 문서 상세", robots: noIndexRobots };

type CompanyDocumentDetailPageProps = {
  readonly params: Promise<{ readonly documentId: string }>;
};

export default async function CompanyDocumentDetailPage({ params }: CompanyDocumentDetailPageProps) {
  const { documentId } = await params;
  const validDocumentId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(documentId);

  return (
    <TeamPreviewLayout current="documents">
      {validDocumentId ? (
        <CompanyTeamAccess returnTo={`/my/documents/${documentId}`}>
          <CompanyDocumentDetail documentId={documentId} />
        </CompanyTeamAccess>
      ) : (
        <div className="rounded-xl bg-grayscale-50 px-6 py-12 text-center type-body-8 text-grayscale-600">
          회사 문서 주소를 확인해 주세요.
        </div>
      )}
    </TeamPreviewLayout>
  );
}
