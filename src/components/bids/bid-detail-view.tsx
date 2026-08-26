import Image from "next/image";
import Link from "next/link";

import {
  CompanyIcon,
  ShortcutIcon,
  UpArrowIcon,
} from "@/components/icons";
import { ButtonLink } from "@/components/ui/button";
import type { PublicBidDetailApiResponse } from "@/data/bids/detail-api-types";

import { BidDetailCard, BidDetailInfoGrid } from "./bid-detail-layout";
import {
  bidStatusLabels,
  bidTypeLabels,
  buildBidDetailTitle,
  contractMethodLabels,
  deadlineCopy,
  formatAmount,
  formatDate,
  formatDateTime,
  presentBaseAmount,
  presentBooleanMetadata,
  presentIndustries,
  presentRegion,
} from "./bid-detail-presentation";
import { BidDetailItemSection, BidDetailSections } from "./bid-detail-sections";
import { BidDetailShareButton } from "./bid-detail-share-button";

export function BidDetailView({
  detail,
  returnTo,
}: {
  readonly detail: PublicBidDetailApiResponse;
  readonly returnTo: string;
}) {
  const title = buildBidDetailTitle(detail);
  const deadline = deadlineCopy(detail.schedule.bidCloseAt);
  const selectedBidClsfcNo = detail.classificationContext.selectedBidClsfcNo ?? undefined;
  const contractMethod = detail.procedure.contractMethod
    ? contractMethodLabels[detail.procedure.contractMethod]
    : "미제공";
  const typeTone = {
    CONSTRUCTION: "bg-[#e9f8ee] text-[#199447]",
    SERVICE: "bg-primary-100 text-primary-500",
    GOODS: "bg-[#fff4e8] text-[#f07818]",
  }[detail.header.bidType];
  const lastCollectedAt = latestDate([
    detail.amount.baseAmountCollectionState.lastSuccessfulAt,
    detail.amount.aValueCollectionState.lastSuccessfulAt,
    detail.eligibility.licenseLimitCollectionState.lastSuccessfulAt,
    detail.eligibility.participationRegionCollectionState.lastSuccessfulAt,
  ]);

  return (
    <div className="min-h-[calc(100dvh-56px)] bg-grayscale-50 px-5 py-8" id="bid-detail-top">
      <div className="mx-auto max-w-[1088px]">
        <nav aria-label="현재 위치" className="mb-5 flex items-center gap-2 text-grayscale-500 type-body-7">
          <Link className="hover:text-primary-500" href={returnTo}>입찰공고</Link>
          <span aria-hidden>›</span>
          <strong className="text-grayscale-800">공고 상세</strong>
        </nav>

        <div className="grid items-start justify-center gap-5 lg:grid-cols-[minmax(0,744px)_300px]">
          <main className="min-w-0 space-y-4">
            <section className="rounded-[16px] border border-grayscale-200 bg-white p-6">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-primary-500 type-body-8">
                    {detail.sourceKey.bidNtceNo}-{detail.sourceKey.bidNtceOrd}
                  </p>
                  <h1 className="mt-2 break-keep text-[20px] font-bold leading-7 text-grayscale-900">{title}</h1>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {detail.header.noticeUrl ? (
                    <a
                      aria-label="나라장터 원문 열기"
                      className="inline-flex size-8 items-center justify-center rounded-full text-grayscale-500 transition hover:bg-grayscale-100 hover:text-grayscale-800"
                      href={detail.header.noticeUrl}
                      rel="noreferrer"
                      target="_blank"
                      title="나라장터 원문 열기"
                    >
                      <ShortcutIcon aria-hidden className="size-5" />
                    </a>
                  ) : null}
                  <BidDetailShareButton title={title} />
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <span className={`rounded-[6px] px-2 py-1 type-body-8 ${typeTone}`}>
                  {bidTypeLabels[detail.header.bidType]}
                </span>
                {detail.header.status !== "NORMAL" ? (
                  <span className="rounded-[6px] bg-[#fff4f4] px-2 py-1 text-[#c63f3f] type-body-8">
                    {bidStatusLabels[detail.header.status]}
                    {detail.header.changeReason ? ` · ${detail.header.changeReason}` : ""}
                  </span>
                ) : null}
              </div>
            </section>

            <BidDetailCard title="기본정보">
              <BidDetailInfoGrid
                items={[
                  { label: "공고일", value: formatDateTime(detail.schedule.noticePublishedAt) },
                  { label: "입찰마감", value: formatDateTime(detail.schedule.bidCloseAt) },
                  { label: "참가마감", value: formatDateTime(detail.schedule.bidQualificationRegistrationDeadlineAt) },
                  { label: "개찰일시", value: formatDateTime(detail.schedule.openAt) },
                  { label: "현장설명일", value: detail.eligibility.isSiteExplanationRequired ? "일정 확인 필요" : "-" },
                  { label: "협정마감일", value: formatDateTime(detail.jointSupply.agreementDeadlineAt) },
                ]}
              />
              <div className="mt-6 flex items-center gap-2 rounded-[10px] bg-grayscale-50 px-4 py-3 text-grayscale-700">
                <CompanyIcon aria-hidden className="size-4 shrink-0 text-grayscale-500" />
                <strong className="type-body-7">나라장터</strong>
                <span className="text-grayscale-500 type-body-8">(국가종합전자조달시스템)</span>
              </div>
            </BidDetailCard>

            <div className="grid gap-4 sm:grid-cols-2">
              <BidDetailCard title="금액정보">
                <BidDetailInfoGrid
                  columns={2}
                  items={[
                    { label: "배정예산", value: formatAmount(detail.amount.budgetAmount) },
                    { label: "추정가격", value: <span className="text-primary-500">{formatAmount(detail.amount.estimatedPrice)}</span> },
                    { label: "예가결정방법", value: detail.amount.priceDecisionMethod ?? "미제공" },
                  ]}
                />
              </BidDetailCard>
              <BidDetailCard title="입찰정보">
                <BidDetailInfoGrid
                  columns={2}
                  items={[
                    { label: "기초금액", value: <strong className="text-primary-500">{presentBaseAmount(detail)}</strong> },
                    { label: "낙찰하한율", value: detail.amount.lowerBoundRate === null ? "-" : `${detail.amount.lowerBoundRate}%` },
                  ]}
                />
              </BidDetailCard>
            </div>

            <BidDetailItemSection
              bidNoticeId={detail.id}
              bidType={detail.header.bidType}
              contractMethodLabel={contractMethod}
              selectedBidClsfcNo={selectedBidClsfcNo}
            />

            <BidDetailCard title="입찰조건">
              <div className="rounded-[12px] bg-grayscale-50 p-4">
                <p className="text-grayscale-500 type-body-8">업종</p>
                <div className="mt-3 flex flex-wrap gap-x-3 gap-y-2">
                  {presentIndustries(detail).map((industry) => (
                    <span className="font-semibold text-primary-500 type-body-7" key={industry}>{industry}</span>
                  ))}
                </div>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <ConditionItem label="지역제한" value={presentRegion(detail)} />
                <ConditionItem label="계약방법" value={contractMethod} />
                <ConditionItem label="낙찰자결정방법" value={detail.procedure.successfulBidMethod ?? detail.procedure.successfulBidMethodStandard ?? "미제공"} />
                <ConditionItem label="계약방법 및 조건" value={detail.procedure.bidMethod ?? "미제공"} />
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <ConditionBadge label="PQ 심사" value={detail.eligibility.isPqRequired ? "필요" : "비대상"} />
                <ConditionBadge label="현장 설명" value={detail.eligibility.isSiteExplanationRequired ? "필요" : "불필요"} />
                <ConditionBadge label="내역 입찰" value={detail.eligibility.isDetailedBid ? "해당" : "해당 없음"} />
                <ConditionBadge label="실적 경쟁" value={presentBooleanMetadata(detail.eligibility.performanceCompetition, "해당", "해당 없음")} />
                <ConditionBadge label="제조 제한" value={presentBooleanMetadata(detail.eligibility.manufacturingRestriction, "요구", "미요구")} />
                <ConditionBadge label="상호시장 진출" value={presentBooleanMetadata(detail.eligibility.mutualMarketEntry, "해당", "해당 없음")} />
              </div>
            </BidDetailCard>

            <BidDetailCard title="발주기관">
              <BidDetailInfoGrid
                items={[
                  { label: "기관명", value: detail.agencies.noticeAgency.name ?? "미제공" },
                  { label: "수요기관", value: detail.agencies.demandAgency.name ?? "미제공" },
                  { label: "담당자", value: detail.agencies.noticeAgency.officerName ?? "미제공" },
                  { label: "연락처", value: detail.agencies.noticeAgency.officerPhone ?? "미제공" },
                  { label: "이메일", value: detail.agencies.noticeAgency.officerEmail ?? detail.agencies.demandAgency.officerEmail ?? "미제공" },
                ]}
              />
            </BidDetailCard>

            <BidDetailSections
              bidNoticeId={detail.id}
              noticeStatus={detail.header.status}
              returnTo={returnTo}
              selectedBidClsfcNo={selectedBidClsfcNo}
            />

            <BidDetailCard title="데이터 수집 안내">
              <BidDetailInfoGrid
                items={[
                  { label: "기준일", value: formatDate(detail.header.noticeChangedAt ?? detail.schedule.noticePublishedAt) },
                  { label: "수집일", value: formatDateTime(lastCollectedAt) },
                  {
                    label: "참조번호",
                    value: detail.header.noticeUrl ? (
                      <a className="text-primary-500 hover:underline" href={detail.header.noticeUrl} rel="noreferrer" target="_blank">
                        원본공고
                      </a>
                    ) : detail.header.referenceNumber ?? `${detail.sourceKey.bidNtceNo}-${detail.sourceKey.bidNtceOrd}`,
                  },
                ]}
              />
            </BidDetailCard>
          </main>

          <aside className="sticky top-5 rounded-[16px] border border-grayscale-200 bg-white p-6 text-center">
            <Image alt="" aria-hidden className="mx-auto size-16" height={64} src="/icon/24dp/calendar_alarm.svg" width={64} />
            <p className="mt-4 break-keep text-grayscale-800 type-body-2">
              현재 보시는 공고가 마음에 드셨다면<br />중요한 일정 알림을 켜두세요!
            </p>
            <div className="mt-5 flex items-center justify-between gap-3 border-y border-grayscale-200 py-4">
              <span className="inline-flex items-center gap-2 text-grayscale-600 type-body-7">
                <Image alt="" aria-hidden height={20} src="/icon/24dp/clock_pri.svg" width={20} />
                입찰마감
              </span>
              <strong className="text-grayscale-800 type-body-2">{deadline.value}</strong>
            </div>
            <ButtonLink className="mt-4 w-full" href="/auth" size="lg" variant="primary">
              공고 알림받기
            </ButtonLink>
          </aside>
        </div>
      </div>

      <a
        aria-label="페이지 맨 위로"
        className="fixed bottom-8 right-8 inline-flex size-12 items-center justify-center rounded-full bg-grayscale-800 text-white shadow-lg transition hover:bg-grayscale-900"
        href="#bid-detail-top"
      >
        <UpArrowIcon aria-hidden className="size-5" />
      </a>
    </div>
  );
}

function ConditionItem({ label, value }: { readonly label: string; readonly value: string }) {
  return (
    <div className="rounded-[12px] bg-grayscale-50 p-4">
      <p className="text-grayscale-500 type-body-8">{label}</p>
      <p className="mt-2 font-semibold text-primary-500 type-body-7">{value}</p>
    </div>
  );
}

function ConditionBadge({ label, value }: { readonly label: string; readonly value: string }) {
  return (
    <span className="rounded-full bg-grayscale-100 px-3 py-1.5 text-grayscale-600 type-body-8">
      {label} · {value}
    </span>
  );
}

function latestDate(values: readonly (string | null)[]): string | null {
  return values
    .filter((value): value is string => value !== null)
    .sort((left, right) => new Date(left).getTime() - new Date(right).getTime())
    .at(-1) ?? null;
}
