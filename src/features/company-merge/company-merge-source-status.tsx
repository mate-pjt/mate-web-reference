"use client";

import { useRef, useState } from "react";

import { InfoIcon, StrokeRightArrowIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import type { CompanyMergeCaseResponse } from "@/data/company-merge/api-types";

import { CompanyMergeProposal, ReviewOpeningNotice, isCompanyMergeReviewOpen, visibleCompanyMergeProposal } from "./company-merge-proposal";

export function isSourceRequestLayout(mergeCase: CompanyMergeCaseResponse) {
  return mergeCase.type === "CROSS_COMPANY" && !visibleCompanyMergeProposal(mergeCase)
    && (mergeCase.status === "REVIEW_PENDING" ||
      (mergeCase.status === "REJECTED" && mergeCase.rejectionOrigin === "TARGET_REVIEW_REJECTED"));
}

export function CompanyMergeSourceStatus({
  mergeCase,
  message,
  onMessage,
  onAppeal,
  onInquiry,
  onRequest,
  onWithdraw,
  onFindCompany,
  onRespond,
  operation,
}: {
  readonly mergeCase: CompanyMergeCaseResponse;
  readonly message: string;
  readonly onMessage: (message: string) => void;
  readonly onAppeal: (message: string, idempotencyKey: string) => Promise<boolean>;
  readonly onInquiry: (message: string, idempotencyKey: string) => Promise<boolean>;
  readonly onRespond: (decision: "ACCEPT" | "DECLINE", reason: string | null) => void;
  readonly onRequest: (message: string | null) => void;
  readonly onWithdraw: (roundId: number) => void;
  readonly onFindCompany: () => void;
  readonly operation: string | null;
}) {
  const [inquiryOpen, setInquiryOpen] = useState(false);
  const ownMember = mergeCase.members[0] ?? null;
  const sourceRequestLayout = isSourceRequestLayout(mergeCase);

  return (
    <div>
      {!sourceRequestLayout && <CaseHeading mergeCase={mergeCase} />}
      {!sourceRequestLayout && <ReviewOpeningNotice mergeCase={mergeCase} />}
      <CompanyMergeProposal mergeCase={mergeCase} source operation={operation} onRespond={onRespond} />

      {sourceRequestLayout ? (
        <SourceRequest
          mergeCase={mergeCase}
          message={message}
          onMessage={onMessage}
          onRequest={onRequest}
          onWithdraw={onWithdraw}
          onFindCompany={onFindCompany}
          operation={operation}
          inquiryOpen={inquiryOpen}
          onToggleInquiry={() => setInquiryOpen((open) => !open)}
        />
      ) : mergeCase.status === "FINALIZED" ? (
        <StateCard title="회사 합치기가 완료됐어요" description="승인된 구성원과 회사 설정이 인증 회사로 이전됐습니다." />
      ) : mergeCase.status === "CLEANUP_COMPLETED" ? (
        <StateCard
          title="기존 회사 정리가 완료됐어요"
          description={mergeCase.cleanupCompletedAt
            ? `${formatDateTime(mergeCase.cleanupCompletedAt)}에 미인증 회사 정리가 완료됐습니다.`
            : "미인증 회사 정리가 완료됐습니다."}
        />
      ) : mergeCase.status === "CLEANUP_PENDING" ? (
        <StateCard
          title="기존 회사 정리가 진행 중이에요"
          description={mergeCase.cleanupStartedAt
            ? `${formatDateTime(mergeCase.cleanupStartedAt)}부터 미인증 회사 정리를 진행하고 있습니다.`
            : "보호 기간이 끝나 미인증 회사 정리를 준비하고 있습니다."}
        />
      ) : mergeCase.status === "APPEAL_SUBMITTED" ? (
        <StateCard
          title="이의제기가 접수됐어요"
          description={mergeCase.appealSubmittedAt
            ? `${formatDateTime(mergeCase.appealSubmittedAt)}에 접수됐습니다. 확인이 끝날 때까지 기존 회사는 정리되지 않습니다.`
            : "확인이 끝날 때까지 기존 회사는 정리되지 않습니다."}
        />
      ) : mergeCase.status === "REJECTED" ? (
        <>
          <StateCard
            title={mergeCase.rejectionOrigin === "SOURCE_PROPOSAL_DECLINED" ? "회사 합치기 제안을 거절했어요" : "회사 합치기 요청이 거절됐어요"}
            description={appealNotice(mergeCase)}
          />
          {/* GET /api/v1/companies/{companyId}/merge-cases/{caseId} 응답의 rejectionReason. 검토자 거절(TARGET_REVIEW_REJECTED)일 때만 표시한다. */}
          {mergeCase.rejectionOrigin === "TARGET_REVIEW_REJECTED" && mergeCase.rejectionReason ? (
            <Information label={`${mergeCase.verifiedCompanyName}의 거절 사유`} value={mergeCase.rejectionReason} />
          ) : null}
        </>
      ) : isCompanyMergeReviewOpen(mergeCase) ? (
        <section className="mt-8 rounded-xl border border-grayscale-200 p-6">
          <div className="flex items-center justify-between gap-4">
            <h2 className="type-heading-7 text-grayscale-900">{mergeCase.reviewOpening ? "회사 합치기 검토 중" : "검토 요청 완료"}</h2>
            <span className="rounded-full bg-primary-100 px-3 py-2 type-body-7 text-primary-700">검토 중</span>
          </div>
          <p className="mt-3 type-body-8 text-grayscale-600">
            {mergeCase.verifiedCompanyName}에서 구성원과 회사 설정을 확인하고 있어요.
          </p>
          {mergeCase.reviewRequested ? <Information label="보낸 요청 메시지" value={mergeCase.requestMessage ?? "남긴 메시지가 없습니다."} /> : null}
          {ownMember ? (
            <Information
              label="내 구성원 검토 상태"
              value={memberDecisionLabel(ownMember.decision)}
            />
          ) : null}
        </section>
      ) : visibleCompanyMergeProposal(mergeCase) ? null : (
        <section className="mt-8 rounded-xl border border-grayscale-200 p-6">
          <h2 className="type-heading-7 text-grayscale-900">회사 합치기를 요청해 주세요</h2>
          <p className="mt-2 type-body-8 text-grayscale-600">
            요청하면 {mergeCase.verifiedCompanyName}의 검토자가 기존 구성원과 직접 설정한 회사 정보를 확인합니다.
          </p>
          <label className="mt-6 block" htmlFor="company-merge-request-message">
            <span className="type-body-7 text-grayscale-700">검토자에게 남길 메시지 <span className="text-grayscale-400">(선택)</span></span>
            <textarea
              className="mt-2 min-h-36 w-full resize-y rounded-xl border border-grayscale-200 p-4 type-body-8 text-grayscale-700 outline-none focus:border-primary"
              disabled={operation !== null || mergeCase.actions.canRequest !== true}
              id="company-merge-request-message"
              maxLength={1000}
              onChange={(event) => onMessage(event.target.value)}
              placeholder="합치기 전에 확인할 내용을 자유롭게 남겨 주세요."
              value={message}
            />
          </label>
          <p className="mt-1 text-right type-caption-3 text-grayscale-500">{message.length}/1000</p>
          {mergeCase.actions.canRequest !== true ? (
            <p className="mt-4 rounded-lg bg-grayscale-50 px-4 py-3 type-body-8 text-grayscale-600">
              현재 계정 권한이나 요청 가능 기한을 확인해 주세요.
            </p>
          ) : null}
          <div className="mt-6 flex justify-end">
            <Button
              disabled={operation !== null || mergeCase.actions.canRequest !== true}
              onClick={() => onRequest(message.trim() || null)}
              size="lg"
            >
              {operation === "request" ? "요청 중..." : "회사 합치기 요청"}
            </Button>
          </div>
        </section>
      )}

      {mergeCase.status === "REJECTED" && mergeCase.actions.canAppeal !== null ? (
        <ContactComposer
          allowed={mergeCase.actions.canAppeal}
          description="거절 결정에서 다시 확인해야 할 내용을 남겨 주세요. 접수되면 기존 회사 정리가 보류됩니다."
          disabledReason="이의제기 권한이 없거나 제출 기한이 지났습니다."
          key={`${mergeCase.caseId}:appeal:${mergeCase.rejectedAt ?? mergeCase.revision}`}
          kind="appeal"
          onSubmit={onAppeal}
          operation={operation}
          title="이의제기"
        />
      ) : null}

      {mergeCase.actions.canSubmitInquiry != null && (!sourceRequestLayout || inquiryOpen) && ["REVIEW_PENDING", "REJECTED", "APPEAL_SUBMITTED"].includes(mergeCase.status) ? (
        <ContactComposer
          allowed={mergeCase.actions.canSubmitInquiry}
          description="합치기 검토나 보호 상태에 관해 확인할 내용을 자유롭게 남길 수 있습니다."
          disabledReason="현재 상태나 보호 기한에서는 새 문의를 접수할 수 없습니다."
          kind="inquiry"
          onSubmit={onInquiry}
          operation={operation}
          title="Mate에 문의하기"
        />
      ) : null}
    </div>
  );
}

function appealNotice({ appealDueAt }: CompanyMergeCaseResponse) {
  return appealDueAt
    ? `${formatDateTime(appealDueAt)}까지 이의제기할 수 있습니다. 거절 후 3일 내 접수하면 정리가 보류되고 운영자가 심사하며, 이의제기가 없으면 정리가 진행됩니다.`
    : "이의제기 가능 기한이 끝나면 기존 회사 정리가 시작됩니다.";
}

function sourceRequestState(mergeCase: CompanyMergeCaseResponse) {
  const { actions, requestRound } = mergeCase;
  if (mergeCase.status === "REJECTED") return { kind: "rejected" } as const;
  const roundId = requestRound && Number.isSafeInteger(requestRound.roundId) && requestRound.roundId > 0
    ? requestRound.roundId : null;
  if (isCompanyMergeReviewOpen(mergeCase)) {
    const withdrawId = requestRound?.status === "ACTIVE" && actions.canWithdrawRequest === true ? roundId : null;
    return { kind: "reviewing", withdrawId } as const;
  }
  const allowed = requestRound
    ? roundId !== null && requestRound.status === "WITHDRAWN" && actions.canResendRequest === true
    : actions.canRequest === true;
  return { kind: "compose", allowed } as const;
}

function SourceRequest({
  mergeCase, message, onMessage, onRequest, onWithdraw, onFindCompany, operation, inquiryOpen, onToggleInquiry,
}: {
  readonly mergeCase: CompanyMergeCaseResponse;
  readonly message: string;
  readonly onMessage: (message: string) => void;
  readonly onRequest: (message: string | null) => void;
  readonly onWithdraw: (roundId: number) => void;
  readonly onFindCompany: () => void;
  readonly operation: string | null;
  readonly inquiryOpen: boolean;
  readonly onToggleInquiry: () => void;
}) {
  const state = sourceRequestState(mergeCase);
  const canRequest = state.kind === "compose" && state.allowed && operation === null;
  const secondaryButton = "ml-auto h-12 min-w-[180px] rounded-xl bg-grayscale-50 px-5 text-lg font-bold leading-[25px] text-grayscale-600 disabled:opacity-50";
  return <>
    <header className="flex flex-col gap-[10px] p-2">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-[32px] font-bold leading-[45px] text-[#212529]">
          {state.kind === "rejected" ? "관리자가 통합 요청을 거절했어요!"
            : state.kind === "reviewing" ? "관리자가 확인을 기다리고 있어요!" : "기존 팀원과 실적 정보 통합을 요청할까요?"}
        </h1>
        {state.kind === "reviewing" && <span className="shrink-0 rounded-lg bg-[#fff9ef] px-2.5 py-[5px] text-base font-semibold leading-[22px] text-[#e89300]">검토 중</span>}
        {state.kind === "rejected" && <span className="shrink-0 rounded-lg bg-[#fef3f3] px-2.5 py-[5px] text-base font-semibold leading-[22px] text-[#ee2f3f]">거절</span>}
      </div>
      <p className="text-lg font-medium leading-[25px] text-grayscale-600 wrap-anywhere">
        {state.kind === "rejected" ? `${mergeCase.verifiedCompanyName} 관리자가 통합 요청을 거절했어요!`
          : state.kind === "reviewing" ? `${mergeCase.verifiedCompanyName} 관리자가 확인한 뒤 통합 처리가 완료돼요.` : "관리자 승인 후 기존 팀원과 실적 정보가 하나로 통합돼요."}
      </p>
    </header>
    <div className="mt-8 grid min-h-[126px] grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-2xl bg-grayscale-50 px-3 pt-6 pb-8 sm:gap-4 sm:px-6 md:grid-cols-3 md:gap-0">
      <div className="mx-auto min-w-0 md:w-[164px] md:max-w-full">
        <span className="inline-flex h-7 items-center rounded-md px-2 text-sm font-semibold leading-5 text-grayscale-700">미인증 회사</span>
        <p className="relative top-px mt-2 text-2xl font-bold leading-[34px] text-[#343a40] wrap-anywhere">{mergeCase.sourceCompanyName}</p>
      </div>
      <StrokeRightArrowIcon aria-hidden className="mx-auto size-10 text-primary-400" />
      <div className="mx-auto min-w-0 md:w-[164px] md:max-w-full">
        <span className="inline-flex h-7 items-center rounded-md bg-primary-50 px-2 text-sm font-semibold leading-5 text-primary-400">새 인증 회사</span>
        <p className="relative top-px mt-2 text-2xl font-bold leading-[34px] text-[#343a40] wrap-anywhere">{mergeCase.verifiedCompanyName}</p>
      </div>
    </div>
    {state.kind === "rejected" ? mergeCase.rejectionReason && <div className="mt-4 rounded-2xl bg-[#fef1f1] p-6">
      <p className="flex items-center gap-1 text-sm font-semibold leading-5 text-[#e65555]"><InfoIcon aria-hidden className="size-5" />거절 사유</p>
      <p className="mt-4 text-sm font-medium leading-5 whitespace-pre-wrap text-grayscale-800 wrap-anywhere">{mergeCase.rejectionReason}</p>
    </div> : state.kind === "reviewing" ? <div className="mt-4 rounded-2xl border border-grayscale-200 p-[23px]">
      <p className="text-sm font-medium leading-5 text-grayscale-600">전달메시지</p>
      <p className="mt-5 whitespace-pre-wrap text-base font-medium leading-[22px] text-grayscale-800 wrap-anywhere">{mergeCase.requestMessage ?? "남긴 메시지가 없습니다."}</p>
    </div> : <textarea
      id="company-merge-request-message"
      aria-label="관리자에게 전달할 통합 메시지"
      className="mt-4 block h-[150px] w-full resize-none rounded-xl border border-grayscale-200 p-3 text-base font-medium leading-[22px] text-grayscale-800 outline-none placeholder:text-grayscale-500 focus:border-primary disabled:bg-grayscale-50"
      disabled={!canRequest}
      maxLength={1000}
      placeholder="관리자에게 확인이 필요한 내용이나 전할 말이 있다면 적어주세요.(선택)"
      value={message}
      onChange={(event) => onMessage(event.target.value)}
    />}
    <div className="mt-6 flex min-h-12 flex-wrap items-center justify-between gap-4">
      <p className="flex flex-wrap items-center gap-2 text-lg font-medium leading-[25px] text-grayscale-600">
        궁금한점이 있나요?
        <button type="button" className="font-semibold text-grayscale-800 underline disabled:text-grayscale-500"
          disabled={mergeCase.actions.canSubmitInquiry == null}
          aria-expanded={inquiryOpen} aria-controls="company-merge-inquiry" onClick={onToggleInquiry}>
          메이트에 문의하기
        </button>
      </p>
      {state.kind === "rejected" && <button type="button" className={secondaryButton} disabled={operation !== null} onClick={onFindCompany}>
        다른 회사 찾기
      </button>}
      {state.kind === "reviewing" && state.withdrawId !== null && <button type="button"
        className={secondaryButton} disabled={operation !== null}
        onClick={() => { if (state.withdrawId !== null) onWithdraw(state.withdrawId); }}>
        {operation === "withdraw-request" ? "취소 중..." : "요청 취소하기"}
      </button>}
      {state.kind === "compose" && <button type="button"
        className="h-12 min-w-[180px] rounded-xl bg-primary-400 px-5 text-lg font-bold leading-[25px] text-white disabled:opacity-50"
        disabled={!canRequest} onClick={() => { if (canRequest) onRequest(message.trim() || null); }}>
        {operation === "request" ? "요청 중..." : "통합 요청하기"}
      </button>}
    </div>
    {state.kind === "compose" && !state.allowed && <p role="status" className="mt-4 text-sm text-grayscale-600">현재 계정 권한이나 요청 가능 기한을 확인해 주세요.</p>}
    {state.kind === "compose" && mergeCase.decisionDueAt && <p className="mt-3 text-sm text-grayscale-600">요청 기한 {formatDateTime(mergeCase.decisionDueAt)}</p>}
    {state.kind === "rejected" && <p className="mt-6 text-sm leading-5 text-grayscale-600">{appealNotice(mergeCase)}</p>}
    {(state.kind === "reviewing" || (state.kind === "rejected" && mergeCase.reviewOpening)) && <details className="mt-6 text-sm text-grayscale-600">
      <summary className="cursor-pointer">검토 진행 상세</summary>
      <ReviewOpeningNotice mergeCase={mergeCase} />
      {state.kind === "reviewing" && mergeCase.members[0] && <Information label="내 구성원 검토 상태" value={memberDecisionLabel(mergeCase.members[0].decision)} />}
    </details>}
  </>;
}

function ContactComposer({
  allowed,
  description,
  disabledReason,
  kind,
  onSubmit,
  operation,
  title,
}: {
  readonly allowed: boolean;
  readonly description: string;
  readonly disabledReason: string;
  readonly kind: "appeal" | "inquiry";
  readonly onSubmit: (message: string, idempotencyKey: string) => Promise<boolean>;
  readonly operation: string | null;
  readonly title: string;
}) {
  const [message, setMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const attemptRef = useRef<{ readonly message: string; readonly idempotencyKey: string } | null>(null);
  const busy = operation !== null;

  async function submit() {
    const normalized = message.trim();
    if (!allowed || busy || !normalized) return;
    const previous = attemptRef.current;
    const idempotencyKey = previous?.message === normalized ? previous.idempotencyKey : crypto.randomUUID();
    attemptRef.current = { message: normalized, idempotencyKey };
    if (await onSubmit(normalized, idempotencyKey)) {
      attemptRef.current = null;
      setMessage("");
      setSubmitted(true);
    }
  }

  return (
    <section id={`company-merge-${kind}`} className="mt-8 rounded-xl border border-grayscale-200 p-6">
      <h2 className="type-heading-7 text-grayscale-900">{title}</h2>
      <p className="mt-2 type-body-8 text-grayscale-600">{description}</p>
      <textarea
        className="mt-5 min-h-32 w-full resize-y rounded-xl border border-grayscale-200 p-4 type-body-8 text-grayscale-700 outline-none focus:border-primary disabled:bg-grayscale-50"
        disabled={!allowed || busy}
        maxLength={1000}
        onChange={(event) => {
          setMessage(event.target.value);
          setSubmitted(false);
        }}
        placeholder={kind === "appeal" ? "다시 확인해야 할 사유를 입력해 주세요." : "확인할 내용을 입력해 주세요."}
        value={message}
      />
      <p className="mt-1 text-right type-caption-3 text-grayscale-500">{message.length}/1000</p>
      {!allowed ? <p className="mt-3 type-body-8 text-grayscale-500">{disabledReason}</p> : null}
      {submitted ? (
        <p className="mt-3 type-body-8 text-primary-700">
          {kind === "appeal" ? "이의제기가 접수됐습니다." : "문의가 접수됐습니다."}
        </p>
      ) : null}
      <div className="mt-5 flex justify-end">
        <Button disabled={!allowed || busy || !message.trim()} onClick={() => void submit()} size="lg">
          {operation === kind ? "접수 중..." : kind === "appeal" ? "이의제기 접수" : "문의 접수"}
        </Button>
      </div>
    </section>
  );
}

export function CaseHeading({ mergeCase, review = false }: { readonly mergeCase: CompanyMergeCaseResponse; readonly review?: boolean }) {
  return (
    <div>
      <h1 className={`px-2 pt-2 text-[32px] font-bold leading-[1.4] ${review ? "text-[#212529]" : "text-[#121212]"}`}>{review ? "들어온 통합 요청을 검토해 주세요!" : "우리 회사의 통합 요청을 확인해 주세요!"}</h1>
      <p className="mt-2.5 px-2 pb-2 text-lg font-medium leading-[1.4] text-grayscale-600">{review ? "탭별 정보를 확인하고 승인하면 하나의 회사로 통합해요." : "회사의 통합 진행 상태를 확인할 수 있어요."}</p>
      {!review ? <p className="mt-4 text-base font-semibold text-grayscale-800">{mergeCase.sourceCompanyName} <span className="text-primary-400">→</span> {mergeCase.verifiedCompanyName}</p> : null}
      {!review || mergeCase.type === "IN_PLACE_MEMBER_REVIEW" ? <p className="mt-2 type-body-8 text-grayscale-600">
        {mergeCase.type === "CROSS_COMPANY"
          ? "기존 미인증 회사의 구성원과 직접 설정한 정보를 인증 회사로 합치는 절차입니다."
          : "회사는 그대로 유지하고 기존 구성원의 직급과 권한만 다시 확인합니다."}
      </p> : null}
      {mergeCase.decisionDueAt && !visibleCompanyMergeProposal(mergeCase) && !isCompanyMergeReviewOpen(mergeCase) ? (
        <p className="mt-3 type-caption-3 text-grayscale-500">요청 기한 {formatDateTime(mergeCase.decisionDueAt)}</p>
      ) : null}
    </div>
  );
}

function Information({ label, value }: { readonly label: string; readonly value: string }) {
  return (
    <div className="mt-5 rounded-lg bg-grayscale-50 px-4 py-3">
      <p className="type-caption-3 text-grayscale-500">{label}</p>
      <p className="mt-1 whitespace-pre-wrap type-body-7 text-grayscale-700">{value}</p>
    </div>
  );
}

function StateCard({ description, title }: { readonly description: string; readonly title: string }) {
  return (
    <div className="mt-8 rounded-xl bg-grayscale-50 px-6 py-12 text-center">
      <h2 className="type-heading-7 text-grayscale-900">{title}</h2>
      <p className="mt-3 type-body-8 text-grayscale-600">{description}</p>
    </div>
  );
}

function memberDecisionLabel(decision: string): string {
  if (decision === "APPROVED") return "승인됨";
  if (decision === "REJECTED") return "거절됨";
  return "검토 대기";
}

function formatDateTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeStyle: "short" }).format(date);
}
