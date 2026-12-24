import type { RequiredAgreement } from "@/data/auth/api-types";
import { PageTopButton } from "@/components/ui/figma-page";

/** 약관 하나의 제목·버전·전문이다. 전문은 일반 텍스트라 HTML이나 Markdown으로 해석하지 않고 줄바꿈만 유지한다. */
export function LegalDocumentScreen({ term }: { term: RequiredAgreement }) {
  return <article className="mx-auto w-[calc(100%-40px)] max-w-[680px] pb-20 pt-[30px] text-grayscale-700">
    <header className="border-b border-grayscale-200 pb-8"><h1 className="text-[26px] font-bold leading-[36px]">{term.title}</h1><p className="mt-3 text-base font-medium leading-[22px] text-grayscale-600">버전 {term.version}</p></header>
    {term.content?.trim()
      ? <div className="mt-8 whitespace-pre-wrap text-base font-medium leading-[26px] [overflow-wrap:anywhere]">{term.content}</div>
      : <p className="mt-8 text-base font-medium leading-[22px] text-grayscale-600">이 버전의 전문은 아직 제공되지 않아요.</p>}
    <PageTopButton />
  </article>;
}
