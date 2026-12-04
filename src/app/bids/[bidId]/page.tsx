import type { Metadata } from "next";
import Link from "@/components/ui/fixture-link";
import { notFound, redirect } from "next/navigation";

import { BidDetailClassificationSelector } from "@/components/bids/bid-detail-classification-selector";
import { BidDetailView } from "@/components/bids/bid-detail-view";
import { BidApiError } from "@/data/bids/api-client";
import { getBidDetail } from "@/data/bids/server";
import { createPublicPageMetadata } from "@/lib/metadata";

type BidDetailPageProps = {
  readonly params: Promise<{ readonly bidId: string }>;
  readonly searchParams: Promise<{
    readonly bidClsfcNo?: string | string[];
    readonly returnTo?: string | string[];
  }>;
};

export const dynamic = "force-dynamic";

export const metadata: Metadata = createPublicPageMetadata({
  title: "입찰공고 상세",
  description: "입찰공고의 금액, 일정, 참여 조건과 첨부파일을 확인합니다.",
  path: "/bids",
});

export default async function BidDetailPage({ params, searchParams }: BidDetailPageProps) {
  const [{ bidId: rawBidId }, query] = await Promise.all([params, searchParams]);
  const bidNoticeId = Number(rawBidId);
  if (!Number.isSafeInteger(bidNoticeId) || bidNoticeId < 1) notFound();

  const requestedBidClsfcNo = singleValue(query.bidClsfcNo)?.trim() || undefined;
  const returnTo = safeReturnTo(singleValue(query.returnTo));
  const retryQuery = new URLSearchParams({ returnTo });
  if (requestedBidClsfcNo) retryQuery.set("bidClsfcNo", requestedBidClsfcNo);
  const retryHref = `/bids/${bidNoticeId}?${retryQuery.toString()}`;

  let detail;
  try {
    detail = await getBidDetail(bidNoticeId, requestedBidClsfcNo);
  } catch (error) {
    if (error instanceof BidApiError && error.status === 404) notFound();
    return <BidDetailLoadFailure retryHref={retryHref} returnTo={returnTo} />;
  }

  const classification = detail.classificationContext;

  // 분류가 하나뿐인 물품·용역 공고는 사용자가 고르지 않아도 실제 분류 행으로 이동한다.
  if (!requestedBidClsfcNo && classification.knownClassificationCount === 1) {
    const onlyClassification = classification.classifications[0]?.bidClsfcNo;
    if (onlyClassification) {
      const nextQuery = new URLSearchParams({ bidClsfcNo: onlyClassification, returnTo });
      redirect(`/bids/${bidNoticeId}?${nextQuery.toString()}`);
    }
  }

  // 두 개 이상이면 분류마다 금액과 품목이 달라서 상세 조회 전에 선택을 받는다.
  if (!requestedBidClsfcNo && classification.knownClassificationCount >= 2) {
    return (
      <BidDetailClassificationSelector
        bidNoticeId={bidNoticeId}
        detail={detail}
        returnTo={returnTo}
      />
    );
  }

  return <BidDetailView detail={detail} returnTo={returnTo} />;
}

function singleValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function safeReturnTo(value: string | undefined): string {
  if (!value || !value.startsWith("/bids") || value.startsWith("//")) return "/bids";
  return value;
}

function BidDetailLoadFailure({
  retryHref,
  returnTo,
}: {
  readonly retryHref: string;
  readonly returnTo: string;
}) {
  return (
    <div className="min-h-[calc(100dvh-56px)] bg-grayscale-50 px-6 py-16">
      <section className="mx-auto max-w-[620px] rounded-[16px] border border-grayscale-200 bg-white p-8 text-center">
        <h1 className="text-grayscale-900 type-heading-6">공고 정보를 불러오지 못했어요</h1>
        <p className="mt-3 text-grayscale-600 type-body-7">
          잠시 후 페이지를 새로고침하거나 목록에서 다시 선택해 주세요.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link className="rounded-[8px] bg-grayscale-100 px-4 py-2 text-grayscale-700 type-body-2" href={returnTo}>
            목록으로
          </Link>
          <Link className="rounded-[8px] bg-primary px-4 py-2 text-white type-body-2" href={retryHref}>
            다시 시도
          </Link>
        </div>
      </section>
    </div>
  );
}
