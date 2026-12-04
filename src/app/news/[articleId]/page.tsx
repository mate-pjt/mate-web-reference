import { notFound } from "next/navigation";
import { readNewsArticle } from "@/data/news/reader";
import { NewsArticleScreen } from "@/features/news/news-article";
export default async function NewsArticlePage({ params }: { params: Promise<{ articleId: string }> }) {
  const article = readNewsArticle((await params).articleId); if (!article) notFound();
  return <NewsArticleScreen article={article} />;
}
