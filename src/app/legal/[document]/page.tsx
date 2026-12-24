import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCurrentAgreementTerm, type AgreementCode } from "@/data/agreement-terms/client";
import { LegalDocumentLoadFailure } from "@/features/legal/legal-document-load-failure";
import { LegalDocumentScreen } from "@/features/legal/legal-document-screen";
import { createPublicPageMetadata } from "@/lib/metadata";

export const dynamic = "force-dynamic";

type LegalDocument = { readonly code: AgreementCode; readonly title: string; readonly description: string };
type LegalDocumentProps = { params: Promise<{ document: string }> };

const documents = new Map<string, LegalDocument>([
  ["terms", { code: "TERMS_OF_SERVICE", title: "서비스 이용약관", description: "메이트 서비스 이용약관 전문을 확인하세요." }],
  ["privacy", { code: "PRIVACY_POLICY", title: "개인정보 처리방침", description: "메이트가 개인정보를 어떻게 처리하는지 확인하세요." }],
]);

export async function generateMetadata({ params }: LegalDocumentProps): Promise<Metadata> {
  const { document: name } = await params;
  const legalDocument = documents.get(name);
  return legalDocument ? createPublicPageMetadata({ title: legalDocument.title, description: legalDocument.description, path: `/legal/${name}` }) : {};
}

/** /legal/terms, /legal/privacy: GET /api/v1/agreement-terms에서 맞는 약관을 골라 로그인 없이 보여 준다. 그 밖의 이름은 not-found다. */
export default async function LegalDocumentPage({ params }: LegalDocumentProps) {
  const legalDocument = documents.get((await params).document);
  if (!legalDocument) notFound();
  let term;
  try {
    term = await getCurrentAgreementTerm(legalDocument.code);
  } catch {
    return <LegalDocumentLoadFailure title={legalDocument.title} />;
  }
  return <LegalDocumentScreen term={term} />;
}
