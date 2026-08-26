"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { TextInput } from "@/components/ui/input";
import type {
  CompanyMergeActionAvailabilityResponse,
  CompanyMergeMemberDecisionResponse,
  CompanyMergeMemberDraftRequest,
} from "@/data/company-merge/api-types";
import type {
  CompanyPermissionDefinitionResponse,
  CompanyPermissionPreset,
  CompanyPositionResponse,
} from "@/data/company-team/api-types";

import { CompanyPermissionSelector } from "@/features/team-preview/company-permission-selector";

type PositionSelection =
  | { readonly kind: "EXISTING"; readonly positionId: number }
  | { readonly kind: "NEW"; readonly name: string };

export function CompanyMergeMemberApprovalEditor({
  actions,
  definitions,
  members,
  onCancel,
  onSubmit,
  operation,
  positions,
}: {
  readonly actions: CompanyMergeActionAvailabilityResponse;
  readonly definitions: CompanyPermissionDefinitionResponse;
  readonly members: readonly CompanyMergeMemberDecisionResponse[];
  readonly onCancel: () => void;
  readonly onSubmit: (draft: CompanyMergeMemberDraftRequest) => void;
  readonly operation: string | null;
  readonly positions: readonly CompanyPositionResponse[];
}) {
  const source = members[0];
  const sourceRepresentative = source?.sourcePositionType === "REPRESENTATIVE";
  const customPositions = positions.filter((position) => position.type === "CUSTOM" && !position.system);
  const positionEditable = actions.canEditPosition === true;
  const permissionEditable = actions.canManagePermissions === true;
  const [representative, setRepresentative] = useState<boolean | null>(() => initialRepresentative(source));
  const [position, setPosition] = useState<PositionSelection>(() => initialPosition(source, customPositions, positionEditable));
  const [preset, setPreset] = useState<CompanyPermissionPreset>(() => (
    permissionEditable && source?.decision === "APPROVED" ? source.permissionPreset ?? "VIEWER" : "VIEWER"
  ));
  const [extraPermissionCodes, setExtraPermissionCodes] = useState<ReadonlySet<string>>(() => new Set(
    permissionEditable && source?.decision === "APPROVED" ? source.extraPermissions : [],
  ));
  const [validationError, setValidationError] = useState<string | null>(null);
  const disabled = operation !== null || actions.canReview !== true;

  function submit() {
    if (representative === null) {
      setValidationError("대표자로 유지할지 일반 구성원으로 변경할지 선택해 주세요.");
      return;
    }
    if (representative && actions.canAssignRepresentative !== true) {
      setValidationError("대표자를 지정할 권한이 없습니다.");
      return;
    }
    if (!representative && position.kind === "NEW" && !position.name.trim()) {
      setValidationError("승인할 직급을 입력해 주세요.");
      return;
    }
    onSubmit(representative
      ? {
          representative: true,
          targetPositionId: null,
          targetPositionName: null,
          permissionPreset: "ADMIN",
          extraPermissionCodes: [],
        }
      : {
          representative: false,
          targetPositionId: position.kind === "EXISTING" ? position.positionId : null,
          targetPositionName: position.kind === "NEW" ? position.name.trim() : null,
          permissionPreset: preset,
          extraPermissionCodes: [...extraPermissionCodes],
        });
  }

  if (!source) return null;

  return (
    <section className="mt-6 rounded-xl border border-primary-200 bg-primary-100/40 p-6">
      <div className="flex items-start justify-between gap-6">
        <div>
          <h3 className="type-heading-7 text-grayscale-900">승인 내용 편집</h3>
          <p className="mt-2 type-body-8 text-grayscale-600">
            {members.length === 1
              ? `${source.displayName}님의 최종 직급과 권한을 정합니다.`
              : `${source.sourcePositionName} 직급 ${members.length}명에게 같은 승인 내용을 적용합니다.`}
          </p>
        </div>
        <Button disabled={disabled} onClick={onCancel} size="sm" variant="secondary">닫기</Button>
      </div>

      {sourceRepresentative ? (
        <fieldset className="mt-6">
          <legend className="type-body-7 text-grayscale-700">최종 소속 형태</legend>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <ChoiceButton
              disabled={disabled || actions.canAssignRepresentative !== true}
              label="대표자로 승인"
              onClick={() => {
                setRepresentative(true);
                setValidationError(null);
              }}
              selected={representative === true}
            />
            <ChoiceButton
              disabled={disabled || !positionEditable}
              label="일반 구성원으로 변경"
              onClick={() => {
                setRepresentative(false);
                setValidationError(null);
              }}
              selected={representative === false}
            />
          </div>
          {actions.canAssignRepresentative !== true && !positionEditable ? (
            <p className="mt-3 type-body-8 text-grayscale-500">대표자 지정 또는 직급 편집 권한이 있는 검토자가 처리해야 합니다.</p>
          ) : null}
        </fieldset>
      ) : null}

      {representative === true ? (
        <div className="mt-6 rounded-lg bg-white px-4 py-3 type-body-8 text-primary-700">
          대표자 직급과 관리자 전체 권한이 자동으로 적용됩니다.
        </div>
      ) : representative === false ? (
        <>
          <fieldset className="mt-6">
            <legend className="type-body-7 text-grayscale-700">최종 직급</legend>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <ChoiceButton
                disabled={disabled || !positionEditable}
                label="기존 직급"
                onClick={() => {
                  if (customPositions[0]) setPosition({ kind: "EXISTING", positionId: customPositions[0].id });
                  setValidationError(null);
                }}
                selected={position.kind === "EXISTING"}
              />
              <ChoiceButton
                disabled={disabled || !positionEditable}
                label="새 직급 이름"
                onClick={() => {
                  setPosition({ kind: "NEW", name: source.sourcePositionName });
                  setValidationError(null);
                }}
                selected={position.kind === "NEW"}
              />
            </div>
            {position.kind === "EXISTING" ? (
              <select
                className="mt-3 h-12 w-full rounded-lg border border-grayscale-200 bg-white px-3 type-body-3 text-grayscale-700"
                disabled={disabled || !positionEditable}
                onChange={(event) => setPosition({ kind: "EXISTING", positionId: Number(event.target.value) })}
                value={String(position.positionId)}
              >
                {customPositions.map((target) => <option key={target.id} value={String(target.id)}>{target.name}</option>)}
              </select>
            ) : (
              <TextInput
                className="mt-3 w-full"
                disabled={disabled || !positionEditable}
                maxLength={30}
                onValueChange={(name) => setPosition({ kind: "NEW", name })}
                value={position.name}
              />
            )}
          </fieldset>

          <div className="mt-8 border-t border-primary-200 pt-8">
            <CompanyPermissionSelector
              canManagePermissions={actions.canManagePermissions === true}
              definitions={definitions}
              disabled={disabled}
              extraPermissionCodes={extraPermissionCodes}
              onSelectionChange={(nextPreset, extras) => {
                setPreset(nextPreset);
                setExtraPermissionCodes(extras);
                setValidationError(null);
              }}
              preset={preset}
              readOnlyMessage="권한 관리 권한이 없어 뷰어 기본 권한만 적용할 수 있어요."
            />
          </div>
        </>
      ) : null}

      {validationError ? <p className="mt-4 type-body-8 text-danger" role="alert">{validationError}</p> : null}
      <div className="mt-6 flex justify-end">
        <Button disabled={disabled} onClick={submit} size="lg">
          {operation === "member-decision" ? "승인 중..." : "이 내용으로 승인"}
        </Button>
      </div>
    </section>
  );
}

function initialPosition(
  member: CompanyMergeMemberDecisionResponse | undefined,
  positions: readonly CompanyPositionResponse[],
  positionEditable: boolean,
): PositionSelection {
  if (!positionEditable) return { kind: "NEW", name: member?.sourcePositionName ?? "" };
  if (member?.targetPositionId) return { kind: "EXISTING", positionId: member.targetPositionId };
  const matching = positions.find((position) => position.name === member?.sourcePositionName);
  if (matching) return { kind: "EXISTING", positionId: matching.id };
  return { kind: "NEW", name: member?.targetPositionName ?? member?.sourcePositionName ?? "" };
}

function initialRepresentative(member: CompanyMergeMemberDecisionResponse | undefined): boolean | null {
  if (member?.sourcePositionType !== "REPRESENTATIVE") return false;
  return member.decision === "APPROVED" ? member.targetRepresentative : null;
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
      className={`h-12 rounded-lg border type-body-6 ${selected ? "border-primary bg-white text-primary-700" : "border-grayscale-200 bg-white text-grayscale-600"}`}
      disabled={disabled}
      onClick={onClick}
      type="button"
    >
      {label}
    </button>
  );
}
