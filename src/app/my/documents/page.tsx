import type { Metadata } from "next";

import { CompanyDocumentBox } from "@/features/company-documents/company-document-box";
import { CompanyTeamAccess } from "@/features/team-preview/company-team-access";
import { CompanySubpage } from "@/features/company-profile/company-subpage";
import { noIndexRobots } from "@/lib/metadata";

export const metadata: Metadata = {
  title: "회사 서류함",
  description: "회사에 등록된 서류와 처리 상태를 확인합니다.",
  robots: noIndexRobots,
};

export default async function CompanyDocumentsPage({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  const { deleted } = await searchParams;
  return (
    <CompanyTeamAccess returnTo="/my/documents"><CompanySubpage breadcrumbs={[{ label: "마이페이지", href: "/my" }, { label: "서류함" }]}>
      <CompanyDocumentBox deleted={deleted === "1"} />
    </CompanySubpage></CompanyTeamAccess>
  );
}
