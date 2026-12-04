import Link from "@/components/ui/fixture-link";

import type { PublicBidDetailApiResponse } from "@/data/bids/detail-api-types";

export function BidDetailClassificationSelector({
  bidNoticeId,
  detail,
  returnTo,
}: {
  readonly bidNoticeId: number;
  readonly detail: PublicBidDetailApiResponse;
  readonly returnTo: string;
}) {
  return (
    <div className="min-h-[calc(100dvh-56px)] bg-grayscale-50 px-6 py-12">
      <section className="mx-auto max-w-[760px] rounded-[20px] border border-grayscale-200 bg-white p-8">
        <p className="text-primary-500 type-body-6">{detail.sourceKey.bidNtceNo}-{detail.sourceKey.bidNtceOrd}</p>
        <h1 className="mt-3 text-grayscale-900 type-heading-4">{detail.header.noticeName}</h1>
        <p className="mt-4 text-grayscale-600 type-body-3">
          이 공고는 입찰분류별 금액과 품목이 달라요. 확인할 분류를 먼저 선택해 주세요.
        </p>
        <div className="mt-8 grid gap-3 sm:grid-cols-2">
          {detail.classificationContext.classifications.map(({ bidClsfcNo }) => {
            const params = new URLSearchParams({ bidClsfcNo, returnTo });
            return (
              <Link
                className="rounded-[12px] border border-grayscale-200 px-5 py-4 text-center text-grayscale-700 transition hover:border-primary-300 hover:bg-primary-100 hover:text-primary-500 type-body-2"
                href={`/bids/${bidNoticeId}?${params.toString()}`}
                key={bidClsfcNo}
              >
                {bidClsfcNo}분류 확인하기
              </Link>
            );
          })}
        </div>
        <Link className="mt-8 inline-flex text-grayscale-500 hover:text-grayscale-700 type-body-7" href={returnTo}>
          공고 목록으로 돌아가기
        </Link>
      </section>
    </div>
  );
}
