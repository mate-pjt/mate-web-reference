"use client";

import { useMemo, useState } from "react";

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
  ) => void;
  readonly onDecideMembers: (
    selector: MemberSelector,
    decision: "APPROVE" | "REJECT",
    draft: CompanyMergeMemberDraftRequest | null,
  ) => void;
  readonly onFinalize: () => void;
  readonly onRejectCase: (reason: string) => void;
  readonly operation: string | null;
  readonly positions: readonly CompanyPositionResponse[];
}) {
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<number>>(new Set());
  const [sourcePositionId, setSourcePositionId] = useState<number | null>(null);
  const [editorTarget, setEditorTarget] = useState<EditorTarget | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const pendingMembers = mergeCase.members.filter((member) => member.decision === "PENDING");
  const selectedMembers = mergeCase.members.filter((member) => selectedIds.has(member.sourceMembershipId));
  const positionGroups = useMemo(() => uniquePositions(mergeCase.members), [mergeCase.members]);
  const positionMembers = mergeCase.members.filter((member) => member.sourcePositionId === sourcePositionId);
  const reviewOpen = mergeCase.status === "REVIEW_PENDING" && isCompanyMergeReviewOpen(mergeCase);
  const disabled = operation !== null || mergeCase.actions.canReview !== true || !reviewOpen;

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
      <CaseHeading mergeCase={mergeCase} />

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
          {mergeCase.requestMessage ? (
            <section className="mt-8 rounded-xl bg-grayscale-50 p-5">
              <p className="type-caption-3 text-grayscale-500">기존 회사에서 남긴 메시지</p>
              <p className="mt-2 whitespace-pre-wrap type-body-7 text-grayscale-700">{mergeCase.requestMessage}</p>
            </section>
          ) : null}

          <section className="mt-8">
            <div className="flex items-end justify-between gap-6">
              <div>
                <h2 className="type-heading-7 text-grayscale-900">기존 구성원 검토</h2>
                <p className="mt-2 type-body-8 text-grayscale-600">모든 구성원을 승인하거나 거절해야 최종 합칠 수 있습니다.</p>
              </div>
              <span className="type-body-8 text-grayscale-500">대기 {pendingMembers.length}명</span>
            </div>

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
                  onClick={() => setEditorTarget({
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

            <div className="mt-4 overflow-x-auto rounded-xl border border-grayscale-200">
              <table className="w-full min-w-[920px] text-left">
                <thead className="bg-grayscale-50 type-body-7 text-grayscale-500">
                  <tr>
                    <th className="w-14 px-4 py-4">선택</th>
                    <th className="px-4 py-4">이름</th>
                    <th className="px-4 py-4">기존 직급</th>
                    <th className="px-4 py-4">검토 상태</th>
                    <th className="px-4 py-4">승인 내용</th>
                    <th className="px-4 py-4">작업</th>
                  </tr>
                </thead>
                <tbody className="type-body-8 text-grayscale-700">
                  {mergeCase.members.map((member) => {
                    return (
                      <tr key={member.sourceMembershipId}>
                        <td className="border-t border-grayscale-100 px-4 py-4">
                          <CheckboxSquare
                            ariaLabel={`${member.displayName} 선택`}
                            checked={selectedIds.has(member.sourceMembershipId)}
                            disabled={disabled}
                            onCheckedChange={(checked) => setSelectedIds((current) => toggleId(current, member.sourceMembershipId, checked))}
                          />
                        </td>
                        <td className="border-t border-grayscale-100 px-4 py-4 type-body-6 text-grayscale-800">{member.displayName}</td>
                        <td className="border-t border-grayscale-100 px-4 py-4">
                          {member.sourcePositionName}
                          {isRepresentative(member) ? <span className="ml-2 rounded-full bg-primary-100 px-2 py-1 type-caption-2 text-primary-700">대표자</span> : null}
                        </td>
                        <td className="border-t border-grayscale-100 px-4 py-4">{decisionLabel(member.decision)}</td>
                        <td className="border-t border-grayscale-100 px-4 py-4">{approvalSummary(member)}</td>
                        <td className="border-t border-grayscale-100 px-4 py-4">
                          <div className="flex flex-wrap gap-2">
                            <Button
                              disabled={disabled || isRepresentative(member)}
                              onClick={() => onDecideMember(member.sourceMembershipId, "APPROVE", defaultDraft(member))}
                              size="sm"
                            >
                              {isRepresentative(member) ? "편집 필요" : "빠른 승인"}
                            </Button>
                            <Button
                              disabled={disabled || !canEditApproval([member], mergeCase)}
                              onClick={() => setEditorTarget({
                                members: [member],
                                selector: { kind: "MEMBERS", membershipIds: [member.sourceMembershipId] },
                              })}
                              size="sm"
                              variant="secondary"
                            >
                              편집 후 승인
                            </Button>
                            <Button
                              disabled={disabled}
                              onClick={() => onDecideMember(member.sourceMembershipId, "REJECT", null)}
                              size="sm"
                              variant="secondary"
                            >
                              거절
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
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
                  onClick={() => setEditorTarget({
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

            {editorTarget ? (
              <CompanyMergeMemberApprovalEditor
                actions={mergeCase.actions}
                definitions={definitions}
                key={`${mergeCase.revision}:${editorTarget.members.map((member) => member.sourceMembershipId).join(",")}`}
                members={editorTarget.members}
                onCancel={() => setEditorTarget(null)}
                onSubmit={(draft) => {
                  onDecideMembers(editorTarget.selector, "APPROVE", draft);
                  setEditorTarget(null);
                }}
                operation={operation}
                positions={positions}
              />
            ) : null}
          </section>

          {mergeCase.manualSettings ? (
            <ManualSettingsCard
              disabled={operation !== null || mergeCase.actions.canDecideManualSettings !== true}
              mergeCase={mergeCase}
              onDecide={onDecideManualSettings}
              operation={operation}
            />
          ) : null}

          <RepresentativeApprovalCard
            mergeCase={mergeCase}
            onApprove={onApproveRepresentatives}
            operation={operation}
          />

          <section className="mt-8 grid grid-cols-[minmax(0,1fr)_320px] gap-6">
            <div className="rounded-xl border border-grayscale-200 p-6">
              <h2 className="type-heading-7 text-grayscale-900">최종 합치기</h2>
              <p className="mt-2 type-body-8 text-grayscale-600">구성원, 수동 설정과 대표자 승인 조건을 모두 확인한 뒤 한 번에 반영합니다.</p>
              <Button
                className="mt-6"
                disabled={operation !== null || mergeCase.actions.canFinalize !== true}
                onClick={onFinalize}
                size="lg"
              >
                {operation === "finalize" ? "합치는 중..." : "검토 결과대로 최종 합치기"}
              </Button>
              {mergeCase.actions.canFinalize !== true ? (
                <p className="mt-3 type-body-8 text-grayscale-500">대기 중인 구성원·수동 설정·대표자 승인 조건을 먼저 완료해 주세요.</p>
              ) : null}
            </div>
            <div className="rounded-xl border border-grayscale-200 p-6">
              <h2 className="type-heading-7 text-grayscale-900">전체 요청 거절</h2>
              <textarea
                className="mt-4 min-h-28 w-full resize-y rounded-lg border border-grayscale-200 p-3 type-body-8 text-grayscale-700 outline-none focus:border-primary"
                disabled={operation !== null || mergeCase.actions.canReject !== true}
                maxLength={500}
                onChange={(event) => setRejectionReason(event.target.value)}
                placeholder="기존 회사에 전달할 거절 사유"
                value={rejectionReason}
              />
              <p className="mt-1 text-right type-caption-3 text-grayscale-500">{rejectionReason.length}/500</p>
              <Button
                className="mt-3 w-full"
                disabled={operation !== null || mergeCase.actions.canReject !== true || !rejectionReason.trim()}
                onClick={() => onRejectCase(rejectionReason.trim())}
                variant="danger"
              >
                {operation === "reject-case" ? "거절 중..." : "회사 합치기 거절"}
              </Button>
              {mergeCase.actions.canReject !== true ? (
                <p className="mt-3 type-body-8 text-grayscale-500">현재 검토 유형이나 상태에서는 전체 요청을 거절할 수 없습니다.</p>
              ) : null}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function ManualSettingsCard({
  disabled,
  mergeCase,
  onDecide,
  operation,
}: {
  readonly disabled: boolean;
  readonly mergeCase: CompanyMergeCaseResponse;
  readonly onDecide: (decision: "TRANSFER" | "SKIP") => void;
  readonly operation: string | null;
}) {
  const settings = mergeCase.manualSettings!;
  return (
    <section className="mt-8 rounded-xl border border-grayscale-200 p-6">
      <h2 className="type-heading-7 text-grayscale-900">직접 설정한 회사 정보</h2>
      <div className="mt-5 grid grid-cols-4 gap-3">
        <SettingCount label="확인 업종" value={settings.userConfirmedIndustryCount} />
        <SettingCount label="시공능력" value={settings.manualCapabilityCount} />
        <SettingCount label="공공 인증" value={settings.manualCertificationCount} />
        <SettingCount label="공고 선호" value={settings.hasBidNoticePreference ? "있음" : "없음"} />
      </div>
      <p className="mt-4 type-body-8 text-grayscale-600">현재 결정: {manualDecisionLabel(mergeCase.manualSettingsDecision)}</p>
      <div className="mt-5 flex gap-3">
        <Button disabled={disabled} onClick={() => onDecide("TRANSFER")} size="sm">
          {operation === "manual-settings" ? "반영 중..." : "인증 회사로 가져오기"}
        </Button>
        <Button disabled={disabled} onClick={() => onDecide("SKIP")} size="sm" variant="secondary">가져오지 않기</Button>
      </div>
      {mergeCase.actions.canDecideManualSettings !== true ? (
        <p className="mt-3 type-body-8 text-grayscale-500">회사 정보 편집 권한이 있는 검토자가 결정해야 합니다.</p>
      ) : null}
    </section>
  );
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
      <h2 className="type-heading-7 text-grayscale-900">기존 대표자 승인</h2>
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

function approvalSummary(member: CompanyMergeMemberDecisionResponse): string {
  if (member.decision !== "APPROVED") return member.decision === "REJECTED" ? "소속 없음" : "아직 정하지 않음";
  if (member.targetRepresentative) return "대표자 · 관리자";
  return `${member.targetPositionName ?? "직급 미정"} · ${roleLabel(member.permissionPreset)}`;
}

function roleLabel(role: string | null): string {
  if (role === "ADMIN") return "관리자";
  if (role === "AGENT") return "대리인";
  return "뷰어";
}

function manualDecisionLabel(decision: string): string {
  if (decision === "TRANSFER") return "가져오기";
  if (decision === "SKIP") return "가져오지 않기";
  if (decision === "NOT_APPLICABLE") return "검토 대상 없음";
  return "결정 대기";
}

function SettingCount({ label, value }: { readonly label: string; readonly value: number | string }) {
  return (
    <div className="rounded-lg bg-grayscale-50 px-4 py-4">
      <p className="type-caption-3 text-grayscale-500">{label}</p>
      <p className="mt-1 type-heading-7 text-grayscale-800">{value}</p>
    </div>
  );
}

function StatePanel({ label }: { readonly label: string }) {
  return <div className="mt-8 rounded-xl bg-grayscale-50 px-6 py-12 text-center type-body-8 text-grayscale-600">{label}</div>;
}
