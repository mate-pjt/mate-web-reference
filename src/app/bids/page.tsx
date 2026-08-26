import type { Metadata } from "next";
import { Suspense } from "react";

import { BidListClient } from "@/components/bids/bid-list-client";
import { BidListServerError } from "@/components/bids/bid-list-server-error";
import { getBidList, getBidRegions } from "@/data/bids/server";
import {
  buildPublicBidListQuery,
  readPublicBidListUrlState,
} from "@/features/bids/personal-filter-state";
import { createPublicPageMetadata } from "@/lib/metadata";

type BidListPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export const dynamic = "force-dynamic";

export const metadata: Metadata = createPublicPageMetadata({
  title: "입찰공고 리스트",
  description:
    "Mate에서 최신 입찰공고 목록을 확인하고 공고 상세 정보를 탐색하세요.",
  path: "/bids",
});

export default function BidListPage({ searchParams }: BidListPageProps) {
  return (
    <Suspense fallback={<div className="min-h-[720px] bg-white" />}>
      <BidListContent searchParams={searchParams} />
    </Suspense>
  );
}

async function BidListContent({ searchParams }: BidListPageProps) {
  const initialUrlState = readPublicBidListUrlState(
    toUrlSearchParams(await searchParams),
  );
  // SSR은 인증 쿠키를 읽지 않고 URL에 명시된 공개 조건만으로 첫 목록을 그린다.
  const initialQuery = buildPublicBidListQuery(initialUrlState, null);
  const [list, regionResult] = await Promise.all([
    getBidList(initialQuery).catch(() => null),
    getBidRegions().then(
      (regions) => ({ regions, failed: false }),
      () => ({ regions: [], failed: true }),
    ),
  ]);

  if (!list) return <BidListServerError />;

  return (
    <BidListClient
      initialQuery={initialQuery}
      initialResult={list}
      initialUrlState={initialUrlState}
      regionError={regionResult.failed}
      regions={regionResult.regions}
    />
  );
}

function toUrlSearchParams(
  values: Record<string, string | string[] | undefined>,
) {
  const searchParams = new URLSearchParams();
  Object.entries(values).forEach(([key, value]) => {
    const entries = Array.isArray(value) ? value : [value];
    entries.forEach((entry) => {
      if (entry !== undefined) searchParams.append(key, entry);
    });
  });
  return searchParams;
}
