import Image from "@/components/ui/figma-image";
import Link from "@/components/ui/fixture-link";
import { StrokeLeftArrowIcon } from "@/components/icons";
import type { NewsArticle } from "@/data/news/reader";
import { NewsTag, NewsIcon } from "./news-icons";
import { PageTopButton } from "@/components/ui/figma-page";
export function NewsArticleScreen({ article, preview = false }: { article: NewsArticle; preview?: boolean }) {
  return <article className="mx-auto w-[calc(100%-40px)] max-w-[680px] pb-20 pt-[30px] text-[#2e3338]">
    <Link href={preview ? "/preview/news" : "/news"} className="flex h-[22px] items-center gap-2 text-base font-medium text-grayscale-600"><StrokeLeftArrowIcon className="size-4" />소식 목록으로 돌아가기</Link>
    <header className="mt-14 border-b border-grayscale-200 pb-8"><div className="flex items-center gap-2"><NewsTag type={article.type} /><time className="text-base font-medium leading-[22px] text-grayscale-600">{article.date}</time></div><h1 className="mt-5 text-[26px] font-bold leading-[36px]">{article.title}</h1><p className="mt-3 text-base font-medium leading-[22px] text-grayscale-600">메이트에 어떤 변화가 생겼는지 알기 쉽게 정리해 드려요.</p></header>
    {article.id === "company-merge" ? <>
      <div className="mt-8 rounded-2xl bg-[#f8f9fa] p-6 text-sm font-medium leading-5"><h2 className="mb-4 flex items-center gap-1 font-semibold"><Image src="/icon/24dp/important.svg" width={20} height={20} alt="" />이번 업데이트 핵심 정리</h2><ul className="list-disc space-y-4 pl-5 marker:text-primary-400"><li>팀원 권한과 회사 정보를 탭별로 차근차근 검토할 수 있어요.</li><li>검토 상태가 색상 톤(미검토/검토중/검토완료)으로 직관적으로 표시돼요.</li><li>거절하면 지금까지 검토한 내용이 지워지고, 상대방에게 사유가 함께 전달돼요.</li></ul></div>
      <p className="mt-8 text-base font-medium leading-[22px]">안녕하세요, 메이트 팀입니다!<br />그동안 다른 회사에서 들어온 통합 요청을 검토할 때, 어떤 정보를 먼저 봐야 할지 헷갈리거나 불편하셨죠?<br />이번 업데이트를 통해 가장 직관적이고 쉬운 검토 워크플로우를 준비했어요.</p>
      <h2 className="mt-8 text-lg font-bold leading-[25px]">1. 단계별 검토 탭 제공</h2><p className="mt-2 text-base font-medium leading-[22px]">기존 팀원 권한 설정부터 가져올 회사 정보까지, 순서대로 탭을 이동하며 차근차근 검토할 수 있어요. 검토가<br className="hidden min-[720px]:block" />끝날 때마다 상단 탭에 파란색 체크 뱃지가 업데이트되어 내가 어디까지 확인했는지 한눈에 알 수 있어요.</p>
      <div className="mt-8 rounded-2xl bg-[#f8f9fa] p-6 text-sm font-medium leading-5"><h2 className="mb-4 flex items-center gap-1 font-semibold"><NewsIcon kind="NOTICE" size={20} />꼭! 확인해보세요!</h2><p>마지막 &apos;회사통합&apos; 탭은 앞선 검토 과정이 모두 끝난 뒤 활성화돼요. 실수로 검토 없이 바로 합쳐지는 일을 방지하기<br className="hidden min-[720px]:block" />위해 안전장치를 더했어요.</p></div>
      <h2 className="mt-8 text-lg font-bold leading-[25px]">2. 부담 없는 거절 및 투명한 사유 전달</h2><p className="mt-2 text-base font-medium leading-[22px]">잘못 들어온 요청이거나 권한 재설정이 필요한 경우, 망설이지 말고 거절해 보세요. 거절 버튼을 누르면<br className="hidden min-[720px]:block" />작성하던 내용이 지워지고 상대방에게도 알림과 거절사유가 명확히 전달돼요.</p>
    </> : <div className="mt-8 space-y-6 text-base leading-[1.4]">{article.paragraphs.map((text, index) => <p key={index} className="whitespace-pre-line break-words">{text}</p>)}</div>}<PageTopButton />
  </article>;
}
