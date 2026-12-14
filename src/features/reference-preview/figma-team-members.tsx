"use client";

import { useState } from "react";
import { RightArrowIcon } from "@/components/icons";
import { Select } from "@/components/ui/select";
import { TeamMemberActions, TeamMemberProfile } from "@/features/team-preview/team-member-detail";
import { TeamMemberTable } from "@/features/team-preview/team-member-table";
import { TeamPermissionGroup, TeamRoleChoices, teamRoleChoiceClass } from "@/features/team-preview/team-permission-presentation";
import { permissionGroups, type FigmaRole } from "./figma-permissions";

export type PreviewMember = { role: FigmaRole; position: string; selection: Set<string> };
const exampleFrames = ["3137:54443", "3137:54779"];
export function initialPreviewMember(frameId: string): PreviewMember {
  const extras = exampleFrames.includes(frameId) ? ["1-1", "1-3", "1-5"] : [];
  return { role: "VIEWER", position: "사원", selection: new Set(["0-0", "1-0", ...extras]) };
}

const owner = { displayName: "김용찬", contactEmail: "finemes09@gmail.com", role: "ADMIN", positionType: "REPRESENTATIVE", positionName: "대표자", membershipId: 1 } as const;
const employee = { displayName: "김인중", contactEmail: "injoong928@gmail.com", positionType: "CUSTOM", membershipId: 2 } as const;

export function FigmaMemberList({ frameId, saved, viewer, onOpen }: {
  frameId: string; saved: PreviewMember; viewer: boolean; onOpen: (representative: boolean) => void;
}) {
  const single = frameId === "3137:52702";
  const joinedAt = frameId === "3137:52278" ? "2024-03-20" : "2024-03-15";
  const lastLoginAt = (single ? "2024-03-25" : joinedAt) + "T14:32:00+09:00";
  const rows = [{ ...owner, joinedAt, lastLoginAt }, ...single ? [] : [
    { ...employee, joinedAt, lastLoginAt, role: saved.role, positionName: saved.position },
  ]];
  return <div className="mt-6"><TeamMemberTable members={rows} action={(member, className) =>
    <button type="button" className={className} onClick={() => onOpen(member.positionType === "REPRESENTATIVE")}>
      {member.positionType === "REPRESENTATIVE" || viewer ? "보기" : "편집"}
    </button>} /></div>;
}

const expandedFrames = ["3137:53331", ...exampleFrames];
const labels = { VIEWER: "뷰어", AGENT: "대리인", ADMIN: "관리자" };

export function FigmaMemberDetail({ frameId, representative, viewer, saved, initialDetail, photo, onPhoto, onBack, onSave }: {
  frameId: string; representative: boolean; viewer: boolean; saved: PreviewMember; initialDetail: boolean;
  photo: string | null; onPhoto: (photo: string) => void; onBack: () => void; onSave: (member: PreviewMember) => void;
}) {
  const expanded = expandedFrames.includes(frameId);
  const readonly = representative || viewer;
  const [draft, setDraft] = useState<PreviewMember>(representative ? { ...saved, position: "대표자", role: "ADMIN" } : saved);
  // V06.025·026은 팀원 관리 4개가 체크된 시안에 1개로 적혀 있어 최초 진입 때만 그 문구를 쓴다.
  const [showExample, setShowExample] = useState(initialDetail && exampleFrames.includes(frameId));
  const changedPermissions = draft.selection.size !== saved.selection.size || [...draft.selection].some(code => !saved.selection.has(code));
  const dirty = (initialDetail && frameId === "3137:54779") || draft.position !== saved.position || draft.role !== saved.role || changedPermissions;
  const member = {
    ...(representative ? owner : { ...employee, role: saved.role }),
    joinedAt: "2024-03-15", lastLoginAt: "2026-08-26T23:02:00+09:00",
    birthDate: representative ? null : "1994-09-28", mobilePhone: representative ? null : "01032396709",
    profileImageUrl: representative ? null : photo,
  };
  function updateDraft(next: PreviewMember) {
    setShowExample(false);
    setDraft(next);
  }
  function toggle(code: string) {
    const selection = new Set(draft.selection);
    if (selection.has(code)) selection.delete(code);
    else selection.add(code);
    updateDraft({ ...draft, selection });
  }
  return <div className="min-h-[calc(100dvh-56px)] bg-grayscale-50 px-5 pt-[30px] pb-[140px]">
    <div className="mx-auto max-w-[760px] text-grayscale-800">
      <nav className="mb-4 flex h-[22px] items-center gap-1 text-base font-medium leading-[22px]">
        <button type="button" className="text-grayscale-600" onClick={onBack}>함께하는 팀원</button>
        <RightArrowIcon className="size-4 text-grayscale-600" /><span className="font-bold">{member.displayName}님 정보</span>
      </nav>
      <TeamMemberProfile member={member} lockedRepresentative={representative}>
        {viewer && !representative && <label className="ml-auto flex h-12 shrink-0 cursor-pointer items-center rounded-xl bg-grayscale-50 px-[18px] text-base font-semibold leading-[22px] focus-within:ring-2">
          사진 바꾸기<input className="sr-only" type="file" accept="image/png,image/jpeg" onChange={event => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (!file || !["image/jpeg", "image/png"].includes(file.type) || file.size > 5 * 1024 * 1024) return;
            const reader = new FileReader();
            reader.onload = () => onPhoto(String(reader.result));
            reader.readAsDataURL(file);
          }} />
        </label>}
      </TeamMemberProfile>
      <section className="mt-4 rounded-[20px] bg-white p-6 shadow-[0_0_40px_#0000000a]">
        <h2 className="mb-6 text-lg font-bold leading-[25px]">직급설정</h2>
        <label className="block text-base font-medium leading-[22px]">직급<Select
          className="mt-2 flex! w-full" boxClassName={`h-12! w-full justify-between! px-3! text-base! font-medium! leading-[22px]! ${representative ? "disabled:bg-grayscale-100!" : "disabled:bg-white!"}`}
          menuClassName="w-full" ariaLabel="직급" disabled={readonly} onValueChange={position => updateDraft({ ...draft, position })}
          options={(representative ? ["대표자"] : ["사원", "대리", "부장"]).map(label => ({ label, value: label }))} value={draft.position} />
        </label>
      </section>
      <section className="mt-4 rounded-[20px] bg-white p-6 shadow-[0_0_40px_#0000000a]">
        <h2 className="mb-6 text-lg font-bold leading-[25px]">역할설정</h2>
        <TeamRoleChoices label="부여된 역할">
          {(["VIEWER", "AGENT", "ADMIN"] as const).map(role => <button type="button" key={role} disabled={readonly} aria-pressed={draft.role === role}
            className={teamRoleChoiceClass(draft.role === role)} onClick={() => {
              updateDraft({ ...draft, role, selection: new Set(role === "AGENT" ? ["0-0","0-1","0-2","0-3","1-0"] : ["0-0","1-0"]) });
            }}>{labels[role]}</button>)}
        </TeamRoleChoices>
        <div className="mt-4 flex flex-col gap-2 has-[[aria-expanded=true]]:gap-6" onClickCapture={() => setShowExample(false)}>
          {permissionGroups.map((group, i) => {
            const count = group.items.filter((_, index) => draft.selection.has(`${i}-${index}`)).length;
            const summary = draft.role === "ADMIN" ? "모두 선택했어요!" : viewer ? `${count}개의 권한이 있어요!` : `${showExample && i === 1 ? 1 : count}개의 권한을 선택했어요!`;
            return <TeamPermissionGroup key={group.title} title={group.title} expanded={expanded} summary={summary}>
              {group.items.map(([label, text], j) => {
                const code = `${i}-${j}`;
                const checked = draft.role === "ADMIN" || draft.selection.has(code);
                return <label key={code} className="flex min-h-[98px] items-start gap-2 rounded-lg bg-white p-4">
                  <input type="checkbox" aria-label={label} className="figma-permission-checkbox mt-0.5 ml-0.5 size-5 shrink-0 checked:opacity-40"
                    checked={checked} disabled={readonly || j === 0 || draft.role === "ADMIN"} onChange={() => toggle(code)} />
                  <span className="ml-0.5 min-w-0"><strong className="block text-base font-bold leading-[22px]">{label}</strong>
                    <span className="mt-1 block whitespace-pre-line text-sm font-medium leading-5 text-grayscale-600">{text}</span>
                  </span>
                </label>;
              })}
            </TeamPermissionGroup>;
          })}
        </div>
      </section>
      <TeamMemberActions fullPage onBack={onBack}>
        {!viewer && <button type="button" disabled={!dirty || representative} className="h-16 max-w-[200px] flex-1 rounded-2xl bg-primary-400 text-lg font-bold leading-[25px] text-white disabled:opacity-40" onClick={() => onSave(draft)}>권한 저장하기</button>}
      </TeamMemberActions>
    </div>
  </div>;
}
