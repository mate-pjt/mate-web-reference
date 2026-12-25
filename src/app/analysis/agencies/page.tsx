import type { Metadata } from "next";
import { AgencyListScreen } from "@/features/bid-analysis/agency-list-screen";
import { createPublicPageMetadata } from "@/lib/metadata";

type AgencyListPageProps = { readonly searchParams: Promise<{ readonly keyword?: string | string[] }> };

export const metadata: Metadata = createPublicPageMetadata({ title: "발주기관 분석", description: "발주기관마다 예정가격이 어떻게 나왔고 업체들이 어디에 몰렸는지 볼 수 있어요.", path: "/analysis/agencies" });

/** 공고 상세에서 기관 이름(keyword)을 들고 오면 그 이름으로 찾은 결과부터 보여 준다. */
export default async function AgencyListPage({ searchParams }: AgencyListPageProps) {
  const { keyword } = await searchParams;
  const initialKeyword = typeof keyword === "string" ? keyword.trim() : "";
  return <AgencyListScreen initialKeyword={initialKeyword} key={initialKeyword} />;
}
