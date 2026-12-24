import { recentBid } from "@/data/reference-preview/figma-bid-detail";
import { FigmaBidDetail } from "@/features/reference-preview/figma-bid-detail";
import { FigmaHome } from "@/features/reference-preview/figma-home";
import { QnaScreen } from "@/components/qna/qna-screen";
import { mockQnaItems } from "@/mocks/qna";
import { NewsFeed } from "@/features/news/news-feed";
import { NewsArticleScreen } from "@/features/news/news-article";
import { readNewsArticle, readNews } from "@/data/news/reader";
import { notFound } from "next/navigation";
import { PreviewProfile, PreviewAlerts } from "@/features/reference-preview/preview-profile";
import { PreviewOnboarding } from "@/features/reference-preview/preview-onboarding";
import { PreviewDocuments } from "@/features/reference-preview/preview-documents";
import { PreviewTeam } from "@/features/reference-preview/preview-team";
import { PreviewNotificationSettings, PreviewNotifications } from "@/features/reference-preview/preview-notifications";
import { PreviewBids, PreviewBidDetail } from "@/features/reference-preview/preview-bids";
import { SettingsScreen } from "@/features/settings/settings-screen";
import { PreviewMerge } from "@/features/reference-preview/preview-merge";
import { getMockCompanyMergePreview } from "@/data/company-merge/mock-reader";
import { readReferenceDocuments, readReferenceMembers, readReferenceRegistration } from "@/data/reference-preview/reader";

export default async function ReferenceScreen({ params }: { params: Promise<{ screen: string[] }> }) {
  const { screen } = await params;
  const path = screen.join("/");
  if (path === "home") return <FigmaHome />;
  if (path === "bids") return <PreviewBids />;
  if (path === recentBid.path) return <FigmaBidDetail recent />;
  if (/^bids\/\d+$/.test(path) && Number(screen[1]) >= 1 && Number(screen[1]) <= 36) return <PreviewBidDetail key={path} id={Number(screen[1])} />;
  if (path === "auth/signup") return <PreviewOnboarding signup profile={readReferenceRegistration()} />;
  if (path === "auth/company") return <PreviewOnboarding profile={readReferenceRegistration()} />;
  if (path === "my") return <PreviewProfile />;
  if (path === "my/company") return <PreviewProfile view="detail" />;
  if (path === "my/company/edit") return <PreviewProfile view="edit" />;
  if (path === "my/alerts") return <PreviewAlerts />;
  if (path === "my/documents") return <PreviewDocuments initialDocuments={readReferenceDocuments()} />;
  if (path === "my/team") {
    const { definitions, positions } = await getMockCompanyMergePreview();
    return <PreviewTeam definitions={definitions} positions={positions} initialMembers={readReferenceMembers()} />;
  }
  if (path === "my/company-merge") return <PreviewMerge {...await getMockCompanyMergePreview()} />;
  if (path === "my/settings") return <SettingsScreen preview />;
  if (path === "my/settings/account") return <SettingsScreen page="account" preview />;
  if (path === "my/settings/service") return <SettingsScreen page="service" preview />;
  if (path === "my/settings/notifications") return <PreviewNotificationSettings />;
  if (screen[0] === "news" && screen.length === 2) { const article = readNewsArticle(screen[1]); if (!article) notFound(); return <NewsArticleScreen article={article} preview />; }
  if (path === "qna") return <QnaScreen items={mockQnaItems} preview />;
  if (path === "news") return <NewsFeed articles={readNews()} preview />;
  if (path === "alarms") return <PreviewNotifications />;
  notFound();
}
