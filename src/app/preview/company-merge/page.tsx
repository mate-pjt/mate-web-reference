import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getMockCompanyMergePreview } from "@/data/company-merge/mock-reader";
import { CompanyMergePreview } from "@/features/company-merge/company-merge-preview";
import { noIndexRobots } from "@/lib/metadata";

export const metadata: Metadata = {
  title: "회사 합치기 디자인 미리보기",
  robots: noIndexRobots,
};

const menuItems = ["회사 정보", "회사 서류함", "함께하는 팀원", "회사 합치기"] as const;

/** 개발 서버에서만 가상 데이터를 전달한다. 실제 회사 조회·승인 경로는 변경하지 않는다. */
export default async function CompanyMergePreviewPage() {
  if (process.env.NODE_ENV !== "development") notFound();

  const preview = await getMockCompanyMergePreview();

  return (
    <div className="mx-auto grid w-full max-w-[1180px] grid-cols-[220px_minmax(0,1fr)] gap-16 px-6 py-12">
      <aside>
        <p className="px-4 type-caption-1 text-grayscale-500">나의 메이트</p>
        <nav aria-label="나의 메이트 미리보기 메뉴" className="mt-4 space-y-1">
          {menuItems.map((item) => (
            <div
              aria-current={item === "회사 합치기" ? "page" : undefined}
              className={`block rounded-lg px-4 py-3 type-body-6 ${item === "회사 합치기" ? "bg-grayscale-100 text-grayscale-800" : "text-grayscale-500"}`}
              key={item}
            >
              {item}
            </div>
          ))}
        </nav>
      </aside>
      <section className="min-w-0" aria-label="회사 합치기 디자인 미리보기">
        <CompanyMergePreview {...preview} />
      </section>
    </div>
  );
}
