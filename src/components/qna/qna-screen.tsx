import { QnaAccordion } from "./qna-accordion";
import { FigmaPageHeading, PageTopButton } from "@/components/ui/figma-page";
import { FeedbackPanel } from "@/features/settings/feedback-panel";
import type { QnaItem } from "@/types/qna";
export function QnaScreen({ items, initialOpen = false, preview = false }: { items: readonly QnaItem[]; initialOpen?: boolean; preview?: boolean }) {
  return <><section className="group/qna mx-auto w-[calc(100%-40px)] max-w-[1180px] pb-20 pt-[30px] min-[1600px]:relative min-[1600px]:-left-[6px]">
    <FigmaPageHeading
      title={<span className="text-grayscale-900">자주 묻는질문</span>}
      description={<>공고 매칭부터 실시간 알림까지, 원하는 답변을 바로 찾아{items.length > 0 && <span className="group-has-[details:not([open])]/qna:hidden">{" "}</span>}보세요!</>}
    />
    <div className="mt-8"><QnaAccordion items={items} initialOpen={initialOpen} preview={preview} /><FeedbackPanel preview={preview} returnTo="/qna" /></div>
  </section><PageTopButton /></>;
}
