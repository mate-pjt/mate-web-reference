"use client";

import { useEffect, useId, useMemo, useState } from "react";

import { CloseIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { CheckboxSquare } from "@/components/ui/checkbox";
import type {
  CompanyProfileProposalBasicField,
  CompanyProfileProposalConflictReason,
  CompanyProfileProposalDecisionResponse,
  CompanyProfileProposalItemResponse,
  CompanyProfileProposalResponse,
} from "@/data/company-profile/api-types";
import {
  CompanyProfileApiError,
  decideCompanyProfileChangeProposal,
} from "@/data/company-profile/client";

type CompanyProfileCertificateProposalModalProps = {
  readonly accessToken: string;
  readonly companyId: number;
  readonly onClose: () => void;
  readonly onProposalChange: (proposal: CompanyProfileProposalResponse) => void;
  readonly proposal: CompanyProfileProposalResponse;
};

const BASIC_FIELD_LABELS: Record<CompanyProfileProposalBasicField, string> = {
  COMPANY_NAME: "회사명",
  REPRESENTATIVE_NAME: "대표자명",
  OPENING_DATE: "개업일",
  BASE_ADDRESS: "사업장 주소",
};

const CONFLICT_REASONS = new Set<CompanyProfileProposalConflictReason>([
  "ITEM_VERSION_CONFLICT",
  "ITEM_ALREADY_DECIDED",
  "ITEM_SUPERSEDED",
  "TARGET_STALE",
  "INDUSTRY_FINAL_STATE_CONFLICT",
]);

const PROPOSAL_STATUSES = new Set(["PENDING", "PARTIALLY_DECIDED", "DECIDED", "SUPERSEDED"]);
const ITEM_STATUSES = new Set(["PENDING", "ACCEPTED", "REJECTED", "SUPERSEDED"]);

export function CompanyProfileCertificateProposalModal({
  accessToken,
  companyId,
  onClose,
  onProposalChange,
  proposal: initialProposal,
}: CompanyProfileCertificateProposalModalProps) {
  const titleId = useId();
  const [proposal, setProposal] = useState(initialProposal);
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(new Set());
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const basicItems = useMemo(
    () => proposal.items.filter((item) => item.fieldType === "BASIC_INFORMATION"),
    [proposal.items],
  );
  const pendingItems = useMemo(
    () => proposal.items.filter((item) => item.status === "PENDING"),
    [proposal.items],
  );

  useEffect(() => {
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape" && !submitting) onClose();
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose, submitting]);

  function toggleItem(itemId: string, checked: boolean) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (checked) next.add(itemId);
      else next.delete(itemId);
      return next;
    });
  }

  async function decide(mode: "UPDATE" | "REJECT_ALL") {
    if (submitting || pendingItems.length === 0 || (mode === "UPDATE" && selectedIds.size === 0)) return;
    setSubmitting(true);
    setNotice(null);
    setError(null);
    try {
      const result = await decideCompanyProfileChangeProposal(accessToken, companyId, proposal.proposalId, {
        items: pendingItems.map((item) => ({
          itemId: item.itemId,
          decision: mode === "UPDATE" && selectedIds.has(item.itemId) ? "ACCEPT" : "REJECT",
          expectedVersion: item.version,
        })),
      });
      applyLatest(result.proposal);
      setNotice(mode === "UPDATE" ? "선택한 회사 정보를 업데이트했어요." : "변경 제안을 전체 거절했어요.");
    } catch (cause) {
      const conflict = conflictResponse(cause);
      if (conflict) {
        applyLatest(conflict.proposal);
        setError(conflictMessage(conflict.conflictReason));
      } else {
        setError("변경 제안을 처리하지 못했어요. 현재 내용을 유지한 채 다시 시도해 주세요.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  function applyLatest(latest: CompanyProfileProposalResponse) {
    setProposal(latest);
    setSelectedIds(new Set());
    onProposalChange(latest);
  }

  return (
    <div
      aria-labelledby={titleId}
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 sm:p-6"
      onMouseDown={(event) => {
        if (event.currentTarget === event.target && !submitting) onClose();
      }}
      role="dialog"
    >
      <section className="flex max-h-[calc(100vh-32px)] w-full max-w-[680px] flex-col overflow-hidden rounded-[20px] border border-grayscale-200 bg-white sm:max-h-[calc(100vh-48px)]">
        <header className="flex items-start justify-between gap-6 px-6 pb-5 pt-6 sm:px-8 sm:pt-8">
          <div>
            <p className="type-caption-1 text-primary-400">사업자등록증명 변경 제안</p>
            <h2 className="mt-2 type-heading-7 text-grayscale-800" id={titleId}>회사 정보를 업데이트할까요?</h2>
            <p className="mt-2 type-body-8 text-grayscale-500">
              반영할 항목을 확인해 선택해 주세요. 선택하지 않은 항목은 거절됩니다.
            </p>
          </div>
          <button
            aria-label="변경 제안 닫기"
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-grayscale-600 hover:bg-grayscale-50 disabled:opacity-40"
            disabled={submitting}
            onClick={onClose}
            type="button"
          >
            <CloseIcon aria-hidden className="size-6" focusable="false" />
          </button>
        </header>

        <div className="overflow-y-auto px-6 pb-6 sm:px-8">
          <div className="rounded-xl bg-grayscale-50 px-4 py-3 type-body-8 text-grayscale-600">
            {certificateSourceLabel(proposal)}
          </div>

          <div className="mt-5 space-y-3">
            {basicItems.length === 0 ? (
              <p className="rounded-xl border border-grayscale-100 px-5 py-8 text-center type-body-8 text-grayscale-500">
                확인할 기본정보 항목이 없어요.
              </p>
            ) : basicItems.map((item) => (
              <BasicInformationChange
                checked={selectedIds.has(item.itemId)}
                disabled={submitting || item.status !== "PENDING"}
                item={item}
                key={item.itemId}
                onCheckedChange={(checked) => toggleItem(item.itemId, checked)}
              />
            ))}
          </div>

          {notice ? (
            <p aria-live="polite" className="mt-5 rounded-lg bg-primary-50 px-4 py-3 type-body-8 text-primary-700">{notice}</p>
          ) : null}
          {error ? (
            <p aria-live="polite" className="mt-5 rounded-lg bg-danger-surface px-4 py-3 type-body-8 text-danger-emphasis">{error}</p>
          ) : null}
        </div>

        <footer className="flex flex-col-reverse gap-2 border-t border-grayscale-100 px-6 py-6 sm:flex-row sm:px-8">
          {pendingItems.length === 0 ? (
            <Button className="w-full" disabled={submitting} onClick={onClose} size="lg">닫기</Button>
          ) : (
            <>
              <Button
                className="w-full sm:flex-1"
                disabled={submitting}
                onClick={() => void decide("REJECT_ALL")}
                size="lg"
                variant="danger"
              >
                {submitting ? "처리 중" : "전체 거절"}
              </Button>
              <Button
                className="w-full sm:flex-1"
                disabled={submitting || selectedIds.size === 0}
                onClick={() => void decide("UPDATE")}
                size="lg"
              >
                {submitting ? "업데이트 중" : "업데이트 하기"}
              </Button>
            </>
          )}
        </footer>
      </section>
    </div>
  );
}

function BasicInformationChange({
  checked,
  disabled,
  item,
  onCheckedChange,
}: {
  readonly checked: boolean;
  readonly disabled: boolean;
  readonly item: CompanyProfileProposalItemResponse;
  readonly onCheckedChange: (checked: boolean) => void;
}) {
  const field = item.target.basicField;
  const label = field ? BASIC_FIELD_LABELS[field] : "기본 정보";
  const before = formatBasicValue(item.beforeValue?.basicInformation?.value ?? null, field);
  const after = formatBasicValue(item.afterValue?.basicInformation?.value ?? null, field);

  return (
    <div className="rounded-xl border border-grayscale-100 p-5">
      <div className="flex items-start gap-3">
        <CheckboxSquare
          ariaLabel={`${label} 변경 반영`}
          checked={checked}
          disabled={disabled}
          onCheckedChange={onCheckedChange}
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="type-body-6 text-grayscale-800">{label}</p>
            {item.status !== "PENDING" ? (
              <span className="rounded-full bg-grayscale-100 px-2.5 py-1 type-caption-2 text-grayscale-600">
                {itemStatusLabel(item.status)}
              </span>
            ) : null}
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-center">
            <Value label="현재값" value={before} />
            <span aria-hidden className="text-center type-body-7 text-grayscale-400">→</span>
            <Value emphasized label="새 값" value={after} />
          </div>
        </div>
      </div>
    </div>
  );
}

function Value({ emphasized = false, label, value }: { readonly emphasized?: boolean; readonly label: string; readonly value: string }) {
  return (
    <div className={`min-w-0 rounded-lg px-4 py-3 ${emphasized ? "bg-primary-50" : "bg-grayscale-50"}`}>
      <p className="type-caption-3 text-grayscale-500">{label}</p>
      <p className={`mt-1 break-words type-body-7 ${emphasized ? "text-primary-700" : "text-grayscale-700"}`}>{value}</p>
    </div>
  );
}

function formatBasicValue(value: string | null, field?: CompanyProfileProposalBasicField): string {
  if (!value) return "미제공";
  if (field !== "OPENING_DATE") return value;
  const matched = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return matched ? `${matched[1]}. ${matched[2]}. ${matched[3]}.` : value;
}

function itemStatusLabel(status: CompanyProfileProposalItemResponse["status"]): string {
  if (status === "ACCEPTED") return "반영됨";
  if (status === "REJECTED") return "거절됨";
  if (status === "SUPERSEDED") return "새 증명서로 대체됨";
  return "검토 대기";
}

function certificateSourceLabel(proposal: CompanyProfileProposalResponse): string {
  const version = proposal.source.versionNumber ? `문서 ${proposal.source.versionNumber}차` : "사업자등록증명";
  const issueDate = proposal.source.issueDate ? ` · ${formatDate(proposal.source.issueDate)} 발급` : "";
  return `${version}${issueDate}`;
}

function formatDate(value: string): string {
  const matched = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  return matched ? `${matched[1]}. ${matched[2]}. ${matched[3]}.` : value;
}

function conflictResponse(cause: unknown): CompanyProfileProposalDecisionResponse | null {
  if (!(cause instanceof CompanyProfileApiError) || cause.status !== 409 || !isRecord(cause.data)) return null;
  const { conflictReason, proposal } = cause.data;
  if (typeof conflictReason !== "string" || !CONFLICT_REASONS.has(conflictReason as CompanyProfileProposalConflictReason)) return null;
  if (!isProposalResponse(proposal)) return null;
  return cause.data as CompanyProfileProposalDecisionResponse;
}

function isProposalResponse(value: unknown): value is CompanyProfileProposalResponse {
  if (!isRecord(value) || typeof value.proposalId !== "string" || typeof value.version !== "number") return false;
  if (typeof value.status !== "string" || !PROPOSAL_STATUSES.has(value.status)) return false;
  if (typeof value.detectedAt !== "string" || !isRecord(value.source) || !Array.isArray(value.items)) return false;
  const source = value.source;
  if (source.type !== "BUSINESS_REGISTRATION_CERTIFICATE") return false;
  if (source.versionNumber !== null && source.versionNumber !== undefined && typeof source.versionNumber !== "number") return false;
  if (source.issueDate !== null && source.issueDate !== undefined && typeof source.issueDate !== "string") return false;
  return value.items.every((item) => {
    if (!isRecord(item) || typeof item.itemId !== "string" || typeof item.version !== "number") return false;
    if (typeof item.status !== "string" || !ITEM_STATUSES.has(item.status)) return false;
    return typeof item.fieldType === "string" && isRecord(item.target);
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function conflictMessage(reason: CompanyProfileProposalConflictReason | null): string {
  if (reason === "ITEM_SUPERSEDED") return "더 최신 증명서가 확인되어 이 제안은 더 이상 처리할 수 없어요. 최신 상태를 표시했습니다.";
  if (reason === "TARGET_STALE") return "회사 정보가 다른 경로에서 먼저 변경됐어요. 최신 상태를 확인하고 다시 선택해 주세요.";
  if (reason === "ITEM_ALREADY_DECIDED") return "다른 검토자가 먼저 결정했어요. 최신 결과를 표시했습니다.";
  if (reason === "ITEM_VERSION_CONFLICT") return "검토 항목이 먼저 변경됐어요. 최신 상태에서 다시 선택해 주세요.";
  return "함께 반영할 수 없는 변경이 포함되어 최신 상태를 표시했습니다.";
}
