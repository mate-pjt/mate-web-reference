import Link from "@/components/ui/fixture-link";
import { BidDetailMoneyMode, BidMoneyAmount } from "./bid-detail-money";
import { BidCollectionStatus } from "./bid-collection-status";

import {
  CompanyIcon,
  RightArrowIcon,
  ShortcutIcon,
} from "@/components/icons";
import { PageTopButton } from "@/components/ui/figma-page";
import { BidAlertSidebar } from "./bid-alert-sidebar";
import type { PublicBidDetailApiResponse } from "@/data/bids/detail-api-types";

import { BidDetailCorrectionRounds } from "./bid-detail-correction-rounds";
import { BidDetailCard, BidDetailInfoGrid } from "./bid-detail-layout";
import {
  bidStatusLabels,
  bidTypeLabels,
  buildBidDetailTitle,
  contractMethodLabels,
  correctionBadgeLabel,
  formatDate,
  formatDateTime,
  hasClassificationBaseAmount,
  presentBaseAmount,
  presentBooleanMetadata,
  presentIndustries,
  presentRegion,
} from "./bid-detail-presentation";
import { BidBaseAmountsProvider, BidClassificationBaseAmount, BidDetailItemSection, BidDetailResults, BidDetailSections } from "./bid-detail-sections";
import { BidDetailShareButton } from "./bid-detail-share-button";
import { BidPriceSection } from "@/features/bid-analysis/bid-price-section";

type BidDetailViewProps = {
  readonly detail: PublicBidDetailApiResponse;
  readonly returnTo: string;
  readonly preview?: boolean;
  readonly previewAlert?: { active: boolean; onChange: (active: boolean) => void };
  readonly supplementaryContent?: React.ReactNode;
};

export function BidDetailView(props: BidDetailViewProps) {
  return (
    <BidBaseAmountsProvider
      bidNoticeId={props.detail.id}
      selectedBidClsfcNo={props.detail.classificationContext.selectedBidClsfcNo ?? undefined}
      enabled={!props.preview}
    >
      <BidDetailContent {...props} />
    </BidBaseAmountsProvider>
  );
}

function BidDetailContent({ detail, returnTo, preview = false, previewAlert, supplementaryContent }: BidDetailViewProps) {
  const title = buildBidDetailTitle(detail);
  const selectedBidClsfcNo = detail.classificationContext.selectedBidClsfcNo ?? undefined;
  const contractMethod = detail.procedure.contractMethod
    ? contractMethodLabels[detail.procedure.contractMethod]
    : "미제공";
  const typeTone = {
    CONSTRUCTION: "bg-primary-100 text-primary-400",
    SERVICE: "bg-[#eeffeb] text-[#24c304]",
    GOODS: "bg-[#fff7ec] text-[#ea570b]",
  }[detail.header.bidType];
  // 개찰 분석은 수요기관 이름으로 모은다. 수요기관이 없는 공고만 공고기관 이름을 쓴다.
  const analyzedAgency = detail.agencies.demandAgency.name || detail.agencies.noticeAgency.name;
  const lastCollectedAt = latestDate([
    detail.amount.baseAmountCollectionState.lastSuccessfulAt,
    detail.amount.aValueCollectionState.lastSuccessfulAt,
    detail.eligibility.licenseLimitCollectionState.lastSuccessfulAt,
    detail.eligibility.participationRegionCollectionState.lastSuccessfulAt,
  ]);

  return (
    <div className="min-h-[calc(100dvh-56px)] bg-grayscale-50 px-6 pb-20 pt-[30px] max-sm:[&:has(aside_[role=status])>button]:invisible" id="bid-detail-top">
      <BidDetailMoneyMode>
        <nav aria-label="현재 위치" className="mb-4 flex h-6 items-center gap-1 text-base font-medium leading-[22px] text-grayscale-600">
          <Link className="hover:text-primary-500" href={returnTo}>입찰공고</Link>
          <RightArrowIcon aria-hidden className="size-4" />
          <strong className="text-grayscale-700">입찰공고 상세</strong>
        </nav>

        <div className="grid items-start justify-center gap-4 xl:grid-cols-[minmax(0,792px)_372px] has-[[data-bid-results=true]]:xl:grid-cols-1">
          <main className="min-w-0 space-y-4">
            <section className="rounded-[20px] bg-white p-6 shadow-[0_0_20px_rgba(0,0,0,0.02)]">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-primary-400 text-sm font-semibold leading-5">
                    {detail.sourceKey.bidNtceNo}-{detail.sourceKey.bidNtceOrd}
                  </p>
                  <h1 className="mt-2 break-keep text-[20px] font-bold leading-7 text-grayscale-800">{title}</h1>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {detail.header.noticeUrl ? (
                    <a
                      aria-label="나라장터 원문 열기"
                      className="inline-flex size-6 items-center justify-center rounded text-grayscale-600 transition hover:bg-grayscale-100 hover:text-grayscale-700"
                      href={detail.header.noticeUrl}
                      rel="noreferrer"
                      target="_blank"
                      title="나라장터 원문 열기"
                    >
                      <ShortcutIcon aria-hidden className="size-6" />
                    </a>
                  ) : null}
                  <BidDetailShareButton title={title} />
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <span className={`rounded-[6px] px-2 py-1 text-sm font-semibold leading-5 ${typeTone}`}>
                  {bidTypeLabels[detail.header.bidType]}
                </span>
                {detail.header.status === "MODIFIED" ? (
                  <span className="rounded-md bg-[#fff7ec] px-2 py-1 text-sm font-semibold leading-5 text-[#e89300]" title={detail.header.changeReason ?? undefined}>
                    {correctionBadgeLabel(detail.sourceKey.bidNtceOrd)}
                    {detail.header.changeReason ? <span className="sr-only"> 변경 사유: {detail.header.changeReason}</span> : null}
                  </span>
                ) : detail.header.status !== "NORMAL" ? (
                  <span className="rounded-[6px] bg-[#fff4f4] px-2 py-1 text-[#c63f3f] type-body-8">
                    {bidStatusLabels[detail.header.status]}
                    {detail.header.changeReason ? ` · ${detail.header.changeReason}` : ""}
                  </span>
                ) : null}
              </div>
            </section>

            {!preview ? <BidDetailResults beforeResults={detail.header.status !== "CANCELLED" ? <BidPriceSection bidNoticeId={detail.id} /> : null} bidNoticeId={detail.id} selectedBidClsfcNo={selectedBidClsfcNo} /> : null}
            {!preview ? <BidDetailCorrectionRounds bidNoticeId={detail.id} returnTo={returnTo} /> : null}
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
              <a href="https://www.g2b.go.kr" target="_blank" rel="noreferrer" className="mt-6 flex h-[54px] items-center gap-1 rounded-lg bg-grayscale-50 px-4">
                <CompanyIcon aria-hidden className="size-5 shrink-0 text-grayscale-600" />
                <span className="flex flex-wrap items-center gap-0.5">
                  <strong className="w-14 text-base font-semibold leading-[22px] text-grayscale-800">나라장터</strong>
                  <span className="text-sm font-medium leading-5 text-grayscale-600">(국가종합전자조달시스템)</span>
                </span>
              </a>
            </BidDetailCard>

            <div className="grid gap-4 sm:grid-cols-3">
              {[{ label: "기초금액", value: !preview && hasClassificationBaseAmount(detail) ? <BidClassificationBaseAmount selectedBidClsfcNo={selectedBidClsfcNo} /> : <BidMoneyAmount value={detail.amount.basePrice} fallback={presentBaseAmount(detail)} /> }, { label: "추정가격", value: <BidMoneyAmount value={detail.amount.estimatedPrice} /> }, { label: "배정예산", value: <BidMoneyAmount value={detail.amount.budgetAmount} /> }].map((item, index) => <BidDetailCard key={item.label} title={item.label} className="min-h-[125px]"><p className={`break-words text-xl font-bold leading-7 ${index === 0 ? "text-primary-400" : "text-grayscale-800"}`}>{item.value}</p></BidDetailCard>)}
            </div>
            <BidDetailCard title="예가정보"><BidDetailInfoGrid items={[
              { label: "낙찰하한률", value: detail.amount.lowerBoundRate === null ? "-" : `${detail.amount.lowerBoundRate}%` },
              { label: "예가결정방법", value: detail.amount.priceDecisionMethod ?? "미제공" },
              { label: "순공사비", value: <BidMoneyAmount value={detail.amount.pureConstructionCost} /> },
            ]} /></BidDetailCard>

            {!preview ? <BidDetailItemSection key={`${detail.id}:${selectedBidClsfcNo ?? "NOTICE"}`}
              bidNoticeId={detail.id}
              bidType={detail.header.bidType}
              contractMethodLabel={contractMethod}
              selectedBidClsfcNo={selectedBidClsfcNo}
            /> : null}

            <BidDetailCard title="입찰조건 및 자격" className="!rounded-2xl">
              <div className="space-y-4">
                <div className="grid gap-4 p-4 sm:grid-cols-2">
                  <ConditionItem label="업종" value={presentIndustries(detail).join(", ")} primary />
                  <ConditionItem label="지역" value={<>{presentRegion(detail)}{detail.eligibility.isLocalRestricted ? <span className="ml-1.5 inline-flex h-[22px] items-center rounded bg-primary-100 px-1 align-top text-xs font-medium leading-[17px] text-primary-400">지역제한</span> : null}</>} />
                </div>
                <div className="grid gap-4 p-4 sm:grid-cols-2">
                  <ConditionItem label="입찰방식" value={detail.procedure.bidMethod ?? "미제공"} />
                  <ConditionItem label="계약방식" value={contractMethod} />
                  <ConditionItem label="결정방법" value={<span className="flex flex-wrap items-start gap-x-1">
                    <span>{detail.procedure.successfulBidMethod ?? detail.procedure.successfulBidMethodStandard ?? "미제공"}</span>
                    {detail.procedure.successfulBidMethod && detail.procedure.successfulBidMethodStandard && detail.procedure.successfulBidMethodStandard !== detail.procedure.successfulBidMethod ? <span className="text-sm font-medium leading-5 text-grayscale-600">{detail.procedure.successfulBidMethodStandard}</span> : null}
                  </span>} />
                  <ConditionItem label="업종제한" value={detail.eligibility.isIndustryRestricted ? "제한적용" : "제한없음"} />
                </div>
                <div className="rounded-xl bg-grayscale-50 p-4"><p className="text-sm font-semibold leading-5 text-grayscale-600">세부자격 및 제한조건</p><div className="mt-4 flex flex-wrap gap-2">
                  <ConditionBadge label="현장설명" value={detail.eligibility.isSiteExplanationRequired ? "필요" : "불필요"} />
                  <ConditionBadge label="PQ심사" value={detail.eligibility.isPqRequired ? "대상" : "비대상"} />
                  <ConditionBadge label="내역입찰" value={detail.eligibility.isDetailedBid ? "대상" : "비대상"} />
                  <ConditionBadge label="실적경쟁" value={presentBooleanMetadata(detail.eligibility.performanceCompetition, "대상", "비대상")} />
                  <ConditionBadge label="상호시장진출" value={presentBooleanMetadata(detail.eligibility.mutualMarketEntry, "해당", "해당없음")} />
                  {detail.header.bidType === "GOODS" ? <ConditionBadge label="제조제한" value={presentBooleanMetadata(detail.eligibility.manufacturingRestriction, "요구", "미요구")} /> : null}
                </div></div>
              </div>
            </BidDetailCard>

            <BidDetailCard title="발주기관">
              <BidDetailInfoGrid columns={2} items={[
                { label: "기관명", value: detail.agencies.noticeAgency.name ?? "미제공" },
                { label: "담당부서", value: "-" },
              ]} />
              <div className="mt-4"><BidDetailInfoGrid items={[
                { label: "담당자", value: <span className="text-grayscale-700">{detail.agencies.noticeAgency.officerName ?? "미제공"}</span> },
                { label: "연락처", value: detail.agencies.noticeAgency.officerPhone ?? "미제공" },
                { label: "이메일", value: detail.agencies.noticeAgency.officerEmail ?? detail.agencies.demandAgency.officerEmail ?? "미제공" },
              ]} /></div>
              {detail.agencies.demandAgency.name && detail.agencies.demandAgency.name !== detail.agencies.noticeAgency.name ? <p className="mt-4 text-sm text-grayscale-600">수요기관 · {detail.agencies.demandAgency.name}</p> : null}
              {analyzedAgency ? <Link className="mt-4 inline-block text-sm font-semibold leading-5 text-primary-500" href={`/analysis/agencies?keyword=${encodeURIComponent(analyzedAgency)}`}>이 기관의 개찰 분석 보기</Link> : null}
            </BidDetailCard>
            {detail.header.status === "MODIFIED" && (
              <BidDetailCard title="자격사항" className="group-has-[[data-bid-results=true]]/detail:hidden">
                <div className="rounded-xl bg-grayscale-50 p-4 text-sm font-medium leading-5 text-grayscale-600">
                  세부 자격사항은 원본 공고에서 확인해 주세요.
                  {detail.header.noticeUrl ? <a className="mt-4 block text-center text-primary-400" href={detail.header.noticeUrl} target="_blank" rel="noreferrer">원본 공고 확인하기</a> : null}
                </div>
              </BidDetailCard>
            )}

            {supplementaryContent ?? <BidDetailSections
              bidNoticeId={detail.id}
              noticeStatus={detail.header.status}
              returnTo={returnTo}
              selectedBidClsfcNo={selectedBidClsfcNo}
            />}

            <BidDetailCard title="데이터 수집안내">
              {!preview ? <><BidCollectionStatus state={detail.amount.baseAmountCollectionState} label="기초금액" /><BidCollectionStatus state={detail.eligibility.licenseLimitCollectionState} label="업종" /><BidCollectionStatus state={detail.eligibility.participationRegionCollectionState} label="지역" /></> : null}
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

          <BidAlertSidebar key={detail.id} preview={preview} previewActive={previewAlert?.active} onPreviewChange={previewAlert?.onChange} bidNoticeId={detail.id} closeAt={detail.schedule.bidCloseAt} />
        </div>
      </BidDetailMoneyMode>

      <PageTopButton />
    </div>
  );
}

function ConditionItem({ label, value, primary = false }: { readonly label: string; readonly value: React.ReactNode; readonly primary?: boolean }) {
  return <div><p className="text-sm font-medium leading-5 text-grayscale-600">{label}</p><p className={`mt-1 text-base font-bold leading-[22px] ${primary ? "text-primary-400" : "text-grayscale-800"}`}>{value}</p></div>;
}
function ConditionBadge({ label, value }: { readonly label: string; readonly value: string }) {
  return <span className="inline-flex h-8 items-center justify-center rounded-lg border border-grayscale-200 bg-white px-[11px] text-sm font-medium leading-5"><span className="mr-1 text-grayscale-600">{label}</span><span className="font-semibold text-grayscale-700">{value}</span></span>;
}

function latestDate(values: readonly (string | null)[]): string | null {
  return values
    .filter((value): value is string => value !== null)
    .sort((left, right) => new Date(left).getTime() - new Date(right).getTime())
    .at(-1) ?? null;
}
