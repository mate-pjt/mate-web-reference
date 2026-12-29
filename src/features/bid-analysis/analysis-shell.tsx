"use client";

import type { ReactNode } from "react";
import Link from "@/components/ui/fixture-link";
import { FigmaPageHeading, PageTopButton } from "@/components/ui/figma-page";
import { ActionButton } from "@/components/ui/reference-controls";
import type { AnalysisBidType, AnalysisMonths } from "@/data/bid-analysis/performance-types";
import type { AnalysisFilter } from "@/data/bid-analysis/performance-reader";
import { useAuthSession } from "@/features/auth/session/auth-session-provider";
import { SegmentedChoice } from "./number-field";

const menus = [
  { label: "투찰 분석", sections: [
    { key: "performance", label: "투찰 성적", href: "/analysis" },
    { key: "companies", label: "업체 랭킹", href: "/analysis/companies" },
    { key: "agencies", label: "발주기관", href: "/analysis/agencies" },
  ] },
  { label: "AI 예측", sections: [
    { key: "forecasts", label: "AI 투찰가", href: "/forecasts" },
    { key: "scorecard", label: "AI 성적표", href: "/forecasts/scorecard" },
  ] },
] as const;

export type AnalysisSection = (typeof menus)[number]["sections"][number]["key"];

/** 투찰 분석과 AI 예측 메뉴의 화면이 함께 쓰는 제목과 탭이다. 탭은 지금 화면이 속한 메뉴의 것만 보여 준다. */
export function AnalysisShell({ current, title, description, filter, children }: {
  readonly current: AnalysisSection;
  readonly title: ReactNode;
  readonly description: ReactNode;
  readonly filter?: ReactNode;
  readonly children: ReactNode;
}) {
  const { label, sections } = menus.find((menu) => menu.sections.some(({ key }) => key === current)) ?? menus[0];
  return (
    <div className="min-h-[calc(100dvh-56px)] flex-1 bg-grayscale-50 px-6 pb-20 pt-[30px]">
      <main className="mx-auto max-w-[1180px] break-keep">
        <FigmaPageHeading description={description} title={title} />
        <div className="mb-6 mt-8 flex flex-wrap items-center justify-between gap-4">
          <nav aria-label={label} className="flex flex-wrap gap-2">
            {sections.map((section) => (
              <Link aria-current={section.key === current ? "page" : undefined} className={`flex h-[45px] items-center rounded-xl px-[18px] text-lg font-bold leading-[25px] ${section.key === current ? "bg-grayscale-800 text-white" : "bg-white text-grayscale-700"}`} href={section.href} key={section.key}>{section.label}</Link>
            ))}
          </nav>
          {filter}
        </div>
        <div className="space-y-4">{children}</div>
      </main>
      <PageTopButton />
    </div>
  );
}

/** 기간과 업무를 고른다. 모든 분석 화면이 같은 조건을 쓴다. */
export function AnalysisFilters({ value, onChange }: { readonly value: AnalysisFilter; readonly onChange: (value: AnalysisFilter) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      <SegmentedChoice<AnalysisMonths> label="기간" onChange={(months) => onChange({ ...value, months })} options={[{ value: 3, label: "3개월" }, { value: 6, label: "6개월" }, { value: 12, label: "12개월" }]} size="tab" value={value.months} />
      <BidTypeChoice onChange={(bidType) => onChange({ ...value, bidType })} value={value.bidType} />
    </div>
  );
}

export function BidTypeChoice({ value, onChange }: { readonly value: AnalysisBidType; readonly onChange: (value: AnalysisBidType) => void }) {
  return <SegmentedChoice<AnalysisBidType> label="업무" onChange={onChange} options={[{ value: "ALL", label: "전체" }, { value: "CONSTRUCTION", label: "공사" }, { value: "SERVICE", label: "용역" }, { value: "GOODS", label: "물품" }]} size="tab" value={value} />;
}

/** 로그인한 사람에게만 보여 주는 분석을 감싼다. */
export function SignedInOnly({ returnTo, message, children }: { readonly returnTo: string; readonly message: string; readonly children: ReactNode }) {
  const { status, refreshAuthentication } = useAuthSession();
  if (status === "authenticated") return children;
  return (
    <section className="flex min-h-60 flex-col items-center justify-center gap-5 rounded-[20px] bg-white p-6 text-center text-base font-medium leading-[22px] text-grayscale-700">
      {status === "unauthenticated" ? <><p>{message}</p><Link className="inline-flex min-h-10 items-center rounded-lg bg-primary-400 px-5 py-2 text-sm font-medium text-white hover:bg-primary-500" href={`/auth?returnTo=${encodeURIComponent(returnTo)}`}>로그인하기</Link></>
        : status === "error" ? <><p>로그인 정보를 확인하지 못했어요.</p><ActionButton onClick={() => void refreshAuthentication().catch(() => undefined)} tone="secondary">다시 시도</ActionButton></>
          : <p role="status">로그인 정보를 확인하고 있어요.</p>}
    </section>
  );
}
