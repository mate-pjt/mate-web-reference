import { readNews } from "@/data/news/reader";
import { NewsFeed } from "@/features/news/news-feed";
export default function NewsPage() { return <NewsFeed articles={readNews()} />; }
