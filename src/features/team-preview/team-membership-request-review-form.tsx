"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { TextInput } from "@/components/ui/input";
import type { ApproveCompanyMembershipRequest, CompanyMembershipRequestReviewResponse, RejectCompanyMembershipRequest } from "@/data/company-membership/review-api-types";
import {
  buildMembershipApprovalCommand,
  buildMembershipRejectionCommand,
  initialMembershipApprovalDraft,
  type MembershipApprovalDraft,
  type ReviewPositionSelection,
} from "@/data/company-membership/review-form-state";
import type {
  CompanyPermissionDefinitionResponse,
  CompanyPermissionPreset,
  CompanyPositionResponse,
} from "@/data/company-team/api-types";

import { CompanyPermissionSelector } from "./company-permission-selector";

export function TeamMembershipRequestReviewForm({
  definitions,
  onApprove,
  onReject,
  operation,
  positions,
  request,
}: {
  readonly definitions: CompanyPermissionDefinitionResponse;
  readonly onApprove: (command: ApproveCompanyMembershipRequest) => void;
  readonly onReject: (command: RejectCompanyMembershipRequest) => void;
  readonly operation: "approve" | "reject" | null;
  readonly positions: readonly CompanyPositionResponse[];
  readonly request: CompanyMembershipRequestReviewResponse;
}) {
  const [draft, setDraft] = useState<MembershipApprovalDraft>(() => initialMembershipApprovalDraft(request));
  const [rejectionReason, setRejectionReason] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);
  const disabled = operation !== null || !request.capabilities.canReview;
  const approvalDisabled = disabled || (request.requestedRepresentative && !request.capabilities.canApproveRepresentative);
  const customPositions = positions.filter((position) => position.type === "CUSTOM" && !position.system);

  function updatePosition(position: ReviewPositionSelection) {
    setDraft((current) => ({ ...current, position }));
    setValidationError(null);
  }

  function submitApproval() {
    const command = buildMembershipApprovalCommand(request, definitions, draft);
    if (!command) {
      setValidationError(approvalValidationMessage(request, draft));
      return;
    }
    setValidationError(null);
    onApprove(command);
  }

  function submitRejection() {
    if (!request.capabilities.canReview) {
      setValidationError("소속 신청을 승인하거나 거절할 권한이 없습니다.");
      return;
    }
    const command = buildMembershipRejectionCommand(request.version, rejectionReason);
    if (!command) {
      setValidationError("거절 사유를 300자 이내로 입력해 주세요.");
      return;
    }
    setValidationError(null);
    onReject(command);
  }

  return (
    <div className="mt-8 grid grid-cols-[minmax(0,1fr)_300px] gap-6">
      <section className="rounded-xl border border-grayscale-200 p-6">
        <h2 className="type-heading-7 text-grayscale-900">승인 내용</h2>

        {request.requestedRepresentative ? (
          <div className="mt-6">
            <span className="mb-2 block type-body-7 text-grayscale-600">최종 소속 형태</span>
            <div className="grid grid-cols-2 gap-3">
              <ChoiceButton
                disabled={disabled || !request.capabilities.canApproveRepresentative}
                label="대표자로 승인"
                onClick={() => setDraft((current) => ({ ...current, representative: true, position: { kind: "NONE" } }))}
                selected={draft.representative}
              />
              <ChoiceButton
                disabled={disabled || !request.capabilities.canApproveRepresentative || !request.capabilities.canEditPosition}
                label="일반 구성원으로 수정"
                onClick={() => setDraft((current) => ({
                  ...current,
                  representative: false,
                  position: initialNormalPosition(request, customPositions),
                }))}
                selected={!draft.representative}
              />
            </div>
            {!request.capabilities.canApproveRepresentative ? (
              <p className="mt-3 rounded-lg bg-[#fff4f4] px-4 py-3 type-body-8 text-[#c63f3f]">
                대표자 승인 권한이 없습니다.
              </p>
            ) : !request.capabilities.canEditPosition ? (
              <p className="mt-3 type-body-8 text-grayscale-500">
                일반 구성원으로 수정하려면 직급 편집 권한도 필요합니다.
              </p>
            ) : null}
          </div>
        ) : (
          <p className="mt-6 rounded-lg bg-grayscale-50 px-4 py-3 type-body-8 text-grayscale-600">
            일반 구성원 신청은 대표자로 변경할 수 없습니다.
          </p>
        )}

        {!draft.representative ? (
          <>
            <PositionEditor
              canEdit={request.capabilities.canEditPosition}
              disabled={disabled}
              onChange={updatePosition}
              positions={customPositions}
              request={request}
              selection={draft.position}
            />
            <div className="mt-8 border-t border-grayscale-200 pt-8">
              <CompanyPermissionSelector
                canManagePermissions={request.capabilities.canManagePermissions}
                definitions={definitions}
                disabled={disabled}
                extraPermissionCodes={draft.extraPermissionCodes}
                onSelectionChange={(preset: CompanyPermissionPreset, extraPermissionCodes) => {
                  setDraft((current) => ({ ...current, preset, extraPermissionCodes }));
                }}
                preset={draft.preset}
              />
            </div>
          </>
        ) : (
          <div className="mt-6 rounded-lg bg-primary-100 px-4 py-3 type-body-8 text-primary-700">
            대표자는 대표자 직급과 관리자 전체 권한이 자동으로 적용됩니다.
          </div>
        )}

        {validationError ? (
          <p aria-live="polite" className="mt-5 rounded-lg bg-[#fff4f4] px-4 py-3 type-body-8 text-[#c63f3f]">
            {validationError}
          </p>
        ) : null}
        {!request.capabilities.canReview ? (
          <p className="mt-5 rounded-lg bg-grayscale-50 px-4 py-3 type-body-8 text-grayscale-600">
            이 신청을 승인하거나 거절할 권한이 없습니다. 신청 내용만 확인할 수 있어요.
          </p>
        ) : null}

        <div className="mt-6 flex justify-end">
          <Button disabled={approvalDisabled} onClick={submitApproval} size="lg">
            {operation === "approve" ? "승인 중" : "이 내용으로 승인"}
          </Button>
        </div>
      </section>

      <aside className="h-fit rounded-xl border border-grayscale-200 p-5">
        <h2 className="type-heading-7 text-grayscale-900">신청 거절</h2>
        <label className="mt-5 block type-body-7 text-grayscale-600" htmlFor="membership-rejection-reason">
          거절 사유
        </label>
        <textarea
          className="mt-2 min-h-32 w-full resize-y rounded-lg border border-grayscale-200 p-3 type-body-8 text-grayscale-700 outline-none focus:border-primary"
          disabled={disabled}
          id="membership-rejection-reason"
          maxLength={300}
          onChange={(event) => setRejectionReason(event.target.value)}
          placeholder="신청자에게 전달할 사유를 입력해 주세요."
          value={rejectionReason}
        />
        <p className="mt-1 text-right type-caption-3 text-grayscale-500">{rejectionReason.length}/300</p>
        <Button className="mt-4 w-full" disabled={disabled || !rejectionReason.trim()} onClick={submitRejection} variant="danger">
          {operation === "reject" ? "거절 중" : "신청 거절"}
        </Button>
      </aside>
    </div>
  );
}

function PositionEditor({
  canEdit,
  disabled,
  onChange,
  positions,
  request,
  selection,
}: {
  readonly canEdit: boolean;
  readonly disabled: boolean;
  readonly onChange: (selection: ReviewPositionSelection) => void;
  readonly positions: readonly CompanyPositionResponse[];
  readonly request: CompanyMembershipRequestReviewResponse;
  readonly selection: ReviewPositionSelection;
}) {
  const selectionMode = selection.kind === "NEW" ? "NEW" : "EXISTING";
  const selectedId = selection.kind === "EXISTING" ? String(selection.positionId) : "";
  const requestedPositionMissing = request.requestedPositionId !== null && !positions.some((position) => position.id === request.requestedPositionId);
  return (
    <div className="mt-8">
      <span className="mb-2 block type-body-7 text-grayscale-600">최종 직급</span>
      <div className="grid grid-cols-2 gap-3">
        <ChoiceButton
          disabled={disabled || !canEdit}
          label="기존 직급"
          onClick={() => {
            const fallbackId = request.requestedPositionId ?? positions[0]?.id;
            onChange(fallbackId ? { kind: "EXISTING", positionId: fallbackId } : { kind: "NONE" });
          }}
          selected={selectionMode === "EXISTING"}
        />
        <ChoiceButton
          disabled={disabled || !canEdit}
          label="새 직급"
          onClick={() => onChange({ kind: "NEW", name: request.proposedPositionName ?? "" })}
          selected={selectionMode === "NEW"}
        />
      </div>

      {selectionMode === "EXISTING" ? (
        <select
          aria-label="승인할 기존 직급"
          className="mt-3 h-12 w-full rounded-lg border border-grayscale-200 bg-white px-3 type-body-3 text-grayscale-700"
          disabled={disabled || !canEdit}
          onChange={(event) => onChange({ kind: "EXISTING", positionId: Number(event.target.value) })}
          value={selectedId}
        >
          <option value="">직급을 선택해 주세요.</option>
          {requestedPositionMissing ? (
            <option value={String(request.requestedPositionId)}>{request.requestedPositionName ?? "신청한 직급"}</option>
          ) : null}
          {positions.map((position) => <option key={position.id} value={String(position.id)}>{position.name}</option>)}
        </select>
      ) : (
        <TextInput
          className="mt-3 w-full"
          disabled={disabled || !canEdit}
          maxLength={30}
          onValueChange={(name) => onChange({ kind: "NEW", name })}
          placeholder="새 직급 이름"
          value={selection.kind === "NEW" ? selection.name : ""}
        />
      )}
      {!canEdit ? (
        <p className="mt-2 type-body-8 text-grayscale-500">직급 편집 권한이 없어 신청자가 선택한 직급으로만 승인할 수 있어요.</p>
      ) : null}
    </div>
  );
}

function ChoiceButton({
  disabled,
  label,
  onClick,
  selected,
}: {
  readonly disabled: boolean;
  readonly label: string;
  readonly onClick: () => void;
  readonly selected: boolean;
}) {
  return (
    <button
      aria-pressed={selected}
      className={`h-12 rounded-lg border type-body-6 ${selected ? "border-primary bg-primary-100 text-primary-700" : "border-grayscale-200 text-grayscale-600"}`}
      disabled={disabled}
      onClick={onClick}
      type="button"
    >
      {label}
    </button>
  );
}

function initialNormalPosition(
  request: CompanyMembershipRequestReviewResponse,
  positions: readonly CompanyPositionResponse[],
): ReviewPositionSelection {
  if (request.requestedPositionId) return { kind: "EXISTING", positionId: request.requestedPositionId };
  if (request.proposedPositionName) return { kind: "NEW", name: request.proposedPositionName };
  if (positions[0]) return { kind: "EXISTING", positionId: positions[0].id };
  return { kind: "NEW", name: "" };
}

function approvalValidationMessage(
  request: CompanyMembershipRequestReviewResponse,
  draft: MembershipApprovalDraft,
): string {
  if (!request.capabilities.canReview) return "소속 신청을 승인하거나 거절할 권한이 없습니다.";
  if (request.requestedRepresentative && !request.capabilities.canApproveRepresentative) {
    return "대표자 승인 권한이 없습니다.";
  }
  if (draft.position.kind === "NONE" && !draft.representative) return "승인할 직급을 선택해 주세요.";
  if (draft.position.kind === "NEW" && !draft.position.name.trim()) return "새 직급 이름을 입력해 주세요.";
  if (!request.capabilities.canManagePermissions && (draft.preset !== "VIEWER" || draft.extraPermissionCodes.size > 0)) {
    return "권한 관리 권한이 없습니다.";
  }
  if (!request.capabilities.canEditPosition) return "직급 편집 권한이 없습니다.";
  return "승인할 내용을 다시 확인해 주세요.";
}
