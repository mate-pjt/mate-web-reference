"use client";
import { BidMoneyAmount } from "./bid-detail-money";
import { BidCollectionStatus, collectionStatusText } from "./bid-collection-status";
import { BidResultPanel, firstPlaceWinner } from "./bid-result-panel";
import { FileDownloadLink } from "@/components/ui/file-download-link";
import { FilePreview } from "@/components/ui/file-preview";
import { BidOfficePreview } from "./bid-office-preview";
import { ReferenceDialog } from "@/components/ui/reference-dialog";
import { Pagination } from "@/components/ui/pagination";

import Link from "@/components/ui/fixture-link";
import { createContext, useContext, useEffect, useEffectEvent, useState, type ReactNode } from "react";

import { LimitIcon, ClipIcon, CompanyIcon, DownArrowIcon } from "@/components/icons";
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
  bidTypeLabels,
  formatAmount,
  formatDate,
  formatDateTime,
  formatPercent,
  formatNumber,
  presentAmountByAvailability,
} from "./bid-detail-presentation";

type Props = {
  readonly bidNoticeId: number;
  readonly noticeStatus: "NORMAL" | "MODIFIED" | "CANCELLED" | "REBID";
  readonly selectedBidClsfcNo?: string;
  readonly returnTo: string;
};

const BidBaseAmountsContext = createContext<Resource<BidBaseAmountSectionApiResponse> | null>(null);

/** 위쪽 기초금액 카드와 아래 세부정보 카드가 분류별 기초금액을 한 번만 조회해 함께 쓰게 한다. */
export function BidBaseAmountsProvider({ bidNoticeId, selectedBidClsfcNo, enabled = true, children }: {
  readonly bidNoticeId: number;
  readonly selectedBidClsfcNo?: string;
  readonly enabled?: boolean;
  readonly children: ReactNode;
}) {
  const resource = useBidSection<BidBaseAmountSectionApiResponse>(
    `${bidNoticeId}:${selectedBidClsfcNo ?? "NOTICE"}:base-amounts`,
    signal => loadBidBaseAmounts(bidNoticeId, selectedBidClsfcNo, signal),
    enabled,
  );
  return <BidBaseAmountsContext value={resource}>{children}</BidBaseAmountsContext>;
}

/** 고른 분류의 기초금액을 보여 준다. 분류를 하나로 정할 수 없으면 금액 대신 분류별 금액이 있는 곳을 안내한다. */
export function BidClassificationBaseAmount({ selectedBidClsfcNo }: { readonly selectedBidClsfcNo?: string }) {
  const resource = useContext(BidBaseAmountsContext);
  if (!resource?.data) return <BaseAmountNote>{resource?.error ? "금액을 불러오지 못했어요." : "불러오는 중이에요."}</BaseAmountNote>;
  const items = resource.data.items.filter(item => !selectedBidClsfcNo || item.bidClsfcNo === selectedBidClsfcNo);
  if (items.length > 1) return <BaseAmountNote>분류마다 달라요. 아래 기초금액 세부정보에서 확인해 주세요.</BaseAmountNote>;
  const item = items[0];
  return item ? <BidMoneyAmount value={item.baseAmount} fallback={presentAmountByAvailability(null, item.availability)} /> : "-";
}

function BaseAmountNote({ children }: { readonly children: ReactNode }) {
  return <span className="block text-sm font-medium leading-5 text-grayscale-600">{children}</span>;
}

export function BidDetailSections(props: Props) {
  const classificationKey = props.selectedBidClsfcNo ?? "NOTICE";
  const attachments = useBidSection<BidAttachmentListApiResponse>(
    `${props.bidNoticeId}:attachments`,
    (signal) => loadBidAttachments(props.bidNoticeId, signal),
  );
  const related = useBidSection<RelatedBidNoticeApiResponse>(
    `${props.bidNoticeId}:${classificationKey}:related:${props.noticeStatus}`,
    (signal) => loadRelatedBidNotices(props.bidNoticeId, props.selectedBidClsfcNo, signal),
    props.noticeStatus !== "CANCELLED",
  );

  return (
    <>
      <BaseAmountsCard />
      <AttachmentCard key={props.bidNoticeId} bidNoticeId={props.bidNoticeId} resource={attachments} />
      {props.noticeStatus !== "CANCELLED" ? (
        <RelatedCard resource={related} returnTo={props.returnTo} />
      ) : null}
    </>
  );
}

export function BidDetailResults({ bidNoticeId, selectedBidClsfcNo }: { bidNoticeId: number; selectedBidClsfcNo?: string }) {
  const results = useBidSection<BidResultSectionApiResponse>(
    `${bidNoticeId}:${selectedBidClsfcNo ?? "NOTICE"}:results`,
    signal => loadBidResults(bidNoticeId, selectedBidClsfcNo, signal),
  );
  if (!results.loading && !results.error && results.data?.results.length === 0 && !collectionStatusText(results.data.sectionCollectionState)) return null;
  return <ResultCard resource={results} />;
}

export function BidDetailItemSection({
  bidNoticeId,
  bidType,
  contractMethodLabel,
  selectedBidClsfcNo,
}: {
  readonly bidNoticeId: number;
  readonly bidType: "CONSTRUCTION" | "SERVICE" | "GOODS";
  readonly contractMethodLabel: string;
  readonly selectedBidClsfcNo?: string;
}) {
  const [page, setPage] = useState(0);
  const classificationKey = selectedBidClsfcNo ?? "NOTICE";
  const purchaseItems = useBidSection<BidPurchaseItemSectionApiResponse>(
    `${bidNoticeId}:${classificationKey}:purchase-items:${bidType}:${page}`,
    (signal) => loadBidPurchaseItems(bidNoticeId, selectedBidClsfcNo, signal, page),
    bidType !== "CONSTRUCTION",
  );
  const capabilityLimits = useBidSection<BidConstructionCapabilityApiResponse>(
    `${bidNoticeId}:construction-capability:${bidType}`,
    (signal) => loadBidConstructionCapabilityLimits(bidNoticeId, signal),
    bidType === "CONSTRUCTION",
  );

  return bidType === "CONSTRUCTION" ? (
    <ConstructionCapabilityCard resource={capabilityLimits} />
  ) : (
    <PurchaseItemCard contractMethodLabel={contractMethodLabel} resource={purchaseItems} page={page} onPageChange={setPage} />
  );
}

type Resource<T> = {
  readonly data: T | null;
  readonly loading: boolean;
  readonly error: boolean;
  readonly retry: () => void;
};

export function useBidSection<T>(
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
      (data) => { if (!controller.signal.aborted) setState({ data, error: false, key, attempt }); },
      (error: unknown) => {
        if (controller.signal.aborted || (error instanceof DOMException && error.name === "AbortError")) return;
        // 다시 시도가 실패하면 읽어 둔 값을 유지하되, 다른 공고나 분류의 값은 넘겨받지 않는다.
        setState((current) => ({ data: current.key === key ? current.data : null, error: true, key, attempt }));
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

function PurchaseItemCard({
  contractMethodLabel,
  resource,
  page,
  onPageChange,
}: {
  readonly contractMethodLabel: string;
  readonly resource: Resource<BidPurchaseItemSectionApiResponse>;
  readonly page: number;
  readonly onPageChange: (page: number) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const data = resource.data;
  if (!resource.loading && !resource.error && data?.status === "NO_ROWS"
    && data.sectionCollectionState.status === "SUCCEEDED" && data.sectionCollectionState.freshness === "CURRENT"
    && data.items.length === 0 && data.totalElements === 0 && data.summary.itemCount === 0) return null;
  return (
    <BidDetailCard title="품목정보">
      <SectionBoundary resource={resource}>
        {(data) => {
          if (data.items.length === 0) {
            return <BidDetailState label={emptySectionLabel(data.sectionCollectionState, "공개된 품목정보가 없어요.")} />;
          }
          return (
            <>
              <div className="rounded-xl bg-grayscale-50 px-4 py-6 text-center">
                <p className="text-base font-medium leading-[22px] text-grayscale-600">품목합계(수량*단가)</p>
                <strong className="mt-1 block text-xl font-bold leading-7 text-primary-400">
                  <BidMoneyAmount value={data.summary.totalAmount} fallback={presentAmountByAvailability(data.summary.totalAmount, data.summary.totalAmountAvailability)} />
                </strong>
              </div>
              <div className="mt-6"><BidDetailInfoGrid
                columns={4}
                items={[
                  { label: "계약방법", value: contractMethodLabel },
                  { label: "품목수", value: formatNumber(data.summary.itemCount) },
                  { label: "수량합계", value: formatNumber(data.summary.totalQuantity) },
                  {
                    label: "단가(최소~최대)",
                    value: data.summary.minUnitPrice === null || data.summary.maxUnitPrice === null
                      ? availabilityLabel(data.summary.unitPriceRangeAvailability)
                      : `${formatNumber(data.summary.minUnitPrice)} ~ ${formatNumber(data.summary.maxUnitPrice)}`,
                  },
                ]}
              /></div>
              {expanded ? <div>
                <div className="mt-6 overflow-x-auto">
                  <table className="w-full min-w-[740px] table-fixed border-separate border-spacing-0 text-left text-sm font-semibold text-grayscale-700">
                    <colgroup>{[60, 280, 60, 60, 140, 140].map((width, index) => <col key={index} style={{ width }} />)}</colgroup>
                    <thead className="h-11 text-grayscale-600">
                      <tr>{["No.", "품목", "수량", "단위", "단가(원)", "합계(원)"].map((label, index) => <th key={label} className={`px-2 font-medium ${index > 1 ? "text-right" : ""}`}>{label}</th>)}</tr>
                    </thead>
                    <tbody>
                      {data.items.map((item, index) => (
                        <tr className="h-20 odd:bg-grayscale-50 [&>td:first-child]:rounded-l-lg [&>td:last-child]:rounded-r-lg" key={`${item.bidClsfcNo}:${item.productSequenceNo}`}>
                          <td className="px-3 text-grayscale-600">{page * data.size + index + 1}.</td>
                          <td className="px-2" title={[item.specification, item.deliveryPlace].filter(Boolean).join(" · ")}>{item.detailedItemName ?? item.itemClassificationName ?? item.specification ?? "미제공"}</td>
                          <td className="px-2 text-right">{formatNumber(item.quantity)}</td>
                          <td className="px-2 text-right">{item.unit ?? "-"}</td>
                          <td className="px-2 text-right">{item.unitPrice === null ? availabilityLabel(item.unitPriceAvailability) : formatNumber(item.unitPrice)}</td>
                          <td className="px-2 text-right">{formatNumber(purchaseItemTotal(item))}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {data.totalPages > 1 ? <div className="mt-5 flex justify-center"><Pagination page={page + 1} totalPages={data.totalPages} onPageChange={value => onPageChange(value - 1)} /></div> : null}
              </div> : null}
              <button type="button" aria-expanded={expanded} onClick={() => setExpanded(value => !value)} className="-mb-2 mt-4 flex h-12 w-full items-center justify-center gap-1 text-sm font-medium leading-5 text-grayscale-600">
                {expanded ? "전체 품목 리스트 접기" : "전체 품목 리스트 보기"}
                <DownArrowIcon aria-hidden className={`size-4 ${expanded ? "rotate-180" : ""}`} />
              </button>
            </>
          );
        }}
      </SectionBoundary>
    </BidDetailCard>
  );
}

function purchaseItemTotal(item: BidPurchaseItemSectionApiResponse["items"][number]): number | null {
  if (item.quantity === null || item.unitPrice === null || item.unitPriceAvailability !== "PROVIDED") return null;
  const total = item.quantity * item.unitPrice;
  return Number.isFinite(total) && Math.abs(total) <= Number.MAX_SAFE_INTEGER ? total : null;
}

function ConstructionCapabilityCard({ resource }: { readonly resource: Resource<BidConstructionCapabilityApiResponse> }) {
  if (!resource.loading && !resource.error && resource.data?.limits.length === 0) return null;
  return (
    <BidDetailCard title="시공능력 제한">
      <SectionBoundary resource={resource}>
        {(data) => data.limits.length === 0 ? (
          <BidDetailState label="조회된 시공능력 제한 정보가 없어요." />
        ) : (
          <div className="space-y-3">
            {data.limits.map((limit) => (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] bg-grayscale-50 px-4 py-3" key={`${limit.groupNo}:${limit.sequenceNo}`}>
                <div>
                  <p className="text-grayscale-700 type-body-2">{limit.displaySubcategoryName ?? limit.matchedIndustry?.name ?? limit.rawIndustryName}</p>
                  <p className="mt-1 text-grayscale-500 type-body-8">업종코드 {limit.matchedIndustry?.code ?? limit.rawIndustryCode}</p>
                </div>
                <strong className="text-primary-500 type-body-2"><BidMoneyAmount value={limit.requiredAmountKrw} /> 이상</strong>
              </div>
            ))}
          </div>
        )}
      </SectionBoundary>
    </BidDetailCard>
  );
}

function AttachmentCard({ bidNoticeId, resource }: { readonly bidNoticeId: number; readonly resource: Resource<BidAttachmentListApiResponse> }) {
  const [preview, setPreview] = useState<BidAttachmentListApiResponse["attachments"][number] | null>(null);
  return (
    <BidDetailCard title={<span className="inline-flex items-center gap-2 text-[#343A40]"><span className="min-w-[63px]">첨부파일</span>{resource.data ? <span className="inline-flex size-6 items-center justify-center"><span className="flex h-5 min-w-5 items-center justify-center rounded-md bg-grayscale-50 px-1 text-sm font-medium leading-5 text-grayscale-700">{resource.data.attachments.length}</span></span> : null}</span>}>
      <SectionBoundary resource={resource}>
        {(data) => data.attachments.length === 0 ? (
          <BidDetailState label="첨부파일이 없어요." />
        ) : (
          <ul className="space-y-[10px]">
            {data.attachments.map((attachment) => (
              <li className="flex min-h-16 items-center gap-1 rounded-lg bg-grayscale-50 px-4 py-3" key={attachment.attachmentId}>
                <span className="flex min-w-0 flex-1 items-center gap-1 text-base font-medium leading-[22px] text-[#343A40]">
                  <ClipIcon aria-hidden className="size-5 shrink-0 text-grayscale-600" />
                  <span className="truncate" title={attachment.fileName}>{attachment.fileName}</span>
                </span>
                <span className="ml-1 flex shrink-0 gap-2">
                  {attachment.previewType !== "NONE" ? (
                    <button className="flex h-8 w-[73px] items-center justify-center rounded-lg border border-grayscale-200 bg-white text-sm font-medium text-grayscale-700 hover:bg-grayscale-100" onClick={() => setPreview(attachment)}>미리보기</button>
                  ) : null}
                  <FileDownloadLink download={attachment.fileName} className="flex h-8 w-[73px] items-center justify-center rounded-lg border border-grayscale-200 bg-white text-sm font-medium text-grayscale-700 hover:bg-grayscale-100 aria-disabled:opacity-40" href={bidAttachmentContentUrl(bidNoticeId, attachment.attachmentId, "attachment")}>다운로드</FileDownloadLink>
                </span>
              </li>
            ))}
          </ul>
        )}
      </SectionBoundary>
      {preview ? <ReferenceDialog wide title={preview.fileName} onClose={() => setPreview(null)} footer={<FileDownloadLink download={preview.fileName} className="rounded-lg bg-primary-400 px-5 py-3 text-sm text-white aria-disabled:opacity-40" href={bidAttachmentContentUrl(bidNoticeId, preview.attachmentId, "attachment")}>다운로드</FileDownloadLink>}>{preview.previewType === "PDF" || preview.previewType === "IMAGE" ? <FilePreview title={preview.fileName} url={bidAttachmentContentUrl(bidNoticeId, preview.attachmentId, "inline")} /> : preview.previewType === "HWPX" || preview.previewType === "SPREADSHEET" ? <BidOfficePreview key={preview.attachmentId} kind={preview.previewType} url={bidAttachmentContentUrl(bidNoticeId, preview.attachmentId, "inline")} /> : <p className="rounded-xl bg-grayscale-50 p-6">이 형식은 파일을 내려받아 확인해 주세요.</p>}</ReferenceDialog> : null}
    </BidDetailCard>
  );
}

function ResultCard({ resource }: { readonly resource: Resource<BidResultSectionApiResponse> }) {
  const data = resource.data;
  const singleAward = data?.results.length === 1 &&
    data.completeness === "RESULTS_AVAILABLE" && data.classificationStates.length <= 1 &&
    data.results[0].rbidNo === "000" && firstPlaceWinner(data.results[0]) !== null;
  return (
    <BidDetailCard title={singleAward ? "낙찰결과" : "개찰·낙찰 결과"}>
      <SectionBoundary resource={resource}>
        {(data) => data.results.length === 0 ? (
          <BidDetailState label={emptySectionLabel(data.sectionCollectionState, data.noticeLevelState?.resultStatus === "NOT_PUBLISHED" ? "개찰 결과가 아직 발표되지 않았어요." : "공개된 결과가 없어요.")} />
        ) : (
          <div className="space-y-4">
            {!singleAward && <p className="text-sm text-grayscale-600">{({ NOT_EVALUATED: "개찰 결과 확인 전", NOT_PUBLISHED: "개찰 결과 미발표", RESULTS_AVAILABLE: "공개된 개찰 결과" } as Record<string, string>)[data.completeness] ?? "개찰 결과 확인 중"}</p>}
            {data.classificationStates?.length && (!singleAward || data.classificationStates[0].completeness !== "RESULTS_AVAILABLE") ? <ul className="flex flex-wrap gap-2 text-xs text-grayscale-600">{data.classificationStates.map(state => <li className="rounded bg-grayscale-50 px-2 py-1" key={state.bidClsfcNo}>분류 {state.bidClsfcNo} · {state.completeness === "RESULTS_AVAILABLE" ? "결과 있음" : state.completeness === "NOT_PUBLISHED" ? "미발표" : "확인 전"}</li>)}</ul> : null}
            {data.results.map((result) => (
              <BidResultPanel key={result.bidResultId} bidNoticeId={data.bidNoticeId} result={result} singleAward={singleAward} />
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
    <BidDetailCard title={resource.data?.relationType === "DETAILED_ITEM" ? "같은 세부품목 최근공고" : resource.data?.relationType === "ITEM_CLASSIFICATION" ? "같은 품목분류 최근공고" : "같은업종 최근공고"}>
      <SectionBoundary resource={resource}>
        {(data) => (
          <div className="grid gap-[10px] sm:grid-cols-3">
            {data.items.map((item) => {
              const params = new URLSearchParams({ returnTo });
              if (item.bidClsfcNo) params.set("bidClsfcNo", item.bidClsfcNo);
              const title = item.bidClsfcNo && item.knownClassificationCount >= 2 ? `${item.noticeName} [${item.bidClsfcNo}분류]` : item.noticeName;
              return (
                <Link className="rounded-[12px] bg-grayscale-50 p-4 transition hover:bg-primary-100" href={`/bids/${item.bidNoticeId}?${params.toString()}`} key={`${item.bidNoticeId}:${item.bidClsfcNo ?? "NOTICE"}`}>
                  <span className={`inline-flex rounded-md px-2 py-1 text-xs font-medium leading-[17px] ${item.bidType === "GOODS" ? "bg-[#fff7ec] text-[#ea570b]" : item.bidType === "SERVICE" ? "bg-[#eeffeb] text-[#24c304]" : "bg-primary-100 text-primary-400"}`}>{bidTypeLabels[item.bidType]}</span>
                  <h3 className="mt-2 line-clamp-2 text-base font-bold leading-[22px] text-grayscale-800">{title}</h3>
                  <p className="mt-2 flex items-center gap-1 text-sm font-medium leading-5 text-grayscale-600">
                    <CompanyIcon aria-hidden className="size-4 shrink-0" />
                    {item.participationRegionDisplayName ?? "참가 지역 미제공"}
                  </p>
                  <p className="mt-1 flex items-center gap-1 text-sm font-medium leading-5 text-grayscale-600">
                    <LimitIcon aria-hidden className="size-4 shrink-0" />
                    {formatDate(item.noticePublishedAt)}
                  </p>
                  <p className="mt-4 text-sm font-medium leading-5"><span className="mr-1 text-grayscale-600">사업금액</span><span className="font-semibold text-grayscale-700">{presentAmountByAvailability(item.projectAmount, item.projectAmountAvailability)}</span></p>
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
      {hasCollectionState(resource.data) ? <BidCollectionStatus state={resource.data.sectionCollectionState} onRetry={resource.retry} /> : null}
      {children(resource.data)}
    </>
  );
}

function emptySectionLabel(
  state: { readonly status: string; readonly freshness: string },
  emptyLabel: string,
): string {
  const message = collectionStatusText(state as Parameters<typeof collectionStatusText>[0]);
  if (message) return message;
  return emptyLabel;
}

function availabilityLabel(availability: string): string {
  if (availability === "SOURCE_NOT_PROVIDED") return "미공개";
  if (availability === "NOT_APPLICABLE") return "해당 없음";
  return "-";
}

function hasCollectionState(data: unknown): data is { sectionCollectionState: BidBaseAmountSectionApiResponse["sectionCollectionState"] } {
  return Boolean(data && typeof data === "object" && "sectionCollectionState" in data);
}
function BaseAmountsCard() {
  const resource = useContext(BidBaseAmountsContext);
  // 시안에 없는 카드라 보여 줄 세부 금액, 수집 안내, 조회 오류가 있을 때만 표시한다.
  if (!resource) return null;
  const { data, error } = resource;
  if (!error && !data?.items.length && !(data && collectionStatusText(data.sectionCollectionState))) return null;
  return <BidDetailCard title="기초금액 세부정보"><SectionBoundary resource={resource}>{data => !data.items.length ? <BidDetailState label={emptySectionLabel(data.sectionCollectionState, "공개된 기초금액 세부정보가 없어요.")} /> : <details><summary className="cursor-pointer text-sm text-primary-500">분류별 금액과 산정 정보 보기 ({data.items.length}개)</summary><div className="mt-4 space-y-5">{data.items.map((item, index) => <section key={item.bidClsfcNo ?? index} className="rounded-xl bg-grayscale-50 p-4"><h3 className="mb-3 font-semibold">{item.bidClsfcNo ? `분류 ${item.bidClsfcNo}` : "공고 금액"}</h3><BidDetailInfoGrid items={[
    { label: "기초금액", value: presentAmountByAvailability(item.baseAmount, item.availability) },
    { label: "평가 기준금액", value: formatAmount(item.evaluationBaseAmount) },
    { label: "순공사원가", value: formatAmount(item.pureConstructionCost) },
    { label: "가용금액", value: formatAmount(item.availableAmount) },
    { label: "예비가격 범위", value: `${formatPercent(item.reservePriceRangeBeginRate)} ~ ${formatPercent(item.reservePriceRangeEndRate)}` },
    { label: "난이도 계수", value: formatNumber(item.difficultyCoefficient) },
    { label: "기타경비율", value: formatPercent(item.otherGeneralExpenseBaseRate) },
    { label: "일반관리비율", value: formatPercent(item.generalManagementBaseRate) },
    { label: "이윤율", value: formatPercent(item.profitBaseRate) },
    { label: "노무비율", value: formatPercent(item.laborCostBaseRate) },
    { label: "환경보전비", value: formatAmount(item.environmentConservationCost) },
    { label: "하도급 지급보증 수수료", value: formatAmount(item.subcontractPaymentGuaranteeFee) },
    { label: "기초금액 공개일", value: formatDateTime(item.baseAmountOpenedAt) },
    { label: "원천 입력일", value: formatDateTime(item.sourceInputAt) },
    { label: "관측일", value: formatDateTime(item.observedAt) },
  ]} />{item.remark1 || item.remark2 ? <p className="mt-3 whitespace-pre-line text-sm">{[item.remark1, item.remark2].filter(Boolean).join("\n")}</p> : null}</section>)}</div></details>}</SectionBoundary></BidDetailCard>;
}
