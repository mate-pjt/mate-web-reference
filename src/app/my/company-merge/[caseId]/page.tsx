import type { Metadata } from "next";

import { CompanyMergeCaseAccess } from "@/features/company-merge/company-merge-case-client";
import { TeamPreviewLayout } from "@/features/team-preview/team-preview-layout";
import { noIndexRobots } from "@/lib/metadata";

export const metadata: Metadata = { title: "회사 합치기", robots: noIndexRobots };

type CompanyMergeCasePageProps = {
  readonly params: Promise<{ readonly caseId: string }>;
  readonly searchParams?: Promise<{ readonly companyId?: string }>;
};

export default async function CompanyMergeCasePage({ params, searchParams }: CompanyMergeCasePageProps) {
  const route = await params;
  const query = searchParams ? await searchParams : {};
  const caseId = Number(route.caseId);
  const companyId = Number(query.companyId);

  return (
    <TeamPreviewLayout current="merge" returnTo={`/my/company-merge/${caseId}?companyId=${companyId}`}>
      {Number.isSafeInteger(caseId) && caseId > 0 && Number.isSafeInteger(companyId) && companyId > 0 ? (
        <CompanyMergeCaseAccess caseId={caseId} companyId={companyId} />
      ) : (
        <div className="rounded-xl bg-grayscale-50 px-6 py-12 text-center type-body-8 text-grayscale-600">
          회사 합치기 주소를 확인해 주세요.
        </div>
      )}
    </TeamPreviewLayout>
  );
}
