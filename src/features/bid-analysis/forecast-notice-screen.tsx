import { BidDetailCard } from "@/components/bids/bid-detail-layout";
import { bidTypeLabels, bidTypeTones, formatDateTime } from "@/components/bids/bid-detail-presentation";
import { RightArrowIcon } from "@/components/icons";
import { PageTopButton } from "@/components/ui/figma-page";
import Link from "@/components/ui/fixture-link";
import type { PublicBidDetailApiResponse } from "@/data/bids/detail-api-types";
import { BidPriceSection } from "./bid-price-section";
import { TypeRecordCard } from "./type-record-card";

/** 공고 하나의 AI 투찰가를 자세히 본다. 공고 상세의 카드와 같은 예측이고, 옆에 이 업무의 성적과 발주기관 분석을 함께 둔다. */
export function ForecastNoticeScreen({ detail }: { readonly detail: PublicBidDetailApiResponse }) {
  const { id, header, schedule, sourceKey, agencies } = detail;
  // 개찰 분석은 수요기관 이름으로 모은다. 수요기관이 없는 공고만 공고기관 이름을 쓴다.
  const agency = agencies.demandAgency.name || agencies.noticeAgency.name;
  return (
    <div className="min-h-[calc(100dvh-56px)] flex-1 bg-grayscale-50 px-6 pb-20 pt-[30px]">
      <div className="mx-auto max-w-[1180px] break-keep">
        <nav aria-label="현재 위치" className="mb-4 flex h-6 items-center gap-1 text-base font-medium leading-[22px] text-grayscale-600">
          <Link className="hover:text-primary-500" href="/forecasts">AI 예측</Link>
          <RightArrowIcon aria-hidden className="size-4" />
          <strong className="text-grayscale-700">공고 예측</strong>
        </nav>
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_372px]">
          <div className="min-w-0 space-y-4">
            <section className="rounded-[20px] bg-white p-6 shadow-[0_0_20px_rgba(0,0,0,0.02)]">
              <p className="text-sm font-semibold leading-5 text-primary-400">{sourceKey.bidNtceNo}-{sourceKey.bidNtceOrd}</p>
              <h1 className="mt-2 text-xl font-bold leading-7 text-grayscale-800 wrap-anywhere">{header.noticeName}</h1>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                <p className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm font-medium leading-5 text-grayscale-600">
                  <span className={`rounded-md px-2 py-1 font-semibold ${bidTypeTones[header.bidType]}`}>{bidTypeLabels[header.bidType]}</span>
                  <span>입찰마감 <strong className="font-semibold text-grayscale-800">{formatDateTime(schedule.bidCloseAt)}</strong></span>
                  <span>개찰 <strong className="font-semibold text-grayscale-800">{formatDateTime(schedule.openAt)}</strong></span>
                </p>
                <Link className="text-sm font-semibold leading-5 text-primary-500" href={`/bids/${id}`}>공고 상세 보기</Link>
              </div>
            </section>
            <BidPriceSection bidNoticeId={id} returnTo={`/forecasts/${id}`} />
          </div>
          <aside aria-label="함께 볼 자료" className="space-y-4">
            <TypeRecordCard bidType={header.bidType} />
            {agency ? (
              <BidDetailCard title="발주기관">
                <p className="text-base font-semibold leading-[22px] text-grayscale-800">{agency}</p>
                <p className="mt-2 text-sm font-medium leading-5 text-grayscale-600">지난 개찰에서 예정가격이 어떻게 나왔고 업체들이 어디에 몰렸는지 볼 수 있어요.</p>
                <Link className="mt-4 inline-block text-sm font-semibold leading-5 text-primary-500" href={`/analysis/agencies?keyword=${encodeURIComponent(agency)}`}>이 기관의 개찰 분석 보기</Link>
              </BidDetailCard>
            ) : null}
          </aside>
        </div>
      </div>
      <PageTopButton />
    </div>
  );
}
