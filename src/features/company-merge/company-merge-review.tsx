"use client";

import { useMemo, useState } from "react";

import Image from "@/components/ui/figma-image";
import { CheckIcon, StrokeRightArrowIcon } from "@/components/icons";
import { ReferenceDialog } from "@/components/ui/reference-dialog";
import { Button } from "@/components/ui/button";
import { CheckboxSquare } from "@/components/ui/checkbox";
import type {
  CompanyMergeCaseResponse,
  CompanyMergeMemberDecisionResponse,
  CompanyMergeMemberDraftRequest,
} from "@/data/company-merge/api-types";
import type {
  CompanyPermissionDefinitionResponse,
  CompanyPositionResponse,
} from "@/data/company-team/api-types";

import { CompanyMergeMemberApprovalEditor } from "./company-merge-member-approval-editor";
import { isCompanyMergeReviewOpen } from "./company-merge-proposal";
import { CaseHeading } from "./company-merge-source-status";

type MemberSelector =
  | { readonly kind: "MEMBERS"; readonly membershipIds: readonly number[] }
  | { readonly kind: "POSITION"; readonly positionId: number };

type EditorTarget = {
  readonly members: readonly CompanyMergeMemberDecisionResponse[];
  readonly selector: MemberSelector;
};

export function CompanyMergeReview({
  definitions,
  mergeCase,
  onApproveRepresentatives,
  onDecideManualSettings,
  onDecideMember,
  onDecideMembers,
  onFinalize,
  onRejectCase,
  operation,
  operationError,
  positions,
}: {
  readonly definitions: CompanyPermissionDefinitionResponse;
  readonly mergeCase: CompanyMergeCaseResponse;
  readonly onApproveRepresentatives: () => void;
  readonly onDecideManualSettings: (decision: "TRANSFER" | "SKIP") => void;
  readonly onDecideMember: (
    membershipId: number,
    decision: "APPROVE" | "REJECT",
    draft: CompanyMergeMemberDraftRequest | null,
  ) => Promise<boolean>;
  readonly onDecideMembers: (
    selector: MemberSelector,
    decision: "APPROVE" | "REJECT",
    draft: CompanyMergeMemberDraftRequest | null,
  ) => Promise<boolean>;
  readonly onFinalize: () => void;
  readonly onRejectCase: (reason: string) => void;
  readonly operation: string | null;
  readonly operationError?: string | null;
  readonly positions: readonly CompanyPositionResponse[];
}) {
  const [step, setStep] = useState(0);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<number>>(new Set());
  const [sourcePositionId, setSourcePositionId] = useState<number | null>(null);
  const [editorTarget, setEditorTarget] = useState<EditorTarget | null>(null);
  const [editorAttempted, setEditorAttempted] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const pendingMembers = mergeCase.members.filter((member) => member.decision === "PENDING");
  const selectedMembers = mergeCase.members.filter((member) => selectedIds.has(member.sourceMembershipId));
  const positionGroups = useMemo(() => uniquePositions(mergeCase.members), [mergeCase.members]);
  const positionMembers = mergeCase.members.filter((member) => member.sourcePositionId === sourcePositionId);
  const reviewOpen = mergeCase.status === "REVIEW_PENDING" && isCompanyMergeReviewOpen(mergeCase);
  const disabled = operation !== null || mergeCase.actions.canReview !== true || !reviewOpen;
  const editorMembers = editorTarget
    ? mergeCase.members.filter(member => editorTarget.selector.kind === "POSITION"
      ? member.sourcePositionId === editorTarget.selector.positionId
      : editorTarget.selector.membershipIds.includes(member.sourceMembershipId))
    : [];

  function openEditor(target: EditorTarget) {
    setEditorAttempted(false);
    setEditorTarget(target);
  }

  async function decideEditor(decision: "APPROVE" | "REJECT", draft: CompanyMergeMemberDraftRequest | null) {
    if (!editorTarget || disabled || editorMembers.length === 0) return;
    const target = editorTarget;
    setEditorAttempted(true);
    const succeeded = target.selector.kind === "MEMBERS" && target.members.length === 1
      ? await onDecideMember(target.members[0].sourceMembershipId, decision, draft)
      : await onDecideMembers(target.selector, decision, draft);
    if (succeeded) setEditorTarget(current => current === target ? null : current);
  }

  function decideSelection(decision: "APPROVE" | "REJECT", draft: CompanyMergeMemberDraftRequest | null = null) {
    if (selectedMembers.length === 0) return;
    onDecideMembers(
      { kind: "MEMBERS", membershipIds: selectedMembers.map((member) => member.sourceMembershipId) },
      decision,
      draft,
    );
  }

  function decidePosition(decision: "APPROVE" | "REJECT", draft: CompanyMergeMemberDraftRequest | null = null) {
    if (!sourcePositionId || positionMembers.length === 0) return;
    onDecideMembers({ kind: "POSITION", positionId: sourcePositionId }, decision, draft);
  }

  return (
    <div>
      <CaseHeading mergeCase={mergeCase} review />

      {mergeCase.status === "FINALIZED" ? (
        <StatePanel label={`회사 합치기가 완료됐습니다. ${mergeCase.finalizedMemberCount ?? 0}명이 이전됐어요.`} />
      ) : mergeCase.status === "APPEAL_SUBMITTED" ? (
        <StatePanel label="이의제기가 접수되어 운영자가 심사 중입니다. 기존 회사 정리가 보류됩니다." />
      ) : mergeCase.status === "CLEANUP_PENDING" ? (
        <StatePanel label="기존 회사 정리가 진행 중입니다." />
      ) : mergeCase.status === "CLEANUP_COMPLETED" ? (
        <StatePanel label="기존 회사 정리가 완료됐습니다." />
      ) : mergeCase.status === "REJECTED" ? (
        <StatePanel label="회사 합치기 요청을 거절했습니다." />
      ) : !isCompanyMergeReviewOpen(mergeCase) ? (
        <StatePanel label={`${mergeCase.sourceCompanyName}에서 합치기 요청을 보내면 구성원 검토를 시작할 수 있습니다.`} />
      ) : (
        <>
          <nav aria-label="회사 통합 검토 단계" className="mt-8 flex flex-wrap gap-2">
            {["기존 팀원", "회사 정보", "회사 통합"].map((label, index) => {
              const complete = index === 0 ? pendingMembers.length === 0 : index === 1 ? mergeCase.manualSettingsDecision !== "PENDING" : step === 2 && mergeCase.actions.canFinalize === true;
              return <button type="button" key={label} aria-current={step === index ? "step" : undefined} onClick={() => setStep(index)} className={`flex h-12 items-center gap-2 whitespace-nowrap rounded-xl px-[18px] text-lg font-bold leading-[25px] ${complete ? "w-[228px]" : "w-[135px]"} ${step === index ? "bg-[#343a40] text-white" : "bg-grayscale-50 text-grayscale-700"} ${index === 2 && step !== 2 ? "opacity-40" : ""}`}>
                <Image src={index === 0 ? "/icon/figma/society.png" : index === 1 ? "/icon/24dp/company.svg" : `/icon/figma/flag-${step === 2 ? "active" : "idle"}.png`} width={24} height={24} alt="" />
                {label}
                {complete ? <span className="ml-auto flex items-center gap-1 whitespace-nowrap px-2 text-sm font-semibold text-primary-300"><CheckIcon className="size-4" />검토완료</span> : null}
              </button>;
            })}
          </nav>
          <section className="mt-6" hidden={step !== 0}>
            <div className="min-h-[calc(100dvh-286px)]">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[920px] table-fixed border-separate border-spacing-0 text-left text-base font-medium leading-[22px] text-grayscale-700">
                  <colgroup>{[120, 160, 280, 160, 160, 300].map((width, index) => <col key={index} style={{ width: `${width / 11.8}%` }} />)}</colgroup>
                  <thead><tr className="h-[46px] text-grayscale-600">{["상태", "이름", "이메일", "기존 직급", "부여할 권한", "작업"].map((label, index) => <th key={label} className={`${index === 1 || index === 5 ? "px-4" : "px-1.5"} font-semibold ${index >= 3 ? "text-right" : ""}`}>{label}</th>)}</tr></thead>
                  <tbody>{mergeCase.members.map((member, index) => <tr key={member.sourceMembershipId} className={`h-[60px] [&>td:first-child]:rounded-l-lg [&>td:last-child]:rounded-r-lg ${index % 2 === 0 ? "[&>td]:bg-grayscale-50" : ""}`}>
                    <td className="px-1.5"><span className={`inline-flex h-7 items-center justify-center rounded-md px-2.5 text-sm font-semibold ${member.decision === "APPROVED" ? "bg-primary-100 text-primary-400" : member.decision === "REJECTED" ? "bg-[#fef3f3] text-[#ee2f3f]" : "bg-grayscale-50"}`}>{decisionLabel(member.decision)}</span></td>
                    <td className="px-4"><div className="flex items-center gap-2">{bulkOpen ? <CheckboxSquare ariaLabel={`${member.displayName} 선택`} checked={selectedIds.has(member.sourceMembershipId)} disabled={disabled} onCheckedChange={(checked) => setSelectedIds(current => toggleId(current, member.sourceMembershipId, checked))} /> : null}{member.displayName}</div></td>
                    <td className="wrap-anywhere px-1.5">
                      {step === 0 && mergeCase.actions.canReview === true && member.email?.trim() ? member.email : "제공되지 않음"}
                    </td>
                    <td className="px-1.5 text-right">{member.sourcePositionType === "REPRESENTATIVE" ? "대표" : member.sourcePositionName}</td>
                    <td className="px-1.5 text-right">{approvalSummary(member, positions)}</td>
                    <td className="px-4 text-right"><button type="button" aria-label={`${member.displayName} ${member.decision === "PENDING" ? "검토" : "수정"}`} className={`h-[38px] w-[74px] rounded-lg font-semibold disabled:opacity-50 ${member.decision === "PENDING" ? "bg-primary-400 text-white" : "bg-primary-100 text-primary-400"}`} disabled={disabled} onClick={() => openEditor({ members: [member], selector: { kind: "MEMBERS", membershipIds: [member.sourceMembershipId] } })}>{member.decision === "PENDING" ? "검토" : "수정"}</button></td>
                  </tr>)}</tbody>
                </table>
                {mergeCase.members.length === 0 ? <p className="py-10 text-center text-base text-grayscale-600">검토할 팀원이 없습니다.</p> : null}
              </div>
              {pendingMembers.length === 0 ? <NextBanner title="팀원 검토가 끝났어요!" description="다음으로 이동해 회사 정보를 검토해 보세요." button="다음으로 이동하기" onClick={() => setStep(1)} /> : null}
            </div>
            <details className="mt-6 text-sm text-grayscale-600" open={bulkOpen} onToggle={event => setBulkOpen(event.currentTarget.open)}>
              <summary className="w-fit cursor-pointer font-semibold">팀원 일괄 검토 · 대기 {pendingMembers.length}명</summary>
            <div className="mt-5 grid grid-cols-[minmax(0,1fr)_auto] gap-3 rounded-xl bg-grayscale-50 p-4">
              <select
                aria-label="기존 회사 직급"
                className="h-11 rounded-lg border border-grayscale-200 bg-white px-3 type-body-8 text-grayscale-700"
                disabled={disabled}
                onChange={(event) => setSourcePositionId(event.target.value ? Number(event.target.value) : null)}
                value={sourcePositionId ? String(sourcePositionId) : ""}
              >
                <option value="">직급을 선택해 일괄 처리</option>
                {positionGroups.map((group) => (
                  <option key={group.id} value={String(group.id)}>{group.name} · {group.count}명</option>
                ))}
              </select>
              <div className="flex gap-2">
                <Button
                  disabled={disabled || positionMembers.length === 0 || positionMembers.some(isRepresentative)}
                  onClick={() => decidePosition("APPROVE", defaultDraft(positionMembers[0]))}
                  size="sm"
                >
                  직급 전체 빠른 승인
                </Button>
                <Button
                  disabled={disabled || positionMembers.length === 0 || !canEditApproval(positionMembers, mergeCase)}
                  onClick={() => decidePosition("REJECT")}
                  size="sm"
                  variant="secondary"
                >
                  직급 전체 거절
                </Button>
                <Button
                  disabled={disabled || positionMembers.length === 0}
                  onClick={() => openEditor({
                    members: positionMembers,
                    selector: { kind: "POSITION", positionId: sourcePositionId! },
                  })}
                  size="sm"
                  variant="secondary"
                >
                  편집 후 승인
                </Button>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between gap-4 rounded-xl bg-grayscale-50 p-4">
              <p className="type-body-8 text-grayscale-600">선택한 구성원 {selectedMembers.length}명</p>
              <div className="flex gap-2">
                <Button
                  disabled={
                    disabled ||
                    selectedMembers.length === 0 ||
                    selectedMembers.some(isRepresentative) ||
                    !sameSourcePosition(selectedMembers)
                  }
                  onClick={() => decideSelection("APPROVE", defaultDraft(selectedMembers[0]))}
                  size="sm"
                >
                  선택 빠른 승인
                </Button>
                <Button
                  disabled={
                    disabled ||
                    selectedMembers.length === 0 ||
                    !sameSourcePosition(selectedMembers) ||
                    !canEditApproval(selectedMembers, mergeCase)
                  }
                  onClick={() => openEditor({
                    members: selectedMembers,
                    selector: { kind: "MEMBERS", membershipIds: selectedMembers.map((member) => member.sourceMembershipId) },
                  })}
                  size="sm"
                  variant="secondary"
                >
                  선택 편집 후 승인
                </Button>
                <Button
                  disabled={disabled || selectedMembers.length === 0}
                  onClick={() => decideSelection("REJECT")}
                  size="sm"
                  variant="secondary"
                >
                  선택 거절
                </Button>
              </div>
            </div>

            </details>
            {editorTarget ? <CompanyMergeMemberApprovalEditor
              actions={mergeCase.actions} definitions={definitions}
              key={`${mergeCase.revision}:${editorTarget.members.map(member => member.sourceMembershipId).join(",")}`}
              members={editorMembers} onCancel={() => setEditorTarget(null)}
              onReject={() => void decideEditor("REJECT", null)}
              onSubmit={draft => void decideEditor("APPROVE", draft)}
              operation={operation} operationError={editorAttempted ? operationError : null} positions={positions}
            /> : null}
          </section>

          <div hidden={step !== 1}>
          {mergeCase.manualSettings ? (
            <ManualSettingsCard
              disabled={operation !== null || mergeCase.actions.canDecideManualSettings !== true}
              mergeCase={mergeCase}
              onDecide={onDecideManualSettings}
              operation={operation}
              onNext={() => setStep(2)}
            />
          ) : <NextBanner title="검토할 회사 정보가 없어요." description="마지막 단계에서 팀원 검토 결과를 확인해 주세요." button="마지막 단계로 이동하기" onClick={() => setStep(2)} />}

          <RepresentativeApprovalCard
            mergeCase={mergeCase}
            onApprove={onApproveRepresentatives}
            operation={operation}
          />

          </div>
          <section hidden={step !== 2} className="mx-auto mt-[137px] max-w-[540px] text-center text-[#343a40] [hidden]:hidden">
            <Image src="/icon/24dp/check_circle.svg" width={80} height={80} alt="" className="mx-auto" />
            <h2 className="mt-4 text-xl font-bold leading-7">{mergeCase.actions.canFinalize === true ? "검토가 완료되었어요. 하나로 통합할까요?" : "통합 전 검토 결과를 확인해 주세요."}</h2>
            <p className="mt-2 text-base font-medium leading-[22px] text-grayscale-600">팀원 권한 설정과 회사 정보 검토 결과가 적용돼요!</p>
            <dl className="mt-6 space-y-4 rounded-xl bg-grayscale-50 p-4 text-left">
              {[
                ["회사명", mergeCase.verifiedCompanyName],
                ["함께할 팀원", mergeCase.members.filter(member => member.decision === "APPROVED").map(member => `${member.displayName}(${member.targetRepresentative ? "대표" : targetPositionName(member, positions)})`).join(", ") || "함께할 팀원 없음"],
                ["가져올 회사 정보", manualSettingsSummary(mergeCase)],
              ].map(([label, value]) => <div className="flex items-center justify-between gap-4" key={label}><dt className="shrink-0 text-sm font-medium leading-5 text-grayscale-600">{label}</dt><dd className="text-right text-base font-semibold leading-[22px]">{value}</dd></div>)}
            </dl>
            {mergeCase.actions.canFinalize !== true ? <p className="mt-4 text-sm text-grayscale-600">대기 중인 구성원·회사 정보·대표자 승인 조건을 먼저 완료해 주세요.</p> : null}
            <button type="button" className="mt-[50px] h-12 w-full rounded-xl bg-primary-400 text-base font-semibold text-white disabled:bg-[#adcdfb]" disabled={operation !== null || mergeCase.actions.canFinalize !== true} onClick={onFinalize}>{operation === "finalize" ? "통합 중..." : "검토 결과대로 통합하기"}</button>
            <button type="button" className="mt-2 h-12 w-full text-base font-semibold text-grayscale-600 underline disabled:opacity-50" disabled={operation !== null || mergeCase.actions.canReject !== true} onClick={() => setRejectOpen(true)}>통합 요청 거절하기</button>
            {mergeCase.actions.canReject !== true ? <p className="mt-2 text-sm text-grayscale-500">현재 검토 유형이나 상태에서는 전체 요청을 거절할 수 없습니다.</p> : null}
          </section>
          {rejectOpen ? <ReferenceDialog variant="notice" icon="no" footerGap={48} panelClassName="[&>div:last-child]:gap-2" title="회사 통합 요청을 거절할까요?" onClose={() => { if (operation === null) setRejectOpen(false); }} footer={<>
            <button type="button" className="bg-[#ffebee] text-[#ee2f3f] disabled:opacity-40" disabled={operation !== null || mergeCase.actions.canReject !== true || !rejectionReason.trim()} onClick={() => onRejectCase(rejectionReason.trim())}>{operation === "reject-case" ? "거절 중..." : "거절하기"}</button>
            <button type="button" className="bg-primary-400 text-white disabled:bg-[#adcdfb]" disabled={operation !== null} onClick={() => setRejectOpen(false)}>닫기</button>
          </>}>
            <p>회사에게 거절 사유가 함께 전달돼요.<br />상대 회사는 3일 안에 이의제기를 할 수 있어요.</p>
            <label className="mt-[30px] block text-left text-base font-semibold leading-[22px] text-grayscale-700">잠시만요! 거절 사유를 알려주세요.
              <span className="relative mt-2 block"><textarea aria-label="통합 거절 사유" disabled={operation !== null} className="block h-[150px] w-full resize-none rounded-lg border border-grayscale-200 p-3 pr-10 text-base font-medium leading-[22px] outline-none placeholder:text-base placeholder:text-grayscale-500" maxLength={150} onChange={event => setRejectionReason(event.target.value)} placeholder="회사에게 전달할 거절 사유를 적어주세요." value={rejectionReason} />
                {rejectionReason ? <button type="button" aria-label="거절 사유 지우기" disabled={operation !== null} className="absolute right-3 top-3 size-5" onClick={() => setRejectionReason("")}><Image src="/icon/24dp/close_circle.svg" width={20} height={20} alt="" /></button> : null}
              </span>
            </label><p className="mt-4 text-right text-sm font-medium leading-5 text-grayscale-600">{rejectionReason.length}/150</p>
            {operationError ? <p role="alert" className="mt-3 text-left text-sm text-danger">{operationError}</p> : null}
          </ReferenceDialog> : null}
          {mergeCase.requestMessage ? <details className="mt-6 text-sm text-grayscale-600"><summary className="w-fit cursor-pointer font-semibold">기존 회사에서 남긴 메시지</summary><p className="mt-2 whitespace-pre-wrap">{mergeCase.requestMessage}</p></details> : null}
        </>
      )}
    </div>
  );
}

function ManualSettingsCard({ disabled, mergeCase, onDecide, operation, onNext }: {
  readonly disabled: boolean;
  readonly mergeCase: CompanyMergeCaseResponse;
  readonly onDecide: (decision: "TRANSFER" | "SKIP") => void;
  readonly operation: string | null;
  readonly onNext: () => void;
}) {
  const settings = mergeCase.manualSettings!;
  const [changingDecision, setChangingDecision] = useState(false);
  const decided = mergeCase.manualSettingsDecision !== "PENDING";
  const choose = (decision: "TRANSFER" | "SKIP") => { onDecide(decision); setChangingDecision(false); };
  return <section className="mt-6">
    <div className="flex h-7 items-center justify-between"><h2 className="text-lg font-semibold leading-[25px] text-grayscale-700">회사 정보 요약</h2><span className={`rounded-md px-2 py-1 text-sm font-semibold ${mergeCase.manualSettingsDecision === "TRANSFER" ? "bg-primary-50 text-primary-400" : "bg-grayscale-50 text-grayscale-700"}`}>{manualDecisionLabel(mergeCase.manualSettingsDecision)}</span></div>
    <div className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-4">
      <SettingCount label="확인업종" value={settings.userConfirmedIndustryCount} unit="개 업종 등록됨" />
      <SettingCount label="시공능력" value={settings.manualCapabilityCount} unit="건 보유 중" />
      <SettingCount label="공공인증" value={settings.manualCertificationCount} unit="건 확인완료" />
      <SettingCount label="공고선호" value={settings.hasBidNoticePreference ? "설정됨" : "없음"} />
    </div>
    <div className="mt-6 flex justify-end gap-2">
      {!decided || changingDecision ? <>
        <button type="button" className="h-12 w-[180px] rounded-xl bg-grayscale-50 text-lg font-bold leading-[25px] text-grayscale-600 disabled:opacity-50" disabled={disabled} onClick={() => choose("SKIP")}>가져오지 않기</button>
        <button type="button" className="h-12 w-[180px] rounded-xl bg-primary-400 text-lg font-bold leading-[25px] text-white disabled:bg-[#adcdfb]" disabled={disabled} onClick={() => choose("TRANSFER")}>{operation === "manual-settings" ? "반영 중..." : "인증 회사로 가져오기"}</button>
      </> : <button type="button" className="h-12 w-[180px] rounded-xl bg-grayscale-50 text-lg font-bold leading-[25px] text-grayscale-600 disabled:opacity-50" disabled={disabled} onClick={() => setChangingDecision(true)}>결정 변경하기</button>}
    </div>
    {mergeCase.actions.canDecideManualSettings !== true ? <p className="mt-3 text-sm text-grayscale-500">회사 정보 편집 권한이 있는 검토자가 결정해야 합니다.</p> : null}
    {decided ? <NextBanner title="회사 정보 검토가 끝났어요!" description="마지막 단계로 이동하여 통합을 최종 마무리해 주세요." button="마지막 단계로 이동하기" onClick={onNext} /> : null}
  </section>;
}

function RepresentativeApprovalCard({
  mergeCase,
  onApprove,
  operation,
}: {
  readonly mergeCase: CompanyMergeCaseResponse;
  readonly onApprove: () => void;
  readonly operation: string | null;
}) {
  const state = mergeCase.actions.representativeApprovalState;
  if (!state || state === "NOT_REQUIRED") return null;
  return (
    <section className="mt-8 rounded-xl border border-primary-200 bg-primary-100/40 p-6">
      <h2 className="type-heading-7 text-grayscale-800">기존 대표자 승인</h2>
      <p className="mt-2 type-body-8 text-grayscale-600">
        {state === "APPROVED"
          ? "기존 대표자가 새 공동대표 추가를 승인했습니다."
          : "새 공동대표를 추가하려면 인증 회사의 기존 대표자 한 명이 승인해야 합니다."}
      </p>
      {state === "REQUIRED" ? (
        <>
          <Button
            className="mt-5"
            disabled={operation !== null || mergeCase.actions.canApproveRepresentatives !== true}
            onClick={onApprove}
            size="sm"
          >
            {operation === "representative-approval" ? "승인 중..." : "공동대표 추가 승인"}
          </Button>
          {mergeCase.actions.canApproveRepresentatives !== true ? (
            <p className="mt-3 type-body-8 text-grayscale-500">인증 회사의 기존 대표자가 승인해야 합니다.</p>
          ) : null}
        </>
      ) : null}
    </section>
  );
}

function defaultDraft(member?: CompanyMergeMemberDecisionResponse): CompanyMergeMemberDraftRequest | null {
  if (!member || isRepresentative(member)) return null;
  return {
    representative: false,
    targetPositionId: null,
    targetPositionName: member.sourcePositionName,
    permissionPreset: "VIEWER",
    extraPermissionCodes: [],
  };
}

function isRepresentative(member: CompanyMergeMemberDecisionResponse): boolean {
  return member.sourcePositionType === "REPRESENTATIVE";
}

function sameSourcePosition(members: readonly CompanyMergeMemberDecisionResponse[]): boolean {
  return members.length > 0 && members.every((member) => member.sourcePositionId === members[0].sourcePositionId);
}

function canEditApproval(
  members: readonly CompanyMergeMemberDecisionResponse[],
  mergeCase: CompanyMergeCaseResponse,
): boolean {
  if (!members.some(isRepresentative)) return true;
  return mergeCase.actions.canAssignRepresentative === true || mergeCase.actions.canEditPosition === true;
}

function uniquePositions(members: readonly CompanyMergeMemberDecisionResponse[]) {
  const groups = new Map<number, { readonly id: number; readonly name: string; count: number }>();
  members.forEach((member) => {
    const current = groups.get(member.sourcePositionId);
    if (current) current.count += 1;
    else groups.set(member.sourcePositionId, { id: member.sourcePositionId, name: member.sourcePositionName, count: 1 });
  });
  return [...groups.values()];
}

function toggleId(current: ReadonlySet<number>, id: number, checked: boolean): ReadonlySet<number> {
  const next = new Set(current);
  if (checked) next.add(id);
  else next.delete(id);
  return next;
}

function decisionLabel(decision: string): string {
  if (decision === "APPROVED") return "승인";
  if (decision === "REJECTED") return "거절";
  return "대기";
}

function approvalSummary(member: CompanyMergeMemberDecisionResponse, positions: readonly CompanyPositionResponse[]): string {
  if (member.decision !== "APPROVED") return member.decision === "REJECTED" ? "권한 미부여" : "직급·권한 설정 필요";
  if (member.targetRepresentative) return "대표자 · 관리자";
  return `${targetPositionName(member, positions)} · ${roleLabel(member.permissionPreset)}`;
}

function targetPositionName(member: CompanyMergeMemberDecisionResponse, positions: readonly CompanyPositionResponse[]): string {
  return member.targetPositionName ?? positions.find(position => position.id === member.targetPositionId)?.name ?? "직급 미정";
}

function roleLabel(role: string | null): string {
  if (role === "ADMIN") return "관리자";
  if (role === "AGENT") return "대리인";
  return "뷰어";
}

function manualDecisionLabel(decision: string): string {
  if (decision === "TRANSFER") return "가져오기 선택됨";
  if (decision === "SKIP") return "가져오지 않기";
  if (decision === "NOT_APPLICABLE") return "검토 대상 없음";
  return "검토대기";
}

function SettingCount({ label, value, unit }: { readonly label: string; readonly value: number | string; readonly unit?: string }) {
  return <div className="rounded-xl bg-grayscale-50 p-4"><p className="text-base font-semibold leading-[22px] text-grayscale-600">{label}</p><p className="mt-5"><strong className="text-[26px] font-bold leading-9 text-[#343a40]">{value}</strong>{unit ? <span className="ml-1 text-sm font-medium text-grayscale-600">{unit}</span> : null}</p></div>;
}

function manualSettingsSummary(mergeCase: CompanyMergeCaseResponse): string {
  if (mergeCase.manualSettingsDecision === "PENDING") return "회사 정보 검토 대기";
  if (mergeCase.manualSettingsDecision !== "TRANSFER" || !mergeCase.manualSettings) return "가져올 회사정보 없음";
  const settings = mergeCase.manualSettings;
  return `업종${settings.userConfirmedIndustryCount}개, 시공능력 ${settings.manualCapabilityCount}건, 공공인증 ${settings.manualCertificationCount}건, 공고선호 ${settings.hasBidNoticePreference ? "있음" : "없음"}`;
}

function NextBanner({ title, description, button, onClick }: { readonly title: string; readonly description: string; readonly button: string; readonly onClick: () => void }) {
  return <div className="mt-[50px] flex min-h-[96px] flex-wrap items-center gap-4 rounded-2xl bg-primary-1000 p-6 text-white">
    <Image src="/icon/24dp/check_circle.svg" width={32} height={32} alt="" />
    <div><h2 className="text-lg font-bold leading-[25px]">{title}</h2><p className="text-base font-medium leading-[22px] text-grayscale-500">{description}</p></div>
    <button type="button" className="ml-auto flex h-12 items-center gap-1 rounded-xl bg-primary-400 px-[18px] text-base font-semibold leading-[22px]" onClick={onClick}>{button}<StrokeRightArrowIcon className="size-5" /></button>
  </div>;
}

function StatePanel({ label }: { readonly label: string }) {
  return <div className="mt-8 rounded-xl bg-grayscale-50 px-6 py-12 text-center type-body-8 text-grayscale-600">{label}</div>;
}
