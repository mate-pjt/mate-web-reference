"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import type { CompanyMergeCaseResponse } from "@/data/company-merge/api-types";

export function visibleCompanyMergeProposal(mergeCase: CompanyMergeCaseResponse) {
  const status = mergeCase.proposalRound?.status;
  return status === "SUPERSEDED" || status === "WITHDRAWN" ? null : mergeCase.proposal;
}

export function CompanyMergeProposal({ mergeCase, source, operation, onPropose, onRespond }: {
  readonly mergeCase: CompanyMergeCaseResponse;
  readonly source: boolean;
  readonly operation: string | null;
  readonly onPropose?: (message: string | null) => void;
  readonly onRespond?: (decision: "ACCEPT" | "DECLINE", reason: string | null) => void;
}) {
  const [message, setMessage] = useState("");
  const [reason, setReason] = useState("");
  const busy = operation !== null;
  const pending = mergeCase.status === "REVIEW_PENDING" && !isCompanyMergeReviewOpen(mergeCase);
  const canRespond = pending && mergeCase.actions.canRespondToProposal === true && !busy;
  const canPropose = pending && mergeCase.actions.canPropose === true && !busy;
  const proposal = visibleCompanyMergeProposal(mergeCase);
  const response = mergeCase.proposalResponse;
  if (!proposal && (source || mergeCase.actions.canPropose == null || !pending)) return null;

  return (
    <section className="mt-8 rounded-xl border border-grayscale-200 p-6">
      <h2 className="type-heading-7 text-grayscale-800">{proposal ? "회사 합치기 제안" : "기존 회사에 합치기 제안"}</h2>
      <p className="mt-3 type-body-8 text-grayscale-600">수락하면 구성원과 회사 설정 검토가 시작됩니다. 구성원·권한·정보 이전은 인증 회사의 개별 결정과 최종화 후 처리됩니다.</p>
      {proposal ? <>
        <p className="mt-4 whitespace-pre-wrap type-body-7 text-grayscale-700">{proposal.message || "남긴 메시지가 없습니다."}</p>
        <p className="mt-3 type-body-8 text-grayscale-600">제안 시각 {formatMergeDateTime(proposal.proposedAt)}</p>
        <p className="mt-2 type-body-8 text-grayscale-600">응답 기한 {formatMergeDateTime(proposal.responseDueAt)} (제안 후 7일)</p>
        <p className="mt-2 type-body-8 text-grayscale-600">7일 동안 응답이 없으면 검토만 자동으로 시작됩니다. 자동 수락이나 자동 가입은 아닙니다. 최신 상태는 새로고침으로 확인해 주세요.</p>
      </> : <>
        <p className="mt-3 type-body-8 text-grayscale-600">응답 전에는 회사 요약만 확인할 수 있습니다. 제안 후 7일 동안 응답이 없으면 검토만 자동으로 시작됩니다.</p>
        <label className="mt-4 block type-body-7 text-grayscale-700">제안 메시지 (선택)
          <textarea className="mt-2 min-h-28 w-full rounded-xl border border-grayscale-200 p-4" disabled={!canPropose} maxLength={1000} value={message} onChange={(event) => setMessage(event.target.value)} />
        </label>
        <Button disabled={!canPropose} onClick={() => onPropose?.(message.trim() || null)} size="lg">{operation === "propose" ? "제안 중..." : "회사 합치기 제안 보내기"}</Button>
        {!canPropose && !busy ? <p className="mt-3 type-body-8 text-grayscale-500">현재 계정에 제안 권한이 없거나 제안할 수 없는 상태입니다.</p> : null}
      </>}
      {response ? <p className="mt-4 whitespace-pre-wrap type-body-8 text-grayscale-700">{response.decision === "ACCEPT" ? "제안을 수락했습니다." : "제안을 거절했습니다."} {formatMergeDateTime(response.respondedAt)}{response.reason ? ` · 거절 사유: ${response.reason}` : ""}</p> : null}
      {source && proposal && pending && !response ? <>
        <p className="mt-4 type-body-8 text-grayscale-600">거절 후 3일 이내 이의제기하면 기존 회사 정리를 보류하고 운영자가 심사합니다. 기한 내 이의제기가 없으면 정리가 진행됩니다.</p>
        <label className="mt-4 block type-body-7 text-grayscale-700">거절 사유 (거절 시 필수)
          <textarea className="mt-2 min-h-28 w-full rounded-xl border border-grayscale-200 p-4" disabled={!canRespond} maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} />
        </label>
        <div className="mt-4 flex gap-3">
          <Button disabled={!canRespond} onClick={() => onRespond?.("ACCEPT", null)} size="lg">제안 수락 · 검토 시작</Button>
          <Button disabled={!canRespond || !reason.trim()} onClick={() => onRespond?.("DECLINE", reason.trim())} size="lg" variant="secondary">제안 거절</Button>
        </div>
        {!canRespond && !busy ? <p className="mt-3 type-body-8 text-grayscale-500">제안 응답 권한이 없거나 응답할 수 없는 상태입니다.</p> : null}
      </> : null}
    </section>
  );
}

export function ReviewOpeningNotice({ mergeCase }: { readonly mergeCase: CompanyMergeCaseResponse }) {
  const opening = mergeCase.reviewOpening;
  if (!opening) return null;
  const labels = {
    SOURCE_REQUEST: "기존 회사의 신청으로 검토가 시작됐습니다.",
    SOURCE_ACCEPTED: "기존 회사가 제안을 수락하여 검토가 시작됐습니다.",
    TARGET_PROPOSAL_TIMEOUT: "제안 후 7일 무응답으로 검토만 자동 시작됐습니다. 기존 회사가 수락한 것은 아닙니다.",
    IN_PLACE_REGISTRATION: "기존 동일 회사 ID 검토 기록입니다.",
    ADMIN_REVIEW_REQUIRED: "운영자 재검토 결정으로 검토가 시작됐습니다.",
  };
  return <p className="mt-4 rounded-lg bg-primary-100 px-4 py-3 type-body-8 text-grayscale-700">{labels[opening.origin]} {formatMergeDateTime(opening.openedAt)}{mergeCase.status === "REVIEW_PENDING" ? " 구성원별 결정과 최종화가 필요합니다." : null}</p>;
}

export function formatMergeDateTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

export function isCompanyMergeReviewOpen(mergeCase: CompanyMergeCaseResponse): boolean {
  return mergeCase.reviewOpening === undefined ? mergeCase.reviewRequested : mergeCase.reviewOpening !== null;
}
