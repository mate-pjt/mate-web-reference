import { QnaScreen } from "@/components/qna/qna-screen";
import type { Metadata } from "next";
import { getQnaItems } from "@/data/qna/server";
import { createPublicPageMetadata } from "@/lib/metadata";

export const metadata: Metadata = createPublicPageMetadata({
  title: "자주 묻는 질문",
  description:
    "Mate 서비스와 맞춤 입찰공고, 실시간 알림 이용 방법을 확인하세요.",
  path: "/qna",
});

export default async function QnaPage() {
  return <QnaScreen items={await getQnaItems()} />;
}
