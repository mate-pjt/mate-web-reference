"use client";

import { useState } from "react";
import { BidDetailCard, BidDetailState } from "@/components/bids/bid-detail-layout";
import { useBidSection } from "@/components/bids/use-bid-section";
import { InfoIcon } from "@/components/icons";
import { fieldClass } from "@/components/ui/reference-controls";
import { loadMyCompanyOpening, loadOpeningForecast, loadOpeningSummary } from "@/data/bid-analysis/opening-reader";
import type { OpeningAnalysisStatus } from "@/data/bid-analysis/opening-types";
import type { BidResultSectionApiResponse } from "@/data/bids/detail-api-types";
import { CombinationGuideDialog } from "./combination-guide-dialog";
import { OpeningAnalysis } from "./opening-analysis-card";
import { useMemberSection } from "./use-member-section";

const unavailableReason: Partial<Record<OpeningAnalysisStatus, string>> = {
  RESERVE_PRICE_MISSING: "예비가격 15개가 공개되지 않아 추첨을 다시 계산할 수 없어요. 예비가격 추첨을 하지 않는 공고일 수도 있어요.",
  PARTICIPANT_MISSING: "가격으로 겨룬 업체가 아직 공개되지 않았어요.",
  LOWER_LIMIT_MISSING: "공고에 낙찰하한율이 없어서 탈락선을 정할 수 없어요.",
  A_VALUE_UNKNOWN: "공사의 A값을 확인하지 못했어요. A값 없이 계산하면 순위가 달라져서 숫자를 보여 드리지 않아요.",
  RESULT_MISMATCH: "계산한 1순위가 나라장터 결과와 맞지 않아요. 저희가 모르는 규칙이 있는 개찰이라 숫자를 보여 드리지 않아요.",
} satisfies Record<Exclude<OpeningAnalysisStatus, "AVAILABLE">, string>;

/** 개찰 결과 아래의 분석 카드. 분류나 재입찰로 회차가 여러 개면 하나를 골라 본다. */
export function OpeningAnalysisSection({ bidNoticeId, results }: { readonly bidNoticeId: number; readonly results: BidResultSectionApiResponse["results"] }) {
  const [bidResultId, setBidResultId] = useState(results[0].bidResultId);
  const [guideOpen, setGuideOpen] = useState(false);
  const openingKey = { bidNoticeId, bidResultId };
  const summary = useBidSection(`${bidResultId}:analysis`, (signal) => loadOpeningSummary(openingKey, signal));
  const data = summary.data;
  const myCompany = useMemberSection(`${bidResultId}:my-company`, (accessToken, signal) => loadMyCompanyOpening(accessToken, openingKey, signal), data?.status === "AVAILABLE");
  const forecast = useBidSection(`${bidResultId}:forecast`, (signal) => loadOpeningForecast(openingKey, signal), data?.status === "AVAILABLE");
  return (
    <BidDetailCard title={(
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
        개찰 분석
        <button className="flex items-center gap-1 text-sm font-medium leading-5 text-grayscale-600" onClick={() => setGuideOpen(true)} type="button">
          <InfoIcon aria-hidden className="size-4" />1순위 조합이 뭐예요?
        </button>
      </span>
    )}>
      {guideOpen ? <CombinationGuideDialog onClose={() => setGuideOpen(false)} /> : null}
      {results.length > 1 ? (
        <select aria-label="분석할 회차" className={`${fieldClass} mb-6 max-w-72`} onChange={(event) => setBidResultId(Number(event.target.value))} value={bidResultId}>
          {results.map((result) => <option key={result.bidResultId} value={result.bidResultId}>분류 {result.bidClsfcNo} · 재입찰 회차 {result.rbidNo}</option>)}
        </select>
      ) : null}
      {myCompany.error ? <div className="mb-6"><BidDetailState label="우리 회사 결과를 불러오지 못했어요." onRetry={myCompany.retry} /></div> : null}
      {forecast.error ? <div className="mb-6"><BidDetailState label="AI 투찰가의 결과를 불러오지 못했어요." onRetry={forecast.retry} /></div> : null}
      {data?.competition
        ? <OpeningAnalysis competition={data.competition} draw={data.draw} forecast={forecast.data?.forecast ?? null} key={bidResultId} mine={myCompany.data?.company ?? null} openingKey={openingKey} />
        : data
          ? <BidDetailState label={unavailableReason[data.status] ?? "이 회차는 개찰 분석을 보여 드릴 수 없어요."} />
          : <BidDetailState label={summary.error ? "개찰 분석을 불러오지 못했어요." : "개찰을 분석하고 있어요."} onRetry={summary.error ? summary.retry : undefined} />}
    </BidDetailCard>
  );
}
