"use client";

import { useState } from "react";
import { DownArrowIcon } from "@/components/icons";
import Image from "@/components/ui/figma-image";
import { TextInput } from "@/components/ui/input";
import { ReferenceDialog } from "@/components/ui/reference-dialog";
import type { CompanyMergeActionAvailabilityResponse, CompanyMergeMemberDecisionResponse, CompanyMergeMemberDraftRequest } from "@/data/company-merge/api-types";
import type { CompanyPermissionDefinitionResponse, CompanyPermissionPreset, CompanyPositionResponse } from "@/data/company-team/api-types";
import { CompanyPermissionSelector } from "@/features/team-preview/company-permission-selector";

type PositionSelection = { readonly kind: "UNSELECTED" } | { readonly kind: "EXISTING"; readonly positionId: number } | { readonly kind: "NEW"; readonly name: string };

export function CompanyMergeMemberApprovalEditor({
  actions, definitions, members, onCancel, onReject, onSubmit, operation, operationError, positions,
}: {
  readonly actions: CompanyMergeActionAvailabilityResponse;
  readonly definitions: CompanyPermissionDefinitionResponse;
  readonly members: readonly CompanyMergeMemberDecisionResponse[];
  readonly onCancel: () => void;
  readonly onReject: () => void;
  readonly onSubmit: (draft: CompanyMergeMemberDraftRequest) => void;
  readonly operation: string | null;
  readonly operationError?: string | null;
  readonly positions: readonly CompanyPositionResponse[];
}) {
  const source = members[0];
  const sourceRepresentative = source?.sourcePositionType === "REPRESENTATIVE";
  const customPositions = positions.filter((position) => position.type === "CUSTOM" && !position.system);
  const positionEditable = actions.canEditPosition === true;
  const permissionEditable = actions.canManagePermissions === true;
  const [representative, setRepresentative] = useState<boolean | null>(() => initialRepresentative(source));
  const [position, setPosition] = useState<PositionSelection>(() => initialPosition(source, customPositions, positionEditable));
  const [preset, setPreset] = useState<CompanyPermissionPreset>(() => permissionEditable && source?.decision === "APPROVED" ? source.permissionPreset ?? "VIEWER" : "VIEWER");
  const [extraPermissionCodes, setExtraPermissionCodes] = useState<ReadonlySet<string>>(() => new Set(permissionEditable && source?.decision === "APPROVED" ? source.extraPermissions : []));
  const [validationError, setValidationError] = useState<string | null>(null);
  const disabled = operation !== null || actions.canReview !== true;
  const choosingPosition = representative === false && position.kind === "UNSELECTED";

  function submit() {
    if (disabled) return;
    if (representative === null) { setValidationError("대표자로 유지할지 일반 구성원으로 변경할지 선택해 주세요."); return; }
    if (representative && actions.canAssignRepresentative !== true) { setValidationError("대표자를 지정할 권한이 없습니다."); return; }
    if (!representative && position.kind === "UNSELECTED") { setValidationError("합류할 팀원의 직급을 선택해 주세요."); return; }
    if (!representative && position.kind === "NEW" && !position.name.trim()) { setValidationError("승인할 직급을 입력해 주세요."); return; }
    onSubmit(representative
      ? { representative: true, targetPositionId: null, targetPositionName: null, permissionPreset: "ADMIN", extraPermissionCodes: [] }
      : { representative: false, targetPositionId: position.kind === "EXISTING" ? position.positionId : null, targetPositionName: position.kind === "NEW" ? position.name.trim() : null, permissionPreset: preset, extraPermissionCodes: [...extraPermissionCodes] });
  }
  if (!source) return null;
  return (
    <ReferenceDialog
      title={members.length === 1 ? `${source.displayName} 님의\n권한을 설정해 주세요!` : `${source.sourcePositionName} ${members.length}명의\n권한을 설정해 주세요!`}
      variant="form" wide titleClassName="text-[#343a40]!" panelClassName="[--grayscale-800:#495057]" onClose={() => { if (operation === null) onCancel(); }}
      footer={<>
        <button type="button" className="bg-[#ffebee] text-[#e65555] disabled:opacity-40" disabled={disabled || choosingPosition} onClick={onReject}>거절하기</button>
        <button type="button" className="bg-primary-400 text-white disabled:opacity-40" disabled={disabled || choosingPosition || representative === null || (representative && actions.canAssignRepresentative !== true) || (!representative && position.kind === "NEW" && !position.name.trim())} onClick={submit}>{operation === "member-decision" ? "승인 중..." : "승인하기"}</button>
      </>}
    >
      <div className="h-[634px] overflow-y-auto [scrollbar-width:none]">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-4 rounded-2xl bg-grayscale-50 p-4">
          {[
            ["이름", members.length === 1 ? source.displayName : `${source.displayName} 외 ${members.length - 1}명`],
            ["Google확인 이메일", members.length === 1 && actions.canReview === true && source.googleVerifiedEmail?.trim() ? source.googleVerifiedEmail : "제공되지 않음"],
            ["신청유형", sourceRepresentative ? "대표자" : "팀원"],
            ["신청직급", sourceRepresentative ? "대표자 자동 적용" : source.sourcePositionName],
          ].map(([label, value]) => <div key={label}><dt className="text-sm font-medium leading-5 text-grayscale-600">{label}</dt><dd className="mt-1 wrap-anywhere text-base font-semibold leading-[22px] text-[#343a40]">{value}</dd></div>)}
        </dl>
        <fieldset className="mt-6">
          <legend className="text-base font-medium leading-[22px]">대표자 여부</legend>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <ChoiceButton disabled={disabled || (sourceRepresentative && !positionEditable)} label="팀원" selected={representative === false} onClick={() => { setRepresentative(false); setValidationError(null); }} />
            <ChoiceButton disabled={disabled || actions.canAssignRepresentative !== true} label="대표자" selected={representative === true} onClick={() => { setRepresentative(true); setValidationError(null); }} />
          </div>
          {representative === null ? <p className="mt-2 text-sm text-grayscale-600">기존 대표자의 최종 소속 형태를 선택해 주세요.</p> : null}
        </fieldset>
        {representative === true ? <p className="mt-2 flex min-h-[68px] items-center gap-1 rounded-xl bg-[#f8f9fa] p-4 text-sm font-semibold leading-5">
          <Image src="/icon/24dp/important.svg" width={20} height={20} alt="" />대표자는 대표자 직급과 관리자 전체 권한이 자동으로 적용돼요.
        </p> : null}
        {representative === false ? <fieldset className="mt-4">
          <legend className="text-base font-medium leading-[22px]">부여할 직급</legend>
          <div className="relative mt-2">
            <select aria-label="통합 팀원 직급" className={`h-12 w-full appearance-none rounded-lg border border-grayscale-200 bg-white pl-[9px] pr-9 text-base font-medium leading-[22px] disabled:bg-grayscale-50 ${position.kind === "UNSELECTED" ? "text-grayscale-500" : "text-grayscale-800"}`} disabled={disabled || !positionEditable} onChange={(event) => { setPosition(!event.target.value ? { kind: "UNSELECTED" } : event.target.value === "new" ? { kind: "NEW", name: sourceRepresentative ? "" : source.sourcePositionName } : { kind: "EXISTING", positionId: Number(event.target.value) }); setValidationError(null); }} value={position.kind === "EXISTING" ? String(position.positionId) : position.kind === "NEW" ? "new" : ""}>
              <option value="" disabled>함께할 팀원의 직급을 선택해 주세요.</option>
              {customPositions.map((target) => <option key={target.id} value={String(target.id)}>{target.name}</option>)}
              <option value="new">{positionEditable ? "+ 직접 추가하기" : "새 직급 이름으로 적용"}</option>
            </select>
            <DownArrowIcon aria-hidden className="pointer-events-none absolute right-[10px] top-1/2 size-4 -translate-y-1/2 text-grayscale-600" />
          </div>
          {position.kind === "NEW" ? <TextInput className="mt-2 w-full" aria-label="새 직급 이름" clearable={false} disabled={disabled || !positionEditable} maxLength={30} onValueChange={(name) => setPosition({ kind: "NEW", name })} value={position.name} /> : null}
          {!positionEditable ? <p className="mt-2 text-sm text-grayscale-600">직급 편집 권한이 없어 기존 직급 이름을 그대로 적용해요.</p> : null}
        </fieldset> : null}
        <div className="mt-6 border-t border-grayscale-200 pt-6">
          <CompanyPermissionSelector canManagePermissions={representative === true || permissionEditable} definitions={definitions} disabled={disabled || representative !== false} extraPermissionCodes={representative === true ? new Set() : extraPermissionCodes} onSelectionChange={(nextPreset, extras) => { setPreset(nextPreset); setExtraPermissionCodes(extras); setValidationError(null); }} preset={representative === true ? "ADMIN" : preset} allSelectedSummary="모든 권한을 선택했어요!" readOnlyMessage="권한 관리 권한이 없어 뷰어 기본 권한만 적용할 수 있어요." />
        </div>
        {validationError ? <p className="mt-4 text-sm text-danger" role="alert">{validationError}</p> : null}
        {operationError ? <p className="mt-4 text-sm text-danger" role="alert">{operationError}</p> : null}
      </div>
    </ReferenceDialog>
  );
}
function initialPosition(member: CompanyMergeMemberDecisionResponse | undefined, positions: readonly CompanyPositionResponse[], positionEditable: boolean): PositionSelection {
  if (!positionEditable) return { kind: "NEW", name: member?.sourcePositionName ?? "" };
  if (member?.targetPositionId) return { kind: "EXISTING", positionId: member.targetPositionId };
  if (member?.decision === "APPROVED" && member.targetRepresentative === false && member.targetPositionName) return { kind: "NEW", name: member.targetPositionName };
  if (member?.sourcePositionType === "REPRESENTATIVE") return { kind: "UNSELECTED" };
  const matching = positions.find((position) => position.name === member?.sourcePositionName);
  if (matching) return { kind: "EXISTING", positionId: matching.id };
  return { kind: "NEW", name: member?.targetPositionName ?? member?.sourcePositionName ?? "" };
}
function initialRepresentative(member: CompanyMergeMemberDecisionResponse | undefined): boolean | null {
  if (member?.decision === "APPROVED" && member.targetRepresentative !== null) return member.targetRepresentative;
  if (member?.sourcePositionType !== "REPRESENTATIVE") return false;
  return null;
}
function ChoiceButton({ disabled, label, onClick, selected }: { readonly disabled: boolean; readonly label: string; readonly onClick: () => void; readonly selected: boolean }) {
  return <button aria-pressed={selected} className={`h-12 rounded-xl border bg-white text-base font-semibold leading-[22px] disabled:opacity-50 ${selected ? "border-primary-400 text-primary-400" : "border-grayscale-200 text-grayscale-800"}`} disabled={disabled} onClick={onClick} type="button">{label}</button>;
}
