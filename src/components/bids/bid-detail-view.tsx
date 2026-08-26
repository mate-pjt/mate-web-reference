import Link from "next/link";

import { InfoIcon, LeftArrowIcon, ShortcutIcon } from "@/components/icons";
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
  formatDateTime,
  presentAmountByAvailability,
  presentBaseAmount,
  presentBooleanMetadata,
  presentCollectionState,
  presentIndustries,
  presentRegion,
} from "./bid-detail-presentation";
import { BidDetailSections } from "./bid-detail-sections";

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
  const typeTone = {
    CONSTRUCTION: "bg-[#e9f8ee] text-[#199447]",
    SERVICE: "bg-primary-100 text-primary-500",
    GOODS: "bg-[#fff4e8] text-[#f07818]",
  }[detail.header.bidType];

  return (
    <div className="min-h-[calc(100dvh-56px)] bg-grayscale-50 px-6 py-8">
      <div className="mx-auto max-w-[1120px]">
        <div className="mb-5 flex items-center justify-between gap-3">
          <Link className="inline-flex items-center gap-1 text-grayscale-500 hover:text-grayscale-700 type-body-7" href={returnTo}>
            <LeftArrowIcon aria-hidden className="size-4" />
            입찰공고 목록
          </Link>
          {detail.header.noticeUrl ? (
            <a className="inline-flex items-center gap-1 text-grayscale-500 hover:text-primary-500 type-body-7" href={detail.header.noticeUrl} rel="noreferrer" target="_blank">
              나라장터 원문
              <ShortcutIcon aria-hidden className="size-4" />
            </a>
          ) : null}
        </div>

        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_260px]">
          <main className="min-w-0 space-y-4">
            <section className="rounded-[16px] border border-grayscale-200 bg-white p-6">
              <p className="text-primary-500 type-body-8">
                {detail.sourceKey.bidNtceNo}-{detail.sourceKey.bidNtceOrd}
              </p>
              <h1 className="mt-3 text-grayscale-900 type-heading-6">{title}</h1>
              <div className="mt-4 flex flex-wrap gap-2">
                <span className={`rounded-[6px] px-2 py-1 type-body-7 ${typeTone}`}>
                  {bidTypeLabels[detail.header.bidType]}
                </span>
                <span className="rounded-[6px] bg-grayscale-100 px-2 py-1 text-grayscale-600 type-body-7">
                  {bidStatusLabels[detail.header.status]}
                </span>
                {detail.header.status !== "NORMAL" && detail.header.changeReason ? (
                  <span className="rounded-[6px] bg-[#fff4f4] px-2 py-1 text-[#c63f3f] type-body-7">
                    {detail.header.changeReason}
                  </span>
                ) : null}
              </div>
            </section>

            <BidDetailCard title="기본정보">
              <BidDetailInfoGrid
                items={[
                  { label: "공고일", value: formatDateTime(detail.schedule.noticePublishedAt) },
                  { label: "입찰 시작", value: formatDateTime(detail.schedule.bidBeginAt) },
                  { label: "입찰 마감", value: formatDateTime(detail.schedule.bidCloseAt) },
                  { label: "참가자격등록 마감", value: formatDateTime(detail.schedule.bidQualificationRegistrationDeadlineAt) },
                  { label: "개찰일", value: formatDateTime(detail.schedule.openAt) },
                  { label: "발주 지역", value: detail.agencies.orderingRegionName ?? "미제공" },
                ]}
              />
            </BidDetailCard>

            <div className="grid gap-4 sm:grid-cols-2">
              <BidDetailCard title="금액정보">
                <BidDetailInfoGrid
                  columns={2}
                  items={[
                    { label: "예산금액", value: formatAmount(detail.amount.budgetAmount) },
                    { label: "추정가격", value: formatAmount(detail.amount.estimatedPrice) },
                    { label: "사업금액", value: presentAmountByAvailability(detail.amount.projectAmount, detail.amount.projectAmountAvailability) },
                    { label: "기초금액", value: <span className="text-primary-500">{presentBaseAmount(detail)}</span> },
                    { label: "낙찰하한율", value: detail.amount.lowerBoundRate === null ? "-" : `${detail.amount.lowerBoundRate}%` },
                    { label: "가격결정방법", value: detail.amount.priceDecisionMethod ?? "미제공" },
                  ]}
                />
              </BidDetailCard>
              <BidDetailCard title="입찰정보">
                <BidDetailInfoGrid
                  columns={2}
                  items={[
                    { label: "입찰방법", value: detail.procedure.bidMethod ?? "미제공" },
                    { label: "계약방법", value: detail.procedure.contractMethod ? contractMethodLabels[detail.procedure.contractMethod] : "미제공" },
                    { label: "낙찰방법", value: detail.procedure.successfulBidMethod ?? "미제공" },
                    { label: "재입찰", value: presentBooleanMetadata(detail.procedure.rebidAllowed, "허용", "허용 안 함") },
                    { label: "국제입찰", value: presentBooleanMetadata(detail.procedure.internationalBid, "대상", "대상 아님") },
                    { label: "공동수급", value: detail.jointSupply.methodName ?? "해당 없음" },
                  ]}
                />
              </BidDetailCard>
            </div>

            <BidDetailCard
              description="공고가 제공하는 구조화된 조건만 표시합니다. 긴 자격사항 원문은 포함하지 않습니다."
              title="참여 조건"
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <ConditionGroup label="참가 지역" state={presentCollectionState(detail.eligibility.participationRegionCollectionState)} values={[presentRegion(detail)]} />
                <ConditionGroup label="업종 및 대체 허용 업종" state={presentCollectionState(detail.eligibility.licenseLimitCollectionState)} values={presentIndustries(detail)} />
              </div>
              <BidDetailInfoGrid
                columns={3}
                items={[
                  { label: "PQ 심사", value: detail.eligibility.isPqRequired ? "필요" : "비대상" },
                  { label: "현장 설명", value: detail.eligibility.isSiteExplanationRequired ? "필요" : "불필요" },
                  { label: "내역 입찰", value: detail.eligibility.isDetailedBid ? "해당" : "해당 없음" },
                  { label: "실적 경쟁", value: presentBooleanMetadata(detail.eligibility.performanceCompetition, "해당", "해당 없음") },
                  { label: "제조 제한", value: presentBooleanMetadata(detail.eligibility.manufacturingRestriction, "요구", "미요구") },
                  { label: "상호시장 진출", value: presentBooleanMetadata(detail.eligibility.mutualMarketEntry, "해당", "해당 없음") },
                ]}
              />
            </BidDetailCard>

            <BidDetailCard title="발주기관">
              <BidDetailInfoGrid
                items={[
                  { label: "기관명", value: detail.agencies.noticeAgency.name ?? "미제공" },
                  { label: "담당자", value: detail.agencies.noticeAgency.officerName ?? "미제공" },
                  { label: "전화번호", value: detail.agencies.noticeAgency.officerPhone ?? "미제공" },
                  { label: "이메일", value: detail.agencies.noticeAgency.officerEmail ?? detail.agencies.demandAgency.officerEmail ?? "미제공" },
                  { label: "수요기관", value: detail.agencies.demandAgency.name ?? "미제공" },
                  { label: "채권자명", value: detail.procedure.bidSecurityCreditorName ?? "미제공" },
                ]}
              />
            </BidDetailCard>

            <BidDetailSections
              bidNoticeId={detail.id}
              bidType={detail.header.bidType}
              noticeStatus={detail.header.status}
              returnTo={returnTo}
              selectedBidClsfcNo={selectedBidClsfcNo}
            />

            <BidDetailCard title="데이터 수집 안내">
              <div className="flex items-start gap-3 rounded-[12px] bg-grayscale-50 p-4">
                <InfoIcon aria-hidden className="mt-0.5 size-5 shrink-0 text-grayscale-500" />
                <p className="text-grayscale-600 type-body-7">
                  아직 수집하지 않았거나 처리 중인 값은 <strong>확인 중</strong>, 원문에 공개되지 않은 값은 <strong>미공개</strong>, 수집 실패는 <strong>확인 필요</strong>로 구분해 표시합니다.
                </p>
              </div>
            </BidDetailCard>
          </main>

          <aside className="sticky top-5 rounded-[16px] border border-grayscale-200 bg-white p-6 text-center">
            <div aria-hidden className="mx-auto flex size-14 items-center justify-center rounded-full bg-primary-100 text-2xl">🔒</div>
            <p className="mt-4 text-grayscale-800 type-body-2">내 회사에 딱 맞는 공고와 알림을 받아보세요</p>
            <div className="mt-5 rounded-[12px] bg-grayscale-50 px-4 py-3">
              <p className="text-grayscale-500 type-body-8">{deadline.label}</p>
              <p className="mt-1 text-primary-500 type-body-1">{deadline.value}</p>
            </div>
            <ButtonLink className="mt-4 w-full" href="/auth" size="lg" variant="primary">
              로그인하고 알림받기
            </ButtonLink>
          </aside>
        </div>
      </div>
    </div>
  );
}

function ConditionGroup({
  label,
  state,
  values,
}: {
  readonly label: string;
  readonly state: string;
  readonly values: readonly string[];
}) {
  return (
    <div className="rounded-[12px] bg-grayscale-50 p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-grayscale-700 type-body-2">{label}</h3>
        <span className="text-grayscale-500 type-body-8">{state}</span>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {values.map((value) => (
          <span className="rounded-[6px] border border-grayscale-200 bg-white px-2 py-1 text-grayscale-700 type-body-7" key={value}>
            {value}
          </span>
        ))}
      </div>
    </div>
  );
}
