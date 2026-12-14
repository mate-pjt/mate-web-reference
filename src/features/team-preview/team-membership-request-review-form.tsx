"use client";
import { useState, type ReactNode } from "react";
import { DownArrowIcon } from "@/components/icons";
import { TextInput } from "@/components/ui/input";
import Image from "@/components/ui/figma-image";
import { ReferenceDialog } from "@/components/ui/reference-dialog";
import type { ApproveCompanyMembershipRequest, CompanyMembershipRequestReviewResponse, RejectCompanyMembershipRequest } from "@/data/company-membership/review-api-types";
import { buildMembershipApprovalCommand, buildMembershipRejectionCommand, initialMembershipApprovalDraft, type MembershipApprovalDraft, type ReviewPositionSelection } from "@/data/company-membership/review-form-state";
import type { CompanyPermissionDefinitionResponse, CompanyPositionResponse } from "@/data/company-team/api-types";
import { CompanyPermissionSelector } from "./company-permission-selector";
import { teamRoleChoiceClass } from "./team-permission-presentation";

const dialogReasonLimit = 150;

export function TeamMembershipRequestReviewForm({ definitions, onApprove, onReject, operation, positions, request, presentation = "page", onClose, summary, operationError, initialDraft }: {
  readonly initialDraft?: MembershipApprovalDraft;
  readonly definitions: CompanyPermissionDefinitionResponse; readonly onApprove: (command: ApproveCompanyMembershipRequest) => void;
  readonly onReject: (command: RejectCompanyMembershipRequest) => void; readonly operation: "approve" | "reject" | null;
  readonly positions: readonly CompanyPositionResponse[]; readonly request: CompanyMembershipRequestReviewResponse;
  readonly presentation?: "page" | "dialog"; readonly onClose?: () => void; readonly summary?: ReactNode; readonly operationError?: string | null;
}) {
  const [draft, setDraft] = useState<MembershipApprovalDraft>(() => initialDraft ?? initialMembershipApprovalDraft(request));
  const [rejectionReason, setRejectionReason] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const disabled = operation !== null || !request.capabilities.canReview;
  // 대표자 신청을 팀원으로 바꿔 검토하는 동안은 승인만 가능하고 원래 선택으로 돌리면 거절할 수 있다.
  const canReject = request.capabilities.canReview && (!request.requestedRepresentative || draft.representative);
  const rejectionDisabled = operation !== null || !canReject;
  const approval = buildMembershipApprovalCommand(request, definitions, draft);
  const custom = positions.filter(position => position.type === "CUSTOM" && !position.system);
  const dialog = presentation === "dialog";
  const rejectionCommand = dialog && rejectionReason.length > dialogReasonLimit
    ? null
    : buildMembershipRejectionCommand(request.version, rejectionReason);

  function submitApproval() {
    if (disabled || !approval) return;
    setValidationError(null);
    onApprove(approval);
  }
  function submitRejection() {
    if (rejectionDisabled) return;
    if (!rejectionCommand) {
      setValidationError(`거절 사유를 ${dialog ? dialogReasonLimit : 300}자 이내로 입력해 주세요.`);
      return;
    }
    setValidationError(null);
    onReject(rejectionCommand);
  }
  const buttons = <>
    <button
      type="button"
      disabled={rejectionDisabled || (dialog && !rejectionCommand)}
      className="h-16 rounded-2xl bg-danger-surface px-5 text-lg font-bold text-[#e65555] disabled:opacity-40"
      onClick={dialog ? submitRejection : () => setRejecting(true)}
    >{dialog && operation === "reject" ? "거절 중" : "거절하기"}</button>
    <button type="button" disabled={disabled || !approval} className="h-16 rounded-2xl bg-primary-400 px-5 text-lg font-bold text-white disabled:opacity-40" onClick={submitApproval}>{operation === "approve" ? "승인 중" : dialog ? "승인하기" : "이 내용으로 승인"}</button>
  </>;
  const error = validationError ?? operationError;
  const errorNotice = error && <p role="alert" className="mt-4 rounded-lg bg-danger-surface p-3 text-sm text-danger">{error}</p>;
  const body = <div className="text-grayscale-700 [&_button[aria-pressed=false]]:text-grayscale-700">
    {summary}
    <fieldset className={summary ? "mt-6" : ""}><legend className="text-base font-medium leading-[22px]">대표자 여부</legend><div className="mt-2 grid grid-cols-2 gap-2">
      <button type="button" aria-pressed={!draft.representative} disabled={disabled || (request.requestedRepresentative && (!request.capabilities.canApproveRepresentative || !request.capabilities.canEditPosition))} className={teamRoleChoiceClass(!draft.representative)} onClick={() => setDraft(current => current.representative ? {
        ...current, representative: false, position: current.position.kind === "NONE" ? initialNormalPosition(request, custom) : current.position,
      } : current)}>{dialog ? "팀원" : "일반 구성원으로 수정"}</button>
      <button type="button" aria-pressed={draft.representative} disabled={disabled || !request.requestedRepresentative || !request.capabilities.canApproveRepresentative} className={teamRoleChoiceClass(draft.representative)} onClick={() => setDraft(current => ({ ...current, representative: true }))}>{dialog ? "대표자" : "대표자로 승인"}</button>
    </div></fieldset>
    {draft.representative && <p className="mt-2 flex min-h-[68px] items-center gap-1 rounded-xl bg-grayscale-50 p-4 text-sm font-semibold"><Image src="/icon/24dp/important.svg" width={20} height={20} alt="" />대표자는 대표자 직급과 관리자 전체 권한이 자동으로 적용돼요.</p>}
    {request.requestedRepresentative && !request.capabilities.canApproveRepresentative && <p className="mt-3 text-sm text-danger">대표자 승인 권한이 없습니다.</p>}
    {!request.requestedRepresentative && <p className="mt-2 text-sm text-grayscale-500">일반 구성원 신청은 대표자로 변경할 수 없습니다.</p>}
    {!draft.representative && <fieldset className="mt-4 text-base font-medium leading-[22px]">
      <legend>부여할 직급</legend>
      <div className="relative mt-2">
        <select aria-label="승인할 기존 직급" className="h-12 w-full appearance-none rounded-lg border border-grayscale-200 bg-white pl-[9px] pr-9 disabled:bg-grayscale-50" disabled={disabled || !request.capabilities.canEditPosition} value={draft.position.kind === "NEW" ? "new" : draft.position.kind === "EXISTING" ? String(draft.position.positionId) : ""} onChange={event => { setValidationError(null); setDraft(current => ({ ...current, position: event.target.value === "new" ? { kind: "NEW", name: request.proposedPositionName ?? "" } : event.target.value ? { kind: "EXISTING", positionId: Number(event.target.value) } : { kind: "NONE" } })); }}>
          <option value="">직급을 선택해 주세요.</option><option value="new">+직접 추가하기</option>{request.requestedPositionId !== null && !custom.some(position => position.id === request.requestedPositionId) && <option value={String(request.requestedPositionId)}>{request.requestedPositionName ?? "신청한 직급"}</option>}{custom.map(position => <option key={position.id} value={String(position.id)}>{position.name}</option>)}
        </select>
        <DownArrowIcon aria-hidden className="pointer-events-none absolute right-2.5 top-4 size-4 text-grayscale-600" />
      </div>
      {draft.position.kind === "NEW" && <TextInput
        aria-label="새 직급" clearable={false} className="mt-2 !w-full" disabled={disabled || !request.capabilities.canEditPosition}
        maxLength={30} value={draft.position.name} placeholder="새 직급 이름"
        onValueChange={name => setDraft(current => ({ ...current, position: { kind: "NEW", name } }))}
      />}
      {!request.capabilities.canEditPosition && <span className="mt-2 block text-sm text-grayscale-500">직급 편집 권한이 없어 신청자가 선택한 직급으로만 승인할 수 있어요.</span>}
    </fieldset>}
    <div className="mt-6 border-t border-grayscale-200 pt-6 [&_p]:text-grayscale-700"><CompanyPermissionSelector canManagePermissions={draft.representative || request.capabilities.canManagePermissions} definitions={definitions} disabled={disabled || draft.representative} extraPermissionCodes={draft.representative ? new Set() : draft.extraPermissionCodes} onSelectionChange={(preset, extraPermissionCodes) => setDraft(current => ({ ...current, preset, extraPermissionCodes }))} preset={draft.representative ? "ADMIN" : draft.preset} /></div>
    {dialog && canReject && (
      <div className="mt-6 rounded-2xl bg-[#f8f9fa] p-6">
        <label className="flex items-center gap-1 text-sm font-semibold leading-5" htmlFor="membership-rejection-reason">
          <Image src="/icon/24dp/no.svg" width={20} height={20} alt="" />
          잠시만요! 거절 사유를 알려주세요.
        </label>
        <textarea
          id="membership-rejection-reason"
          className="mt-4 block h-[150px] w-full resize-none rounded-lg border border-grayscale-200 bg-white p-[11px] text-base font-medium leading-[22px] placeholder:text-grayscale-500 focus:border-primary-400 focus:outline-none"
          disabled={rejectionDisabled}
          value={rejectionReason}
          onChange={event => setRejectionReason(event.target.value)}
          placeholder="상대방에게 전달할 사유를 간단히 적어주세요."
          maxLength={dialogReasonLimit}
        />
        <p className="mt-4 text-right text-sm font-medium leading-5 text-grayscale-600">{rejectionReason.length}/{dialogReasonLimit}</p>
      </div>
    )}
    {!request.capabilities.canReview && <p className="mt-4 text-sm text-grayscale-500">이 신청을 승인하거나 거절할 권한이 없습니다. 신청 내용만 확인할 수 있어요.</p>}
    {!dialog && errorNotice}
  </div>;
  const rejection = rejecting && <ReferenceDialog variant="form" title="합류 신청을 거절할까요?" onClose={() => { if (!operation) setRejecting(false); }} footer={<><button type="button" disabled={operation !== null} className="bg-grayscale-50" onClick={() => setRejecting(false)}>돌아가기</button><button type="button" className="bg-[#fff3f4] text-[#ee2f3f] disabled:opacity-40" disabled={rejectionDisabled || !rejectionReason.trim()} onClick={submitRejection}>{operation === "reject" ? "거절 중" : "신청 거절"}</button></>}>
    <label className="block text-base">거절 사유<textarea id="membership-rejection-reason" className="mt-2 min-h-32 w-full rounded-lg border border-grayscale-200 p-3" disabled={operation !== null} maxLength={300} value={rejectionReason} onChange={event => setRejectionReason(event.target.value)} placeholder="신청자에게 전달할 사유를 입력해 주세요." /></label><p className="mt-1 text-right text-sm text-grayscale-500">{rejectionReason.length}/300</p>{(validationError || operationError) && <p role="alert" className="mt-3 text-danger">{validationError ?? operationError}</p>}
  </ReferenceDialog>;
  return <>{dialog ? <ReferenceDialog variant="form" wide title={"팀원으로 함께할지\n결정해 주세요!"}
    panelClassName="!rounded-b-[20px] inset-ring inset-ring-grayscale-200 [&>button]:text-grayscale-700 [@media(min-height:1040px)]:mt-7" titleClassName="!text-[#343a40]"
    onClose={() => { if (!operation) onClose?.(); }} footer={buttons}>
    <div className="grid h-[clamp(140px,calc(90dvh-274px),634px)] grid-rows-[minmax(0,1fr)_auto]">
      <div className="relative">
        <div role="region" aria-label="신청 검토 내용" className={`h-full overflow-y-auto [scrollbar-width:none] ${canReject ? "pb-20" : "pb-14"}`}>{body}</div>
        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-[50px] bg-gradient-to-b from-white/0 to-white" />
      </div>
      {errorNotice}
    </div>
  </ReferenceDialog> : <div className="mt-6 rounded-2xl bg-white p-6">{body}<div className="mt-8 flex justify-end gap-2">{buttons}</div></div>}{rejection}</>;
}

function initialNormalPosition(request: CompanyMembershipRequestReviewResponse, positions: readonly CompanyPositionResponse[]): ReviewPositionSelection {
  if (request.requestedPositionId) return { kind: "EXISTING", positionId: request.requestedPositionId };
  if (request.proposedPositionName) return { kind: "NEW", name: request.proposedPositionName };
  if (positions[0]) return { kind: "EXISTING", positionId: positions[0].id };
  return { kind: "NEW", name: "" };
}
