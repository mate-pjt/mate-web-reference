"use client";
import Image from "@/components/ui/figma-image";
import { BidMoneyAmount } from "./bid-detail-money";
import { useEffect, useState } from "react";
import { ActionButton } from "@/components/ui/reference-controls";
import { ReferenceDialog } from "@/components/ui/reference-dialog";
import { fetchBidApiData } from "@/data/bids/api-client";
import type { BidResultSectionApiResponse } from "@/data/bids/detail-api-types";
import { formatAmount, formatDateTime, formatPercent } from "./bid-detail-presentation";

export type ResultParticipant = { rank: string | null; companyName: string | null; ceoName: string | null; bidAt: string | null; bidRate: number | null; bidAmount: number | null; resultRemark: string | null };
type ParticipantPage = { participants: ResultParticipant[]; page: number; totalElements: number; totalPages: number; hasNext: boolean };
type Result = BidResultSectionApiResponse["results"][number];
export function BidResultPanel({ bidNoticeId, result, previewParticipants }: { bidNoticeId: number; result: Result; previewParticipants?: ResultParticipant[] }) {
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
  const podium = ["2", "1", "3"].map(rank => participants.find(p => p.rank === rank));
  const firstPlace = result.openingFirstPlace ?? participants.find(p => p.rank === "1");
  return <section data-bid-results="true" className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-sm font-semibold text-grayscale-600">분류 {result.bidClsfcNo} · 재입찰 회차 {result.rbidNo} · {({ NOT_PUBLISHED: "미발표", OPENED: "개찰", AWARD_PENDING: "낙찰자 결정 중", AWARDED: "낙찰", UNSUCCESSFUL: "유찰", REBID: "재입찰" } as Record<string, string>)[result.resultStatus] ?? "결과 확인 중"}</h3>{result.winner ? <button onClick={() => setWinnerOpen(true)} className="text-sm font-semibold text-primary-500">낙찰업체 상세 ›</button> : null}</div>
    {result.openingResultMessage ? <p className="text-sm text-grayscale-600">{result.openingResultMessage}</p> : null}
    {result.failing ? <p className="rounded-lg bg-red-50 p-4 text-sm text-danger">유찰 · {result.failing.reason ?? "유찰 사유가 제공되지 않았어요."}</p> : null}
    {result.rebid ? <p className="rounded-lg bg-primary-100 p-4 text-sm">재입찰 마감 {formatDateTime(result.rebid.bidDeadlineAt)}</p> : null}
    {firstPlace ? <div className="grid gap-6 lg:grid-cols-[420px_1fr]">
      <div className="flex min-h-[300px] items-end justify-center gap-2 pb-8">{podium.map((participant,i) => participant ? <div key={i} className="w-[90px] text-center">
        <Image src={`/icon/24dp/${["silver", "gold", "bronze"][i]}_trophy.svg`} alt={`${participant.rank}순위`} width={32} height={32} className="mx-auto" />
        <p className={`mt-2 truncate text-sm leading-5 ${i === 1 ? "font-bold text-grayscale-900" : "font-medium text-grayscale-600"}`} title={participant.companyName ?? undefined}>{participant.companyName ?? "업체명 미제공"}</p>
        <div className={`mt-4 flex items-end justify-center rounded-lg ${i === 1 ? "h-[164px] bg-primary-400 pb-10 text-base font-bold text-white" : i === 0 ? "h-[108px] bg-primary-100 pb-4 text-sm font-semibold text-primary-400" : "h-14 bg-grayscale-50 pb-4 text-sm font-semibold text-grayscale-800"}`}>{participant.rank}순위</div>
      </div> : null)}</div>
      <div><p className="text-base font-bold leading-[22px]">이번 입찰의 개찰 1순위 투찰금액은<br /><strong className="text-primary-400"><BidMoneyAmount value={firstPlace.bidAmount} fallback="미제공" /></strong>이에요!</p>
        <dl className="mt-6 grid grid-cols-3 gap-4 rounded-xl bg-grayscale-50 p-6"><ResultField label="개찰금액(1위)"><span className="text-primary-400"><BidMoneyAmount value={firstPlace.bidAmount} /></span></ResultField><ResultField label="투찰률">{formatPercent(firstPlace.bidRate)}</ResultField><ResultField label="개찰일">{formatDateTime(result.actualOpenAt ?? result.plannedOpenAt)}</ResultField></dl>
        <dl className="mt-2 grid grid-cols-3 gap-4 rounded-xl bg-grayscale-50 p-6"><ResultField label="업체명">{firstPlace.companyName ?? "미제공"}</ResultField><ResultField label="대표자명">{firstPlace.ceoName ?? "미제공"}</ResultField><ResultField label="사업자등록번호">미제공</ResultField><ResultField label="주소">미제공</ResultField><ResultField label="연락처">미제공</ResultField></dl>
      </div>
    </div> : null}
    {loading && !participants.length ? <p role="status" className="py-8 text-center text-sm">참여업체를 불러오고 있어요.</p> : null}
    {expanded && participants.length ? <div className="overflow-x-auto"><p className="mb-3 text-right text-sm text-grayscale-500">참여업체 {total.toLocaleString()}개사 중 {participants.length.toLocaleString()}개사를 불러왔어요.</p><table className="w-full min-w-[650px] border-separate border-spacing-0 text-left text-sm"><thead className="h-11 text-grayscale-600"><tr>{["순위", "업체명", "대표자명", "입찰일", "입찰률", "입찰금액", "비고"].map(t => <th className="px-3 font-medium" key={t}>{t}</th>)}</tr></thead><tbody>{participants.map((p, i) => <tr className="h-20 odd:bg-grayscale-50 [&>td:first-child]:rounded-l-lg [&>td:last-child]:rounded-r-lg" key={`${p.rank}-${p.companyName}-${i}`}><td className="px-3 text-grayscale-600">{p.rank ?? "-"}위</td><td className="px-3 font-semibold">{p.companyName ?? "-"}</td><td className="px-3">{p.ceoName ?? "-"}</td><td className="px-3">{formatDateTime(p.bidAt)}</td><td className="px-3">{formatPercent(p.bidRate)}</td><td className="px-3 font-semibold text-primary-400"><BidMoneyAmount value={p.bidAmount} /></td><td className="px-3 text-xs">{p.resultRemark ?? "-"}</td></tr>)}</tbody></table></div> : !loading && !error && !participants.length ? <p className="py-8 text-center text-sm text-grayscale-500">공개된 참여업체 정보가 없어요.</p> : null}
    {error ? <p role="alert" className="text-sm text-danger">{error}<button className="ml-2 underline" onClick={() => { setLoading(true); setAttempt(v => v + 1); }}>다시 시도</button></p> : null}
    {participants.length ? <button type="button" className="flex h-8 w-full items-center justify-center text-sm font-medium text-grayscale-600" onClick={() => setExpanded(!expanded)}>{expanded ? "모든 참여업체 순위 접기" : "모든 참여업체 순위 보기"}</button> : null}
    {expanded && more ? <ActionButton tone="secondary" className="w-full" disabled={loading || Boolean(error)} onClick={() => { setLoading(true); setPage(p => p + 1); }}>다음 참여업체 불러오기</ActionButton> : null}
    {winnerOpen && result.winner ? <ReferenceDialog title="낙찰업체 정보" onClose={() => setWinnerOpen(false)}><dl className="space-y-4">{Object.entries({ "업체명": result.winner.companyName, "사업자등록번호": result.winner.businessNo, "대표자": result.winner.ceoName, "주소": result.winner.address, "전화번호": result.winner.phone, "낙찰금액": formatAmount(result.winner.successfulBidAmount), "낙찰률": result.winner.successfulBidRate === null ? "미제공" : formatPercent(result.winner.successfulBidRate) }).map(([label, value]) => <div className="flex justify-between gap-6" key={label}><dt className="shrink-0 text-grayscale-500">{label}</dt><dd className="text-right font-medium">{value ?? "미제공"}</dd></div>)}</dl></ReferenceDialog> : null}
  </section>;
}
function ResultField({label,children}:{label:string;children:React.ReactNode}) { return <div><dt className="text-sm font-medium leading-5 text-grayscale-600">{label}</dt><dd className="mt-1 break-words text-base font-semibold leading-[22px] text-grayscale-900">{children}</dd></div>; }
