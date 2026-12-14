"use client";
import Image from "@/components/ui/figma-image";
import { BidMoneyAmount } from "./bid-detail-money";
import { useEffect, useState } from "react";
import { DownArrowIcon, InfoIcon } from "@/components/icons";
import { ActionButton } from "@/components/ui/reference-controls";
import { ReferenceDialog } from "@/components/ui/reference-dialog";
import { fetchBidApiData } from "@/data/bids/api-client";
import type { BidResultSectionApiResponse } from "@/data/bids/detail-api-types";
import { formatAmount, formatDate, formatDateTime, formatPercent } from "./bid-detail-presentation";

export type ResultParticipant = { rank: string | null; companyName: string | null; ceoName: string | null; bidAt: string | null; bidRate: number | null; bidAmount: number | null; resultRemark: string | null };
type ParticipantPage = { participants: ResultParticipant[]; page: number; totalElements: number; totalPages: number; hasNext: boolean };
type Result = BidResultSectionApiResponse["results"][number];

export function firstPlaceWinner(result: Result) {
  return result.resultStatus === "AWARDED" && result.openingFirstPlaceIsWinner === true && result.openingFirstPlace
    ? result.winner ?? null
    : null;
}

export function BidResultPanel({ bidNoticeId, result, previewParticipants, singleAward = false }: {
  bidNoticeId: number;
  result: Result;
  previewParticipants?: ResultParticipant[];
  singleAward?: boolean;
}) {
  const [participants, setParticipants] = useState<ResultParticipant[]>(previewParticipants ?? []);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(result.participantCount ?? 0);
  const [more, setMore] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [loading, setLoading] = useState(!previewParticipants);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [winnerOpen, setWinnerOpen] = useState(false);
  useEffect(() => {
    if (previewParticipants) return;
    const controller = new AbortController();
    void fetchBidApiData(`/api/v1/bid-notices/${bidNoticeId}/bid-results/${result.bidResultId}/participants?page=${page}&size=50`, { signal: controller.signal }).then(raw => {
      if (controller.signal.aborted) return;
      const data = raw as ParticipantPage;
      if (!Array.isArray(data.participants)) throw new Error("INVALID_PARTICIPANTS");
      setParticipants(previous => page ? [...previous, ...data.participants] : data.participants); setTotal(data.totalElements); setMore(data.hasNext); setError("");
    }).catch(() => { if (!controller.signal.aborted) setError("참여업체를 불러오지 못했어요."); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [bidNoticeId, result.bidResultId, page, attempt, previewParticipants]);
  const firstPlace = result.openingFirstPlace ?? participants.find(p => p.rank === "1");
  const winner = firstPlaceWinner(result);
  const podium = [participants.find(p => p.rank === "2"), firstPlace, participants.find(p => p.rank === "3")];
  const firstShownAbove = winner !== null && !more && participants.length === total && total > 1 && total <= 5 &&
    participants.every((participant, index) => participant.rank === String(index + 1));
  const displayedParticipants = firstShownAbove ? participants.slice(1) : participants;
  const topFive = firstShownAbove && total === 5;
  // 원문 비고에는 심사 안내도 들어와서 시안의 2~5위가 모두 정상일 때만 시안 열 이름을 쓴다.
  const allNormal = topFive && displayedParticipants.every(p => p.resultRemark === "정상");
  const status = ({ NOT_PUBLISHED: "미발표", OPENED: "개찰", AWARD_PENDING: "낙찰자 결정 중", AWARDED: "낙찰", UNSUCCESSFUL: "유찰", REBID: "재입찰" } as Record<string, string>)[result.resultStatus] ?? "결과 확인 중";
  return <section data-bid-results="true" className="flex min-w-0 flex-col gap-6">
    <div className={singleAward ? "sr-only" : "flex flex-wrap items-center justify-between gap-3"}>
      <h3 className="text-sm font-semibold text-grayscale-600">분류 {result.bidClsfcNo} · 재입찰 회차 {result.rbidNo} · {status}</h3>
      {result.winner && !singleAward ? <button type="button" onClick={() => setWinnerOpen(true)} className="text-sm font-semibold text-primary-500">낙찰업체 상세 ›</button> : null}
    </div>
    {result.openingResultMessage ? <p className="text-sm text-grayscale-600">{result.openingResultMessage}</p> : null}
    {result.failing ? <p className="rounded-lg bg-red-50 p-4 text-sm text-danger">유찰 · {result.failing.reason ?? "유찰 사유가 제공되지 않았어요."}</p> : null}
    {result.rebid ? <p className="rounded-lg bg-primary-100 p-4 text-sm">재입찰 마감 {formatDateTime(result.rebid.bidDeadlineAt)}</p> : null}
    {firstPlace ? <div className="grid min-h-[328px] gap-6 lg:grid-cols-[420px_1fr]">
      <div className="flex items-end justify-center gap-2 pb-8">
        {podium.map((participant, i) => participant ? <div key={i} className="min-w-0 w-[90px] text-center">
          <Image src={`/icon/24dp/${["silver", "gold", "bronze"][i]}_trophy.svg`} alt="" width={32} height={32} className="mx-auto" />
          <p className={`mt-2 truncate text-sm leading-5 ${i === 1 ? "font-bold text-[#343a40]" : "font-medium text-grayscale-600"}`} title={participant.companyName ?? undefined}>
            {participant.companyName ?? "업체명 미제공"}
          </p>
          {i === 1 && winner && <span className="mx-auto mt-0.5 block w-fit rounded bg-primary-100 px-1.5 py-0.5 text-xs font-medium leading-[17px] text-primary-400">낙찰</span>}
          <div className={`mt-4 flex items-end justify-center rounded-lg ${i === 1 ? "h-[164px] bg-primary-400 pb-10 text-base font-bold leading-[22px] text-white" : i === 0 ? "h-[108px] bg-primary-100 pb-4 text-sm font-semibold leading-5 text-primary-400" : "h-14 bg-grayscale-50 pb-4 text-sm font-semibold leading-5 text-grayscale-700"}`}>
            {participant.rank}순위
          </div>
        </div> : null)}
      </div>
      <div>
        <p className="text-base font-bold leading-[22px] text-[#343a40]">
          {winner ? "이번 입찰의 1순위 낙찰금액은" : "이번 입찰의 개찰 1순위 투찰금액은"}<br />
          <strong className="font-bold text-primary-400"><BidMoneyAmount value={winner ? winner.successfulBidAmount : firstPlace.bidAmount} fallback="미제공" /></strong>이에요!
        </p>
        <dl className="mt-6 grid grid-cols-3 gap-4 rounded-xl bg-grayscale-50 p-6">
          <ResultField label="개찰금액(1위)"><span className="text-primary-400"><BidMoneyAmount value={firstPlace.bidAmount} /></span></ResultField>
          <ResultField label={winner ? "낙찰률" : "투찰률"}>{formatPercent(winner ? winner.successfulBidRate : firstPlace.bidRate)}</ResultField>
          <ResultField label="개찰일">{winner ? formatDate(result.actualOpenAt) : formatDateTime(result.actualOpenAt ?? result.plannedOpenAt)}</ResultField>
        </dl>
        <dl className="mt-2.5 grid grid-cols-3 gap-4 rounded-xl bg-grayscale-50 p-6">
          <ResultField label="업체명">{winner?.companyName ?? firstPlace.companyName ?? "미제공"}</ResultField>
          <ResultField label="대표자명">{winner?.ceoName ?? firstPlace.ceoName ?? "미제공"}</ResultField>
          <ResultField label="사업자등록번호">{winner?.businessNo?.replace(/^(\d{3})(\d{2})(\d{5})$/, "$1-$2-$3") ?? "미제공"}</ResultField>
          <ResultField label="주소">{winner?.address ?? "미제공"}</ResultField>
          <ResultField label="연락처">{winner?.phone ?? "미제공"}</ResultField>
        </dl>
      </div>
    </div> : null}
    {loading && !participants.length ? <p role="status" className="py-8 text-center text-sm">참여업체를 불러오고 있어요.</p> : null}
    {expanded && participants.length ? <div className="overflow-x-auto">
      <p className="mb-2.5 flex items-center justify-end gap-1 pr-2 text-sm font-semibold leading-5 text-grayscale-500">
        <InfoIcon aria-hidden className="size-4" />
        {topFive ? "참여업체 중 상위 5곳만 모아봤어요!" : `참여업체 ${total.toLocaleString()}개사 중 ${participants.length.toLocaleString()}개사를 불러왔어요.`}
      </p>
      <table className="w-full min-w-[900px] table-fixed border-separate border-spacing-0 text-left text-sm font-semibold leading-5 text-grayscale-700">
        <colgroup><col className="w-20" /><col className="w-80" /><col span={5} /></colgroup>
        <thead className="h-[46px] text-grayscale-600">
          <tr>{["순위", "업체명", "대표자명", "입찰일", "입찰률", "입찰금액"].map((label, index) =>
            <th key={label} scope="col" className={`px-2 font-medium ${index >= 2 ? "text-right" : ""}`}>{label}</th>)}
            <th scope="col" className="px-2 text-right font-medium" title={allNormal ? "표에 나온 업체의 원문 비고가 모두 정상입니다." : undefined}>
              {allNormal ? "실격사유" : "비고"}
            </th>
          </tr>
        </thead>
        <tbody>{displayedParticipants.map((p, i) =>
          <tr key={`${p.rank}-${p.companyName}-${i}`} className="h-20 odd:[&>td]:bg-grayscale-50 [&>td:first-child]:rounded-l-lg [&>td:last-child]:rounded-r-lg">
            <td className="px-3 text-grayscale-600">{p.rank ? `${p.rank}위` : "-"}</td>
            <td className="break-words px-2">{p.companyName ?? "-"}</td>
            <td className="break-words px-2 text-right">{p.ceoName ?? "-"}</td>
            <td className="px-2 text-right">{formatDate(p.bidAt)}</td>
            <td className="px-2 text-right">{formatPercent(p.bidRate)}</td>
            <td className="break-words px-2 text-right"><BidMoneyAmount value={p.bidAmount} /></td>
            <td className="break-words px-2 text-right">{p.resultRemark ?? "-"}</td>
          </tr>)}
        </tbody>
      </table>
    </div> : !loading && !error && !participants.length ? <p className="py-8 text-center text-sm text-grayscale-500">공개된 참여업체 정보가 없어요.</p> : null}
    {error ? <p role="alert" className="text-sm text-danger">{error}<button className="ml-2 underline" onClick={() => { setLoading(true); setAttempt(v => v + 1); }}>다시 시도</button></p> : null}
    {participants.length ? <button type="button" aria-expanded={expanded} className="flex h-8 w-full items-center justify-center gap-1 text-sm font-medium leading-5 text-grayscale-600" onClick={() => setExpanded(!expanded)}>
      {expanded ? "모든 참여업체 순위 접기" : "모든 참여업체 순위 보기"}
      <DownArrowIcon aria-hidden className={`size-4 ${expanded ? "rotate-180" : ""}`} />
    </button> : null}
    {expanded && more ? <ActionButton tone="secondary" className="w-full" disabled={loading || Boolean(error)} onClick={() => { setLoading(true); setPage(p => p + 1); }}>다음 참여업체 불러오기</ActionButton> : null}
    {winnerOpen && result.winner ? <ReferenceDialog title="낙찰업체 정보" onClose={() => setWinnerOpen(false)}><dl className="space-y-4">{Object.entries({ "업체명": result.winner.companyName, "사업자등록번호": result.winner.businessNo, "대표자": result.winner.ceoName, "주소": result.winner.address, "전화번호": result.winner.phone, "낙찰금액": formatAmount(result.winner.successfulBidAmount), "낙찰률": result.winner.successfulBidRate === null ? "미제공" : formatPercent(result.winner.successfulBidRate) }).map(([label, value]) => <div className="flex justify-between gap-6" key={label}><dt className="shrink-0 text-grayscale-500">{label}</dt><dd className="text-right font-medium">{value ?? "미제공"}</dd></div>)}</dl></ReferenceDialog> : null}
  </section>;
}
function ResultField({label,children}:{label:string;children:React.ReactNode}) { return <div><dt className="text-sm font-medium leading-5 text-grayscale-600">{label}</dt><dd className="mt-1 break-words text-base font-semibold leading-[22px] text-[#343a40]">{children}</dd></div>; }
