import { notFound } from "next/navigation";
import { getNewsArticle, NewsApiError } from "@/data/news/client";
import { NewsArticleLoadFailure } from "@/features/news/news-article-load-failure";
import { NewsArticleScreen } from "@/features/news/news-article";

export const dynamic = "force-dynamic";

/** /news/{id} 상세: GET /api/v1/news/{id}. 404(미발행·게시 중단·없는 글)는 not-found, 그 밖의 실패는 다시 시도 화면이다. */
export default async function NewsArticlePage({ params }: { params: Promise<{ articleId: string }> }) {
  const { articleId } = await params;
  // Backend 글 ID는 양수 정수다. 그 밖의 경로는 조회하지 않고 없는 글로 본다.
  if (!/^[1-9]\d*$/.test(articleId)) notFound();
  let article;
  try {
    article = await getNewsArticle(articleId);
  } catch (error) {
    if (error instanceof NewsApiError && error.status === 404) notFound();
    return <NewsArticleLoadFailure />;
  }
  return <NewsArticleScreen article={article} />;
}
