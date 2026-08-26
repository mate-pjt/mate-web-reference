"use client";

import { Button } from "@/components/ui/button";
import { TextInput } from "@/components/ui/input";
import type { CompanyInvitationCapabilities } from "@/data/company-invitations/api-types";
import type { CompanyInvitationDraft, InvitationPositionSelection } from "@/data/company-invitations/form-state";
import type { CompanyPermissionDefinitionResponse, CompanyPositionResponse } from "@/data/company-team/api-types";

import { CompanyPermissionSelector } from "./company-permission-selector";

export function TeamInvitationModal({
  capabilities,
  definitions,
  draft,
  error,
  mode,
  onChange,
  onClose,
  onSubmit,
  pending,
  positions,
  registeredAccount,
}: {
  readonly capabilities: CompanyInvitationCapabilities;
  readonly definitions: CompanyPermissionDefinitionResponse;
  readonly draft: CompanyInvitationDraft;
  readonly error: string | null;
  readonly mode: "create" | "edit";
  readonly onChange: (draft: CompanyInvitationDraft) => void;
  readonly onClose: () => void;
  readonly onSubmit: () => void;
  readonly pending: boolean;
  readonly positions: readonly CompanyPositionResponse[];
  readonly registeredAccount: boolean;
}) {
  const customPositions = positions.filter((position) => position.type === "CUSTOM" && !position.system);
  const existingPositionDisabled = pending || customPositions.length === 0 || (mode === "edit" && !capabilities.canEditPosition);
  const newPositionDisabled = pending || !capabilities.canEditPosition;
  const representativeLocked = pending || (!capabilities.canInviteRepresentative && draft.representative);

  function changePosition(position: InvitationPositionSelection) {
    onChange({ ...draft, position });
  }

  return (
    <div aria-labelledby="team-invitation-title" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-6" role="dialog">
      <section className="max-h-[90vh] w-full max-w-[760px] overflow-y-auto rounded-2xl bg-white p-7 shadow-[var(--shadow-floating)]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="type-heading-5 text-grayscale-900" id="team-invitation-title">
              {mode === "create" ? "팀원 초대하기" : "초대 내용 편집"}
            </h2>
            <p className="mt-2 type-body-8 text-grayscale-600">초대받을 팀원의 소속 정보와 권한을 정해 주세요.</p>
          </div>
          <button aria-label="초대 창 닫기" className="text-2xl text-grayscale-500" disabled={pending} onClick={onClose} type="button">×</button>
        </div>

        <div className="mt-7 grid grid-cols-2 gap-5">
          <label>
            <span className="mb-2 block type-body-7 text-grayscale-600">이름</span>
            <TextInput
              className="w-full"
              disabled={pending || (mode === "edit" && registeredAccount)}
              maxLength={100}
              onValueChange={(displayName) => onChange({ ...draft, displayName })}
              placeholder="초대할 팀원 이름"
              value={draft.displayName}
            />
            {mode === "edit" && registeredAccount ? (
              <span className="mt-2 block type-caption-3 text-grayscale-500">가입된 Google 계정의 이름은 변경할 수 없습니다.</span>
            ) : null}
          </label>
          <label>
            <span className="mb-2 block type-body-7 text-grayscale-600">이메일</span>
            <TextInput
              className="w-full"
              disabled={pending || mode === "edit"}
              maxLength={254}
              onValueChange={(email) => onChange({ ...draft, email })}
              placeholder="name@company.com"
              type="email"
              value={draft.email}
            />
            {mode === "edit" ? <span className="mt-2 block type-caption-3 text-grayscale-500">발송한 초대의 이메일은 변경할 수 없습니다.</span> : null}
          </label>
        </div>

        <div className="mt-7">
          <span className="mb-2 block type-body-7 text-grayscale-600">대표자 여부</span>
          <div className="grid grid-cols-2 gap-3">
            <ChoiceButton
              disabled={pending || representativeLocked}
              label="일반 구성원"
              onClick={() => onChange({ ...draft, representative: false })}
              selected={!draft.representative}
            />
            <ChoiceButton
              disabled={pending || !capabilities.canInviteRepresentative}
              label="대표자"
              onClick={() => onChange({
                ...draft,
                representative: true,
                position: { kind: "NONE" },
                preset: "ADMIN",
                extraPermissionCodes: new Set(),
              })}
              selected={draft.representative}
            />
          </div>
          {!capabilities.canInviteRepresentative ? (
            <p className="mt-2 type-body-8 text-grayscale-500">대표자 초대는 관리자만 할 수 있어요.</p>
          ) : null}
        </div>

        {draft.representative ? (
          <div className="mt-6 rounded-xl bg-primary-100 px-4 py-4 type-body-8 text-primary-800">
            대표자는 대표자 직급과 관리자 전체 권한이 자동으로 적용됩니다.
          </div>
        ) : (
          <>
            <div className="mt-7">
              <span className="mb-2 block type-body-7 text-grayscale-600">직급</span>
              <div className="grid grid-cols-2 gap-3">
                <ChoiceButton
                  disabled={existingPositionDisabled}
                  label="기존 직급"
                  onClick={() => changePosition(customPositions[0] ? { kind: "EXISTING", positionId: customPositions[0].id } : { kind: "NONE" })}
                  selected={draft.position.kind === "EXISTING"}
                />
                <ChoiceButton
                  disabled={newPositionDisabled}
                  label="새 직급"
                  onClick={() => changePosition({ kind: "NEW", name: "" })}
                  selected={draft.position.kind === "NEW"}
                />
              </div>
              {draft.position.kind === "EXISTING" ? (
                <select
                  aria-label="초대 직급"
                  className="mt-3 h-12 w-full rounded-lg border border-grayscale-200 bg-white px-3 type-body-3 text-grayscale-700"
                  disabled={existingPositionDisabled}
                  onChange={(event) => changePosition({ kind: "EXISTING", positionId: Number(event.target.value) })}
                  value={String(draft.position.positionId)}
                >
                  {customPositions.map((position) => <option key={position.id} value={String(position.id)}>{position.name}</option>)}
                </select>
              ) : draft.position.kind === "NEW" ? (
                <TextInput
                  className="mt-3 w-full"
                  disabled={newPositionDisabled}
                  maxLength={30}
                  onValueChange={(name) => changePosition({ kind: "NEW", name })}
                  placeholder="새 직급 이름"
                  value={draft.position.name}
                />
              ) : (
                <p className="mt-3 rounded-lg bg-grayscale-50 px-4 py-3 type-body-8 text-grayscale-500">기존 직급 또는 새 직급을 선택해 주세요.</p>
              )}
              {mode === "create" && customPositions.length === 0 && !capabilities.canEditPosition ? (
                <p className="mt-3 rounded-lg bg-grayscale-50 px-4 py-3 type-body-8 text-grayscale-500">
                  선택할 기존 직급이 없습니다. 직급 관리 권한이 있는 팀원이 직급을 먼저 만들어야 해요.
                </p>
              ) : null}
            </div>

            <div className="mt-8 border-t border-grayscale-200 pt-8">
              <CompanyPermissionSelector
                canManagePermissions={capabilities.canManagePermissions}
                definitions={definitions}
                disabled={pending}
                extraPermissionCodes={draft.extraPermissionCodes}
                onSelectionChange={(preset, extraPermissionCodes) => onChange({ ...draft, preset, extraPermissionCodes })}
                preset={draft.preset}
              />
            </div>
          </>
        )}

        <label className="mt-7 block">
          <span className="mb-2 block type-body-7 text-grayscale-600">메시지 (선택)</span>
          <textarea
            className="min-h-24 w-full resize-y rounded-lg border border-grayscale-200 p-3 type-body-8 text-grayscale-700 outline-none focus:border-primary"
            disabled={pending}
            maxLength={500}
            onChange={(event) => onChange({ ...draft, message: event.target.value })}
            placeholder="초대받을 팀원에게 전달할 메시지를 입력해 주세요."
            value={draft.message}
          />
          <span className="mt-1 block text-right type-caption-3 text-grayscale-500">{draft.message.length}/500</span>
        </label>

        {error ? <p aria-live="polite" className="mt-5 rounded-lg bg-[#fff4f4] px-4 py-3 type-body-8 text-[#c63f3f]">{error}</p> : null}

        <div className="mt-7 grid grid-cols-2 gap-3">
          <Button disabled={pending} onClick={onClose} size="lg" variant="secondary">취소</Button>
          <Button disabled={pending} onClick={onSubmit} size="lg">{pending ? "저장 중" : mode === "create" ? "팀원 초대하기" : "변경 저장"}</Button>
        </div>
      </section>
    </div>
  );
}

function ChoiceButton({ disabled, label, onClick, selected }: { readonly disabled: boolean; readonly label: string; readonly onClick: () => void; readonly selected: boolean }) {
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
