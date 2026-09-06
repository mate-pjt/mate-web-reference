"use client";

import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import type { CompanyMergeCaseResponse } from "@/data/company-merge/api-types";

import { CompanyMergeProposal, ReviewOpeningNotice, isCompanyMergeReviewOpen } from "./company-merge-proposal";

export function CompanyMergeSourceStatus({
  mergeCase,
  onAppeal,
  onInquiry,
  onRequest,
  onRespond,
  operation,
}: {
  readonly mergeCase: CompanyMergeCaseResponse;
  readonly onAppeal: (message: string, idempotencyKey: string) => Promise<boolean>;
  readonly onInquiry: (message: string, idempotencyKey: string) => Promise<boolean>;
  readonly onRespond: (decision: "ACCEPT" | "DECLINE", reason: string | null) => void;
  readonly onRequest: (message: string | null) => void;
  readonly operation: string | null;
}) {
  const [message, setMessage] = useState(mergeCase.requestMessage ?? "");
  const ownMember = mergeCase.members[0] ?? null;

  return (
    <div>
      <CaseHeading mergeCase={mergeCase} />
      <ReviewOpeningNotice mergeCase={mergeCase} />
      <CompanyMergeProposal mergeCase={mergeCase} source operation={operation} onRespond={onRespond} />

      {mergeCase.status === "FINALIZED" ? (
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
        <StateCard
          title={mergeCase.rejectionOrigin === "SOURCE_PROPOSAL_DECLINED" ? "회사 합치기 제안을 거절했어요" : "회사 합치기 요청이 거절됐어요"}
          description={mergeCase.appealDueAt
            ? `${formatDateTime(mergeCase.appealDueAt)}까지 이의제기할 수 있습니다. 거절 후 3일 내 접수하면 정리가 보류되고 운영자가 심사하며, 이의제기가 없으면 정리가 진행됩니다.`
            : "이의제기 가능 기한이 끝나면 기존 회사 정리가 시작됩니다."}
        />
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
      ) : mergeCase.proposal ? null : (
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
              onChange={(event) => setMessage(event.target.value)}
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

      {mergeCase.actions.canSubmitInquiry !== null && ["REVIEW_PENDING", "REJECTED", "APPEAL_SUBMITTED"].includes(mergeCase.status) ? (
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
    <section className="mt-8 rounded-xl border border-grayscale-200 p-6">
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

export function CaseHeading({ mergeCase }: { readonly mergeCase: CompanyMergeCaseResponse }) {
  return (
    <div>
      <p className="type-body-8 text-grayscale-500">회사 인증 충돌 검토</p>
      <h1 className="mt-3 type-heading-5 text-grayscale-900">
        {mergeCase.sourceCompanyName} <span className="text-primary-500">→</span> {mergeCase.verifiedCompanyName}
      </h1>
      <p className="mt-2 type-body-8 text-grayscale-600">
        {mergeCase.type === "CROSS_COMPANY"
          ? "기존 미인증 회사의 구성원과 직접 설정한 정보를 인증 회사로 합치는 절차입니다."
          : "회사는 그대로 유지하고 기존 구성원의 직급과 권한만 다시 확인합니다."}
      </p>
      {mergeCase.decisionDueAt && !mergeCase.proposal && !isCompanyMergeReviewOpen(mergeCase) ? (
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
