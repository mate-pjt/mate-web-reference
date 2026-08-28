import type { Metadata } from "next";

import { CompanyDocumentBox } from "@/features/company-documents/company-document-box";
import { CompanyTeamAccess } from "@/features/team-preview/company-team-access";
import { TeamPreviewLayout } from "@/features/team-preview/team-preview-layout";
import { noIndexRobots } from "@/lib/metadata";

export const metadata: Metadata = {
  title: "회사 서류함",
  description: "회사에 등록된 서류와 처리 상태를 확인합니다.",
  robots: noIndexRobots,
};

export default function CompanyDocumentsPage() {
  return (
    <TeamPreviewLayout current="documents">
      <CompanyTeamAccess returnTo="/my/documents">
        <CompanyDocumentBox />
      </CompanyTeamAccess>
    </TeamPreviewLayout>
  );
}
