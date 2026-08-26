"use client";

import Link from "next/link";
import { useEffect, useEffectEvent, useState, type ReactNode } from "react";

import { ClipIcon } from "@/components/icons";
import type {
  BidAttachmentListApiResponse,
  BidBaseAmountSectionApiResponse,
  BidConstructionCapabilityApiResponse,
  BidPurchaseItemSectionApiResponse,
  BidResultSectionApiResponse,
  RelatedBidNoticeApiResponse,
} from "@/data/bids/detail-api-types";
import {
  bidAttachmentContentUrl,
  loadBidAttachments,
  loadBidBaseAmounts,
  loadBidConstructionCapabilityLimits,
  loadBidPurchaseItems,
  loadBidResults,
  loadRelatedBidNotices,
} from "@/data/bids/detail-reader";

import { BidDetailCard, BidDetailInfoGrid, BidDetailState } from "./bid-detail-layout";
import {
  appendCollectionState,
  bidTypeLabels,
  formatAmount,
  formatDate,
  formatDateTime,
  formatNumber,
  formatPercent,
  presentAmountByAvailability,
} from "./bid-detail-presentation";

type Props = {
  readonly bidNoticeId: number;
  readonly bidType: "CONSTRUCTION" | "SERVICE" | "GOODS";
  readonly noticeStatus: "NORMAL" | "MODIFIED" | "CANCELLED" | "REBID";
  readonly selectedBidClsfcNo?: string;
  readonly returnTo: string;
};

export function BidDetailSections(props: Props) {
  const classificationKey = props.selectedBidClsfcNo ?? "NOTICE";
  const attachments = useBidSection<BidAttachmentListApiResponse>(
    `${props.bidNoticeId}:attachments`,
    (signal) => loadBidAttachments(props.bidNoticeId, signal),
  );
  const baseAmounts = useBidSection<BidBaseAmountSectionApiResponse>(
    `${props.bidNoticeId}:${classificationKey}:base-amounts`,
    (signal) => loadBidBaseAmounts(props.bidNoticeId, props.selectedBidClsfcNo, signal),
  );
  const purchaseItems = useBidSection<BidPurchaseItemSectionApiResponse>(
    `${props.bidNoticeId}:${classificationKey}:purchase-items:${props.bidType}`,
    (signal) => loadBidPurchaseItems(props.bidNoticeId, props.selectedBidClsfcNo, signal),
    props.bidType !== "CONSTRUCTION",
  );
  const capabilityLimits = useBidSection<BidConstructionCapabilityApiResponse>(
    `${props.bidNoticeId}:construction-capability:${props.bidType}`,
    (signal) => loadBidConstructionCapabilityLimits(props.bidNoticeId, signal),
    props.bidType === "CONSTRUCTION",
  );
  const results = useBidSection<BidResultSectionApiResponse>(
    `${props.bidNoticeId}:${classificationKey}:results`,
    (signal) => loadBidResults(props.bidNoticeId, props.selectedBidClsfcNo, signal),
  );
  const related = useBidSection<RelatedBidNoticeApiResponse>(
    `${props.bidNoticeId}:${classificationKey}:related:${props.noticeStatus}`,
    (signal) => loadRelatedBidNotices(props.bidNoticeId, props.selectedBidClsfcNo, signal),
    props.noticeStatus !== "CANCELLED",
  );

  return (
    <>
      {props.bidType !== "CONSTRUCTION" ? (
        <PurchaseItemCard resource={purchaseItems} />
      ) : null}
      {props.bidType === "CONSTRUCTION" ? (
        <ConstructionCapabilityCard resource={capabilityLimits} />
      ) : null}
      <BaseAmountCard resource={baseAmounts} />
      <AttachmentCard bidNoticeId={props.bidNoticeId} resource={attachments} />
      <ResultCard resource={results} />
      {props.noticeStatus !== "CANCELLED" ? (
        <RelatedCard resource={related} returnTo={props.returnTo} />
      ) : null}
    </>
  );
}

type Resource<T> = {
  readonly data: T | null;
  readonly loading: boolean;
  readonly error: boolean;
  readonly retry: () => void;
};

function useBidSection<T>(
  key: string,
  loader: (signal: AbortSignal) => Promise<T>,
  enabled = true,
): Resource<T> {
  const loadLatest = useEffectEvent(loader);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{
    data: T | null;
    error: boolean;
    key: string | null;
    attempt: number;
  }>({
    data: null,
    error: false,
    key: null,
    attempt: -1,
  });

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    loadLatest(controller.signal).then(
      (data) => setState({ data, error: false, key, attempt }),
      (error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setState((current) => ({ ...current, error: true, key, attempt }));
      },
    );
    return () => controller.abort();
  }, [attempt, enabled, key]);

  if (!enabled) {
    return { data: null, loading: false, error: false, retry: () => undefined };
  }

  const currentRequestSettled = state.key === key && state.attempt === attempt;

  return {
    data: state.key === key ? state.data : null,
    loading: !currentRequestSettled,
    error: currentRequestSettled && state.error,
    retry: () => setAttempt((value) => value + 1),
  };
}

function PurchaseItemCard({ resource }: { readonly resource: Resource<BidPurchaseItemSectionApiResponse> }) {
  return (
    <BidDetailCard title="물품정보">
      <SectionBoundary resource={resource}>
        {(data) => {
          if (data.items.length === 0) {
            return <BidDetailState label={emptySectionLabel(data.sectionCollectionState, "공개된 품목정보가 없어요.")} />;
          }
          return (
            <>
              <BidDetailInfoGrid
                items={[
                  { label: "품목 수", value: `${formatNumber(data.summary.itemCount)}개` },
                  { label: "총 수량", value: formatNumber(data.summary.totalQuantity) },
                  { label: "총 금액", value: presentAmountByAvailability(data.summary.totalAmount, data.summary.totalAmountAvailability) },
                ]}
              />
              <div className="mt-5 overflow-x-auto rounded-[12px] border border-grayscale-200">
                <table className="w-full min-w-[720px] text-left">
                  <thead className="bg-grayscale-50 text-grayscale-500 type-body-8">
                    <tr><th className="px-4 py-3">품목</th><th className="px-4 py-3">규격</th><th className="px-4 py-3">수량</th><th className="px-4 py-3">단가</th><th className="px-4 py-3">납품 장소</th></tr>
                  </thead>
                  <tbody className="divide-y divide-grayscale-200 text-grayscale-700 type-body-7">
                    {data.items.map((item) => (
                      <tr key={`${item.bidClsfcNo}:${item.productSequenceNo}`}>
                        <td className="px-4 py-3">{item.detailedItemName ?? item.itemClassificationName ?? "미제공"}</td>
                        <td className="px-4 py-3">{item.specification ?? "미제공"}</td>
                        <td className="px-4 py-3">{formatNumber(item.quantity)} {item.unit ?? ""}</td>
                        <td className="px-4 py-3">{presentAmountByAvailability(item.unitPrice, item.unitPriceAvailability)}</td>
                        <td className="px-4 py-3">{item.deliveryPlace ?? "미제공"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          );
        }}
      </SectionBoundary>
    </BidDetailCard>
  );
}

function ConstructionCapabilityCard({ resource }: { readonly resource: Resource<BidConstructionCapabilityApiResponse> }) {
  return (
    <BidDetailCard title="시공능력 제한">
      <SectionBoundary resource={resource}>
        {(data) => data.limits.length === 0 ? (
          <BidDetailState label="시공능력평가금액 제한이 없어요." />
        ) : (
          <div className="space-y-3">
            {data.limits.map((limit) => (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] bg-grayscale-50 px-4 py-3" key={`${limit.groupNo}:${limit.sequenceNo}`}>
                <div>
                  <p className="text-grayscale-800 type-body-2">{limit.displaySubcategoryName ?? limit.matchedIndustry?.name ?? limit.rawIndustryName}</p>
                  <p className="mt-1 text-grayscale-500 type-body-8">업종코드 {limit.matchedIndustry?.code ?? limit.rawIndustryCode}</p>
                </div>
                <strong className="text-primary-500 type-body-2">{formatAmount(limit.requiredAmountKrw)} 이상</strong>
              </div>
            ))}
          </div>
        )}
      </SectionBoundary>
    </BidDetailCard>
  );
}

function BaseAmountCard({ resource }: { readonly resource: Resource<BidBaseAmountSectionApiResponse> }) {
  return (
    <BidDetailCard title="기초금액 상세">
      <SectionBoundary resource={resource}>
        {(data) => data.items.length === 0 ? (
          <BidDetailState label={emptySectionLabel(data.sectionCollectionState, data.publicationStatus === "UNCHECKED" ? "기초금액이 아직 공개되지 않았어요." : "공개된 기초금액이 없어요.")} />
        ) : (
          <div className="space-y-4">
            {data.items.map((item, index) => (
              <div className="rounded-[12px] bg-grayscale-50 p-4" key={item.bidClsfcNo ?? `notice-${index}`}>
                <BidDetailInfoGrid
                  items={[
                    { label: "입찰분류", value: item.bidClsfcNo ? `${item.bidClsfcNo}분류` : "공고 전체" },
                    { label: "기초금액", value: item.baseAmount === null ? availabilityLabel(item.availability) : appendCollectionState(formatAmount(item.baseAmount), data.sectionCollectionState) },
                    { label: "평가 기준금액", value: formatAmount(item.evaluationBaseAmount) },
                    { label: "순공사비", value: formatAmount(item.pureConstructionCost) },
                    { label: "예비가격 범위", value: item.reservePriceRangeBeginRate === null || item.reservePriceRangeEndRate === null ? "미제공" : `${item.reservePriceRangeBeginRate}% ~ ${item.reservePriceRangeEndRate}%` },
                    { label: "공개 시각", value: formatDateTime(item.baseAmountOpenedAt) },
                  ]}
                />
              </div>
            ))}
          </div>
        )}
      </SectionBoundary>
    </BidDetailCard>
  );
}

function AttachmentCard({ bidNoticeId, resource }: { readonly bidNoticeId: number; readonly resource: Resource<BidAttachmentListApiResponse> }) {
  return (
    <BidDetailCard title={`첨부파일${resource.data ? ` ${resource.data.attachments.length}` : ""}`}>
      <SectionBoundary resource={resource}>
        {(data) => data.attachments.length === 0 ? (
          <BidDetailState label="첨부파일이 없어요." />
        ) : (
          <ul className="divide-y divide-grayscale-200 rounded-[12px] border border-grayscale-200">
            {data.attachments.map((attachment) => (
              <li className="flex flex-wrap items-center justify-between gap-3 px-4 py-3" key={attachment.attachmentId}>
                <span className="flex min-w-0 items-center gap-2 text-grayscale-700 type-body-7">
                  <ClipIcon aria-hidden className="size-4 shrink-0 text-grayscale-500" />
                  <span className="break-all">{attachment.fileName}</span>
                </span>
                <span className="flex shrink-0 gap-2">
                  {attachment.previewType !== "NONE" ? (
                    <a className="rounded-[8px] bg-grayscale-50 px-3 py-2 text-grayscale-600 hover:bg-grayscale-100 type-body-8" href={bidAttachmentContentUrl(bidNoticeId, attachment.attachmentId, "inline")} rel="noreferrer" target="_blank">미리보기</a>
                  ) : null}
                  <a className="rounded-[8px] bg-primary-100 px-3 py-2 text-primary-500 hover:bg-primary-200 type-body-8" href={bidAttachmentContentUrl(bidNoticeId, attachment.attachmentId, "attachment")}>다운로드</a>
                </span>
              </li>
            ))}
          </ul>
        )}
      </SectionBoundary>
    </BidDetailCard>
  );
}

function ResultCard({ resource }: { readonly resource: Resource<BidResultSectionApiResponse> }) {
  if (!resource.loading && !resource.error && resource.data?.results.length === 0 && resource.data.noticeLevelState === null) return null;
  return (
    <BidDetailCard title="개찰·낙찰 결과">
      <SectionBoundary resource={resource}>
        {(data) => data.results.length === 0 ? (
          <BidDetailState label={emptySectionLabel(data.sectionCollectionState, data.noticeLevelState?.resultStatus === "NOT_PUBLISHED" ? "개찰 결과가 아직 발표되지 않았어요." : "공개된 결과가 없어요.")} />
        ) : (
          <div className="space-y-4">
            {data.results.map((result) => (
              <div className="rounded-[12px] bg-grayscale-50 p-4" key={result.bidResultId}>
                <BidDetailInfoGrid
                  items={[
                    { label: "결과 상태", value: result.resultStatus },
                    { label: "개찰일", value: formatDateTime(result.actualOpenAt ?? result.plannedOpenAt) },
                    { label: "참여 업체", value: result.participantCount === null ? "미제공" : `${result.participantCount}개사` },
                    { label: "1순위 업체", value: result.openingFirstPlace?.companyName ?? result.winner?.companyName ?? "미제공" },
                    { label: "투찰률", value: formatPercent(result.openingFirstPlace?.bidRate ?? result.winner?.successfulBidRate ?? null) },
                    { label: "낙찰금액", value: formatAmount(result.winner?.successfulBidAmount ?? result.openingFirstPlace?.bidAmount ?? null) },
                  ]}
                />
              </div>
            ))}
          </div>
        )}
      </SectionBoundary>
    </BidDetailCard>
  );
}

function RelatedCard({ resource, returnTo }: { readonly resource: Resource<RelatedBidNoticeApiResponse>; readonly returnTo: string }) {
  if (!resource.loading && !resource.error && resource.data?.items.length === 0) return null;
  return (
    <BidDetailCard title="같은 업종 최근공고">
      <SectionBoundary resource={resource}>
        {(data) => (
          <div className="grid gap-3 sm:grid-cols-3">
            {data.items.map((item) => {
              const params = new URLSearchParams({ returnTo });
              if (item.bidClsfcNo) params.set("bidClsfcNo", item.bidClsfcNo);
              const title = item.bidClsfcNo && item.knownClassificationCount >= 2 ? `${item.noticeName} [${item.bidClsfcNo}분류]` : item.noticeName;
              return (
                <Link className="rounded-[12px] bg-grayscale-50 p-4 transition hover:bg-primary-100" href={`/bids/${item.bidNoticeId}?${params.toString()}`} key={`${item.bidNoticeId}:${item.bidClsfcNo ?? "NOTICE"}`}>
                  <span className="rounded-[6px] bg-white px-2 py-1 text-grayscale-600 type-body-8">{bidTypeLabels[item.bidType]}</span>
                  <h3 className="mt-3 line-clamp-2 text-grayscale-800 type-body-2">{title}</h3>
                  <p className="mt-3 text-grayscale-500 type-body-8">{item.participationRegionDisplayName ?? "발주 지역 미제공"}</p>
                  <p className="mt-1 text-grayscale-500 type-body-8">{formatDate(item.noticePublishedAt)}</p>
                  <p className="mt-3 text-grayscale-700 type-body-7">사업금액 {presentAmountByAvailability(item.projectAmount, item.projectAmountAvailability)}</p>
                </Link>
              );
            })}
          </div>
        )}
      </SectionBoundary>
    </BidDetailCard>
  );
}

function SectionBoundary<T>({
  resource,
  children,
}: {
  readonly resource: Resource<T>;
  readonly children: (data: T) => ReactNode;
}) {
  if (resource.loading && !resource.data) return <BidDetailState label="정보를 불러오는 중이에요." />;
  if (resource.error && !resource.data) return <BidDetailState label="정보를 불러오지 못했어요." onRetry={resource.retry} />;
  if (!resource.data) return <BidDetailState label="표시할 정보가 없어요." />;
  return (
    <>
      {resource.error ? (
        <div className="mb-4 flex items-center justify-between rounded-[10px] bg-[#fff4f4] px-4 py-3 text-[#c63f3f] type-body-8">
          <span>갱신에 실패해 기존 정보를 표시하고 있어요.</span>
          <button className="font-semibold underline" onClick={resource.retry} type="button">다시 시도</button>
        </div>
      ) : null}
      {children(resource.data)}
    </>
  );
}

function emptySectionLabel(
  state: { readonly status: string; readonly freshness: string },
  emptyLabel: string,
): string {
  if (state.status === "PENDING" || state.status === "PROCESSING" || state.status === "NOT_REQUESTED") return "정보를 확인 중이에요.";
  if (state.status === "FAILED" || state.status === "PARTIALLY_FAILED") return "정보 확인이 필요해요.";
  return emptyLabel;
}

function availabilityLabel(availability: string): string {
  if (availability === "SOURCE_NOT_PROVIDED") return "미공개";
  if (availability === "NOT_APPLICABLE") return "해당 없음";
  if (availability === "INCOMPLETE_INPUT" || availability === "INVALID_SOURCE") {
    return "확인 필요";
  }
  return "확인 중";
}
