import type { Metadata } from "next";

import { CurrentCompanyMergeCaseAccess } from "@/features/company-merge/current-company-merge-case";
import { TeamPreviewLayout } from "@/features/team-preview/team-preview-layout";
import { noIndexRobots } from "@/lib/metadata";

export const metadata: Metadata = { title: "회사 합치기", robots: noIndexRobots };

export default function CurrentCompanyMergeCasePage() {
  return (
    <TeamPreviewLayout current="merge">
      <CurrentCompanyMergeCaseAccess />
    </TeamPreviewLayout>
  );
}
