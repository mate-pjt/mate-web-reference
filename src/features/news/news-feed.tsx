"use client";
import Link from "@/components/ui/fixture-link";
import { useState, type ReactNode } from "react";
import type { NewsSummary } from "@/data/news/reader";
import { FigmaPageHeading, PageTopButton } from "@/components/ui/figma-page";
import { NewsIcon, NewsTag } from "./news-icons";
export type NewsTab = "ALL" | "UPDATE" | "NOTICE";
// tab·onTabChange를 주면 탭을 바깥에서 관리한다(실제 API 화면). 주지 않으면 고정 예시를 안에서 거른다(미리보기).
export function NewsFeed({ articles, preview = false, initialTab = "ALL", tab: controlledTab, onTabChange, children }: { articles: readonly NewsSummary[]; preview?: boolean; initialTab?: NewsTab; tab?: NewsTab; onTabChange?: (tab: NewsTab) => void; children?: ReactNode }) {
  const [localTab, setLocalTab] = useState(initialTab);
  const tab = controlledTab ?? localTab, setTab = onTabChange ?? setLocalTab;
  return <><section className="mx-auto w-[calc(100%-40px)] max-w-[1180px] pb-16 pt-[30px] min-[1600px]:relative min-[1600px]:-left-[6px]">
    <FigmaPageHeading title={<span className="text-grayscale-900">메이트 소식</span>} description="메이트의 새로운 소식을 가장 빠르게 전해드려요!" />
    <div className="mb-6 mt-8 flex gap-2">{([["ALL", "전체"], ["UPDATE", "업데이트"], ["NOTICE", "공지사항"]] as const).map(([value, label]) => <button key={value} onClick={() => setTab(value)} aria-pressed={tab === value} className={`flex h-[45px] ${value === "ALL" ? "min-w-[100px]" : "min-w-[131px]"} items-center gap-2 rounded-xl px-[18px] text-lg font-bold leading-[25px] ${tab === value ? value === "ALL" ? "bg-grayscale-800 text-white" : "bg-grayscale-700 text-white" : "bg-grayscale-50 text-grayscale-700"}`}><NewsIcon kind={value} />{label}</button>)}</div>
    <div>{articles.filter(article => tab === "ALL" || tab === article.type).map((article, index) => <Link key={article.id} href={`${preview ? "/preview" : ""}/news/${article.id}`} className={`block min-h-[131px] rounded-2xl p-4 ${index % 2 ? "bg-grayscale-50" : "bg-white"}`}><div className="flex items-start justify-between"><NewsTag type={article.type} /><time className="min-w-[86px] text-base font-medium leading-[22px] text-grayscale-600">{article.date}</time></div><h2 className="mt-4 text-lg font-bold leading-[25px] text-grayscale-800">{article.title}</h2><p className="mt-2 text-base font-medium leading-[22px] text-grayscale-600">{article.summary}</p></Link>)}</div>{children}
  </section><PageTopButton /></>;
}
