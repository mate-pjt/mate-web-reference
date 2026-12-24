"use client";
import { useId } from "react";
import { DownArrowIcon } from "@/components/icons";
import Image from "@/components/ui/figma-image";
import { ReferenceDialog } from "@/components/ui/reference-dialog";
import type { CompanyInvitationCapabilities } from "@/data/company-invitations/api-types";
import { buildCreateCompanyInvitationRequest, type CompanyInvitationDraft } from "@/data/company-invitations/form-state";
import type { CompanyPermissionDefinitionResponse, CompanyPositionResponse } from "@/data/company-team/api-types";
import { CompanyPermissionSelector } from "./company-permission-selector";
import { teamRoleChoiceClass } from "./team-permission-presentation";

const fieldClass = "mt-2 h-12 w-full rounded-lg border border-grayscale-200 bg-white px-3 text-base font-medium leading-[22px] outline-none placeholder:text-grayscale-500 focus:border-primary-400 disabled:bg-grayscale-50 disabled:text-grayscale-500";
export function TeamInvitationModal({ capabilities, definitions, draft, error, expired, mode, onChange, onClose, onSubmit, pending, positions, registeredAccount }: {
  readonly capabilities: CompanyInvitationCapabilities; readonly definitions: CompanyPermissionDefinitionResponse;
  readonly draft: CompanyInvitationDraft; readonly error: string | null; readonly expired: boolean; readonly mode: "create" | "edit" | "resend";
  readonly onChange: (draft: CompanyInvitationDraft) => void; readonly onClose: () => void; readonly onSubmit: () => void;
  readonly pending: boolean; readonly positions: readonly CompanyPositionResponse[]; readonly registeredAccount: boolean;
}) {
  const representativeHintId = useId();
  const representativeHint = capabilities.canInviteRepresentative ? undefined : "대표자가 없는 회사의 관리자만 대표자를 초대할 수 있어요.";
  const custom = positions.filter(position => position.type === "CUSTOM" && !position.system);
  const edit = mode !== "create";
  const positionLocked = pending || (edit && !capabilities.canEditPosition);
  const valid = buildCreateCompanyInvitationRequest(draft, definitions) !== null;
  return <ReferenceDialog variant="form" wide title={mode === "create" ? "초대할 팀원의\n정보와 권한을 설정해 주세요!" : "초대한 팀원의\n정보와 권한이에요!"} onClose={() => { if (!pending) onClose(); }} footer={<>
    {edit && <button type="button" disabled={pending} className="bg-grayscale-50 text-grayscale-600" onClick={onClose}>돌아가기</button>}
    <button type="button" disabled={pending || !valid || (expired && mode === "edit")} className="bg-primary-400 text-white disabled:opacity-40" onClick={onSubmit}>{pending ? "처리 중…" : mode === "create" ? "팀원 초대하기" : mode === "resend" ? "재발송" : "변경 저장"}</button>
  </>}>
    <div className="relative"><div className="max-h-[634px] overflow-y-auto pb-10 [scrollbar-width:none]">
      {expired && <p role="alert" className="mb-4 text-sm text-grayscale-600">{error || "만료된 초대는 기존 내용으로만 재발송할 수 있어요."}</p>}
      <fieldset disabled={expired}>
        <label className="mb-4 block text-base font-medium leading-[22px]">팀원명<input className={fieldClass} disabled={pending || (edit && registeredAccount)} title={edit && registeredAccount ? "가입된 계정의 이름은 변경할 수 없어요." : undefined} maxLength={100} onInput={event => onChange({ ...draft, displayName: event.currentTarget.value })} placeholder="초대할 팀원명을 입력해 주세요." value={draft.displayName} /></label>
        <label className="mb-4 block text-base font-medium leading-[22px]">이메일<input className={fieldClass} disabled={pending || edit} title={edit ? "발송한 이메일은 변경할 수 없어요." : undefined} maxLength={254} onInput={event => onChange({ ...draft, email: event.currentTarget.value })} placeholder="초대할 팀원의 이메일을 입력해 주세요." type="email" value={draft.email} /></label>
        <fieldset><legend className="text-base font-medium leading-[22px]">대표자 여부</legend><div className="mt-2 grid grid-cols-2 gap-2">
          <button type="button" aria-pressed={!draft.representative} disabled={pending || (!capabilities.canInviteRepresentative && draft.representative)} className={teamRoleChoiceClass(!draft.representative)} onClick={() => onChange({ ...draft, representative: false, position: { kind: "NONE" }, preset: "VIEWER", extraPermissionCodes: new Set() })}>팀원</button>
          <button type="button" aria-pressed={draft.representative} aria-describedby={representativeHint ? representativeHintId : undefined} title={representativeHint} disabled={pending || !capabilities.canInviteRepresentative} className={teamRoleChoiceClass(draft.representative)} onClick={() => onChange({ ...draft, representative: true, position: { kind: "NONE" }, preset: "ADMIN", extraPermissionCodes: new Set() })}>대표자</button>
        </div>
        {representativeHint && <span className="sr-only" id={representativeHintId}>{representativeHint}</span>}
        </fieldset>
        {draft.representative && <p className="mt-2 flex min-h-[68px] items-center gap-1 rounded-xl bg-grayscale-50 p-4 text-sm font-semibold"><Image src="/icon/24dp/important.svg" width={20} height={20} alt="" />대표자는 모든 권한을 제한 없이 사용할 수 있어요.</p>}
        {!draft.representative && <label className="mt-4 block text-base font-medium leading-[22px]">부여할 직급
          <span className="relative block">
            <select aria-label="초대 직급" className={`${fieldClass} appearance-none pr-10 ${draft.position.kind === "NONE" ? "text-grayscale-500" : ""}`} disabled={positionLocked} value={draft.position.kind === "EXISTING" ? String(draft.position.positionId) : draft.position.kind === "NEW" ? "new" : ""} onChange={event => onChange({ ...draft, position: event.target.value === "new" ? { kind: "NEW", name: "" } : event.target.value ? { kind: "EXISTING", positionId: Number(event.target.value) } : { kind: "NONE" } })}>
              <option value="">초대할 팀원의 직급을 선택해 주세요.</option><option value="new" disabled={!capabilities.canEditPosition}>+ 직접 추가하기</option>{custom.map(position => <option key={position.id} value={String(position.id)}>{position.name}</option>)}
            </select>
            <DownArrowIcon aria-hidden className="pointer-events-none absolute bottom-3 right-[10px] size-6 text-grayscale-500" />
          </span>
          {draft.position.kind === "NEW" && <input aria-label="새 직급" className={fieldClass} disabled={positionLocked || !capabilities.canEditPosition} maxLength={30} onChange={event => onChange({ ...draft, position: { kind: "NEW", name: event.target.value } })} placeholder="새 직급 이름" value={draft.position.name} />}
          {!custom.length && !capabilities.canEditPosition && <span className="mt-2 block text-sm text-grayscale-500">직급 관리 권한이 있는 팀원이 직급을 먼저 만들어야 해요.</span>}
        </label>}
      </fieldset>
      <div className="mt-6 border-t border-grayscale-200 pt-6"><CompanyPermissionSelector canManagePermissions={draft.representative || capabilities.canManagePermissions} definitions={definitions} disabled={expired || pending || draft.representative} extraPermissionCodes={draft.extraPermissionCodes} onSelectionChange={(preset, extraPermissionCodes) => onChange({ ...draft, preset, extraPermissionCodes })} preset={draft.representative ? "ADMIN" : draft.preset} /></div>
      <details className="mt-4 text-sm"><summary className="cursor-pointer text-grayscale-600">메시지 추가 (선택)</summary><textarea aria-label="초대 메시지" className="mt-2 min-h-24 w-full rounded-lg border border-grayscale-200 p-3" disabled={expired || pending} maxLength={500} onChange={event => onChange({ ...draft, message: event.target.value })} value={draft.message} /></details>
      {error && !expired && <p role="alert" className="mt-4 rounded-lg bg-danger-surface p-3 text-sm text-danger">{error}</p>}
    </div><div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-b from-white/0 to-white" /></div>
  </ReferenceDialog>;
}
