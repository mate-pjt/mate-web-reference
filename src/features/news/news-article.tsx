import { Children, isValidElement, type ReactNode } from "react";
import Markdown, { type Components } from "react-markdown";
import Image from "@/components/ui/figma-image";
import Link from "@/components/ui/fixture-link";
import { StrokeLeftArrowIcon } from "@/components/icons";
import type { NewsArticle } from "@/data/news/reader";
import { NewsTag, NewsIcon } from "./news-icons";
import { PageTopButton } from "@/components/ui/figma-page";

// 인용문의 소제목에 작성자가 넣은 표식 두 개만 시안의 아이콘으로 바꾼다.
function quoteChild(child: ReactNode) {
  if (!isValidElement<{ children: ReactNode }>(child) || child.type !== "h3") return child;
  const [first, ...rest] = Children.toArray(child.props.children);
  if (typeof first !== "string") return child;
  const marker = /^(💡|📣)\s+/.exec(first);
  if (!marker) return child;
  return (
    <h3 className="flex items-center gap-1 font-semibold">
      {marker[1] === "💡"
        ? <Image src="/icon/24dp/important.svg" width={20} height={20} alt="" />
        : <NewsIcon kind="NOTICE" size={20} />}
      <span>{first.slice(marker[0].length)}{rest}</span>
    </h3>
  );
}

const articleComponents: Components = {
  h1: ({ children }) => <h2 className="text-xl font-bold">{children}</h2>,
  h2: ({ children }) => <h2 className="text-lg font-bold leading-[25px]">{children}</h2>,
  blockquote: ({ children }) => (
    <blockquote className="space-y-4 rounded-2xl bg-[#f8f9fa] p-6 text-sm leading-5">
      {Children.map(children, quoteChild)}
    </blockquote>
  ),
  ul: ({ children }) => <ul className="list-disc space-y-4 pl-5 marker:text-primary-400">{children}</ul>,
  ol: ({ children, start }) => <ol start={start} className="list-decimal space-y-4 pl-5">{children}</ol>,
  pre: ({ children }) => <pre className="overflow-x-auto rounded-xl bg-grayscale-50 p-4">{children}</pre>,
  a: ({ href, children, title }) => href
    ? <a href={href} title={title} className="text-primary-500 underline">{children}</a>
    : <>{children}</>,
  img: ({ alt }) => <>{alt}</>,
};

export function NewsArticleScreen({ article, preview = false }: { article: NewsArticle; preview?: boolean }) {
  return <article className="mx-auto w-[calc(100%-40px)] max-w-[680px] pb-20 pt-[30px] text-grayscale-700">
    <Link href={preview ? "/preview/news" : "/news"} className="flex h-[22px] items-center gap-2 text-base font-medium text-grayscale-600"><StrokeLeftArrowIcon className="size-4" />소식 목록으로 돌아가기</Link>
    <header className="mt-14 border-b border-grayscale-200 pb-8"><div className="flex items-center gap-2"><NewsTag type={article.type} /><time className="text-base font-medium leading-[22px] text-grayscale-600">{article.date}</time></div><h1 className="mt-5 text-[26px] font-bold leading-[36px]">{article.title}</h1><p className="mt-3 text-base font-medium leading-[22px] text-grayscale-600">메이트에 어떤 변화가 생겼는지 알기 쉽게 정리해 드려요.</p></header>
    <div className="mt-8 break-words text-base font-medium leading-[22px] [&>*+*]:mt-8 [&>h2+p]:mt-2 [&_h3]:font-semibold [&_h4]:font-semibold">
      <Markdown skipHtml components={articleComponents}>{article.body}</Markdown>
    </div>
    <PageTopButton />
  </article>;
}
