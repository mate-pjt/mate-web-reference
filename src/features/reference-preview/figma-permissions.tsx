"use client";
import { useState } from "react";
import { TeamPermissionGroup, TeamRoleChoices, teamRoleChoiceClass } from "@/features/team-preview/team-permission-presentation";
export type FigmaRole = "VIEWER" | "AGENT" | "ADMIN";
// Figma's presentation checklist. These keys are not backend permission codes.
export const permissionGroups = [
  { title: "회사 정보 권한", items: [
    ["회사 정보 조회", "선택한 역할의 기본 권한,\n회사 기본 정보와 인증 상태를 조회해요."],
    ["회사 정보 수정", "우리 회사의 기본 정보를\n직접 수정할 수 있어요."],
    ["회사 정보 최신화 요청", "외부 기관에서 최신 회사 정보를\n다시 가져오도록 요청할 수 있어요."],
    ["수집된 변경사항 반영 ∙ 거절", "새로 가져온 회사 정보를 확인하고\n반영하거나 거절할 수 있어요."],
    ["회사 인증 서류 제출 ∙ 교체", "회사 인증에 필요한 서류를\n제출하거나 교체할 수 있어요."],
    ["회사 통합 요청", "중복 등록된 회사 정보를 하나로\n통합하도록 요청할 수 있어요."],
    ["회사 통합 승인 ∙ 거절", "다른 회사에서 보낸 통합요청을\n승인하거나 거절할 수 있어요."],
    ["이의제기 제출", "회사 인증이나 소유권에 대해\n이의를 제기할 수 있어요."],
  ] },
  { title: "팀원 관리 권한", items: [
    ["팀원 목록 조회", "우리 회사 팀원 목록과 초대 상태를\n조회할 수 있어요."],
    ["팀원 초대", "우리 회사에 새 팀원을 초대할 수 있어요."],
    ["팀원신청 승인 ∙ 거절", "우리 회사로 들어온 팀원 신청을\n승인하거나 거절할 수 있어요."],
    ["팀원정보 편집", "팀원의 직급이나 회사 내부 정보를\n수정할 수 있어요."],
    ["팀원 권한 변경", "팀원에게 부여된 권한을 변경할 수 있어요."],
    ["팀원 내보내기", "팀원을 회사 소속에서 제외하거나\n내보낼 수 있어요."],
    ["직급생성 ∙ 이름변경 ∙ 삭제", "우리 회사에서 사용할 직급  목록을 관리할 수 있어요."],
  ] },
];
export function FigmaPermissions({ role, onRole, expanded = false, disabled = false, changed = false, groupTitles, roleLabel, summaryLabel, syncSummaryOnExpand = false, groupGap = 8, onChange }: { role: FigmaRole; onRole: (value: FigmaRole) => void; expanded?: boolean; disabled?: boolean; changed?: boolean; groupTitles?: readonly [string, string]; roleLabel?: string; summaryLabel?: string; syncSummaryOnExpand?: boolean; groupGap?: number; onChange?: () => void }) {
  const [selection, setSelection] = useState<Set<string>>(new Set(["0-0", ...(changed ? ["0-1"] : []), "1-0", "1-1", "1-3", "1-5"]));
  const [touched, setTouched] = useState(false);
  const [summaryEdited, setSummaryEdited] = useState(false);
  function summary(index: number) {
    if (summaryLabel && !summaryEdited) return summaryLabel;
    if (role === "ADMIN") return "모두 선택했어요!";
    const count = touched || (syncSummaryOnExpand && summaryEdited)
      ? permissionGroups[index].items.filter((_, item) => selection.has(`${index}-${item}`)).length
      : index === 0 && changed ? 2 : 1;
    return `${count}개의 권한을 선택했어요!`;
  }
  return <div><TeamRoleChoices label={roleLabel ?? (disabled ? "부여된 역할" : "부여할 역할")}>{(["VIEWER", "AGENT", "ADMIN"] as const).map((r, i) => <button type="button" key={r} disabled={disabled} aria-pressed={role === r} className={teamRoleChoiceClass(role === r)} onClick={() => { setSummaryEdited(true); onRole(r); onChange?.(); }}>{["뷰어", "대리인", "관리자"][i]}</button>)}</TeamRoleChoices>
    <div className="mt-4 flex flex-col" style={{ gap: groupGap }}>{permissionGroups.map((group, i) => <TeamPermissionGroup key={group.title} title={groupTitles?.[i] ?? group.title} expanded={expanded} onExpand={syncSummaryOnExpand ? () => setSummaryEdited(true) : undefined} summary={summary(i)}>
      {group.items.map(([label, description], j) => { const key = `${i}-${j}`, checked = role === "ADMIN" || selection.has(key); return <label key={key} className="flex min-h-[78px] items-start gap-3 rounded-lg bg-white p-4"><input type="checkbox" aria-label={label} checked={checked} disabled={disabled || j === 0 || role === "ADMIN"} className="figma-permission-checkbox mt-0.5 size-5 shrink-0 disabled:opacity-40" onChange={e => { setSelection(v => { const n = new Set(v); if (e.target.checked) n.add(key); else n.delete(key); return n; }); setTouched(true); setSummaryEdited(true); onChange?.(); }} /><span className="min-w-0"><strong className="block text-base font-bold leading-[22px]">{label}</strong><span className="mt-1 block text-sm font-medium leading-5 text-grayscale-600">{description}</span></span></label>; })}
    </TeamPermissionGroup>)}</div>
  </div>;
}
