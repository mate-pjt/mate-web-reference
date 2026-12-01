"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import type {
  CompanyMergeCaseResponse,
  CompanyMergeMemberDecisionResponse,
  CompanyMergeMemberDraftRequest,
} from "@/data/company-merge/api-types";
import type {
  CompanyPermissionDefinitionResponse,
  CompanyPositionResponse,
} from "@/data/company-team/api-types";

import { CompanyMergeReview } from "./company-merge-review";

/** 검토 건·직급·권한 정의를 받아 로컬 mock 상태로 조작하는 미리보기 JSX를 반환합니다. */
export function CompanyMergePreview({
  mergeCase,
  positions,
  definitions,
}: {
  readonly mergeCase: CompanyMergeCaseResponse;
  readonly positions: readonly CompanyPositionResponse[];
  readonly definitions: CompanyPermissionDefinitionResponse;
}) {
  const [currentCase, setCurrentCase] = useState(mergeCase);
  const [resetKey, setResetKey] = useState(0);

  // 로컬 mock 화면 상태만 변경하며 실제 백엔드 합치기 정책을 구현하지 않습니다.
  /** 현재 검토 건을 다음 검토 건으로 바꾸는 함수를 받아 로컬 상태를 갱신하며 반환값은 없습니다. */
  function updatePreview(change: (current: CompanyMergeCaseResponse) => CompanyMergeCaseResponse) {
    setCurrentCase((current) => {
      if (current.status !== "REVIEW_PENDING" || !current.reviewRequested) return current;
      const next = change(current);
      const open = next.status === "REVIEW_PENDING";
      return {
        ...next,
        revision: current.revision + 1,
        actions: {
          ...next.actions,
          canReview: open && next.actions.canReview === true,
          canReject: open && next.actions.canReject === true,
          canDecideManualSettings: open && next.actions.canDecideManualSettings === true,
          canFinalize: open && next.actions.canReview === true &&
            next.members.every((member) => member.decision !== "PENDING") &&
            next.manualSettingsDecision !== "PENDING" &&
            next.actions.representativeApprovalState !== "REQUIRED",
        },
      };
    });
  }

  /** 로컬 검토가 가능한 경우에만 변경하고 성공 여부를 반환합니다. */
  function decideMembers(
    matches: (member: CompanyMergeMemberDecisionResponse) => boolean,
    decision: "APPROVE" | "REJECT",
    draft: CompanyMergeMemberDraftRequest | null,
  ) {
    if (currentCase.status !== "REVIEW_PENDING" || !currentCase.reviewRequested
      || currentCase.actions.canReview !== true || (decision === "APPROVE" && !draft)) return false;
    updatePreview((current) => {
      if (current.actions.canReview !== true || (decision === "APPROVE" && !draft)) return current;
      return {
        ...current,
        members: current.members.map((member) => {
          if (!matches(member)) return member;
          if (decision === "REJECT" || !draft) return {
            ...member,
            decision: "REJECTED",
            targetRepresentative: null,
            targetPositionId: null,
            targetPositionName: null,
            permissionPreset: null,
            extraPermissions: [],
          };
          const position = positions.find((item) => item.id === draft.targetPositionId);
          return {
            ...member,
            decision: "APPROVED",
            targetRepresentative: draft.representative,
            targetPositionId: draft.targetPositionId,
            targetPositionName: position?.name ?? draft.targetPositionName,
            permissionPreset: draft.permissionPreset,
            extraPermissions: [...draft.extraPermissionCodes],
          };
        }),
      };
    });
    return true;
  }

  return (
    <div>
      <div className="mb-6 flex items-center justify-between gap-4 rounded-lg bg-grayscale-50 px-4 py-3">
        <p className="type-caption-3 text-grayscale-600">디자인 미리보기 · 가상 데이터, 실제 회사에는 반영되지 않습니다</p>
        <Button onClick={() => {
          setCurrentCase(mergeCase);
          setResetKey((key) => key + 1);
        }} size="sm" variant="secondary">초기화</Button>
      </div>
      <CompanyMergeReview
        key={resetKey}
        definitions={definitions}
        mergeCase={currentCase}
        positions={positions}
        operation={null}
        onDecideMember={async (id, decision, draft) => decideMembers((member) => member.sourceMembershipId === id, decision, draft)}
        onDecideMembers={async (selector, decision, draft) => decideMembers(
          (member) => selector.kind === "POSITION"
            ? member.sourcePositionId === selector.positionId
            : selector.membershipIds.includes(member.sourceMembershipId),
          decision,
          draft,
        )}
        onDecideManualSettings={(decision) => updatePreview((current) => current.actions.canDecideManualSettings === true
          ? { ...current, manualSettingsDecision: decision }
          : current)}
        onApproveRepresentatives={() => updatePreview((current) => current.actions.canApproveRepresentatives === true
          ? { ...current, actions: { ...current.actions, representativeApprovalState: "APPROVED" } }
          : current)}
        onFinalize={() => {
          const finalizedAt = new Date().toISOString();
          updatePreview((current) => current.actions.canFinalize === true ? {
            ...current,
            status: "FINALIZED",
            finalizedAt,
            finalizedMemberCount: current.members.filter((member) => member.decision === "APPROVED").length,
          } : current);
        }}
        onRejectCase={(reason) => {
          const rejectedAt = new Date().toISOString();
          updatePreview((current) => current.actions.canReject === true && reason.trim()
            ? { ...current, status: "REJECTED", rejectedAt }
            : current);
        }}
      />
    </div>
  );
}
