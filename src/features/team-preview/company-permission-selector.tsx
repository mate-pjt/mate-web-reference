"use client";

import { CheckboxSquare } from "@/components/ui/checkbox";
import { TeamPermissionGroup, TeamRoleChoices, teamRoleChoiceClass } from "./team-permission-presentation";
import { permissionPresentationGroups } from "./permission-presentation";
import type {
  CompanyPermissionDefinitionResponse,
  CompanyPermissionPreset,
} from "@/data/company-team/api-types";
import {
  normalizeExtraPermissionCodes,
  permissionCodesForPreset,
  resolvePermissionPreset,
} from "@/data/company-team/permission-selection";

const presetLabels: Readonly<Record<CompanyPermissionPreset, string>> = {
  VIEWER: "뷰어",
  AGENT: "대리인",
  ADMIN: "관리자",
};

export function CompanyPermissionSelector({
  canManagePermissions,
  definitions,
  disabled = false,
  extraPermissionCodes,
  onSelectionChange,
  preset,
  exactPermissionCodes,
  onExactPermissionChange,
  readOnlyMessage = "권한 관리 권한이 없어 뷰어 기본 권한만 승인할 수 있어요.",
  roleLabel = "부여할 역할",
  expanded = false,
  expandedGroupSpacing = false,
  viewingPermissions = false,
  lockedRoles = false,
  readOnlyMessageHidden = false,
  allSelectedSummary = "모두 선택했어요!",
}: {
  readonly canManagePermissions: boolean;
  readonly definitions: CompanyPermissionDefinitionResponse;
  readonly disabled?: boolean;
  readonly extraPermissionCodes: ReadonlySet<string>;
  readonly onSelectionChange: (
    preset: CompanyPermissionPreset,
    extraPermissionCodes: ReadonlySet<string>,
  ) => void;
  readonly preset: CompanyPermissionPreset;
  readonly readOnlyMessage?: string;
  readonly roleLabel?: string;
  readonly expanded?: boolean;
  readonly expandedGroupSpacing?: boolean;
  readonly viewingPermissions?: boolean;
  /** 대표자처럼 역할을 바꿀 수 없으면 선택하지 않은 역할을 흐리게 표시한다. */
  readonly lockedRoles?: boolean;
  readonly readOnlyMessageHidden?: boolean;
  readonly allSelectedSummary?: string;
  /** Member editing supports every backend-valid subset, unlike invitation preset minimums. */
  readonly exactPermissionCodes?: ReadonlySet<string>;
  readonly onExactPermissionChange?: (codes: ReadonlySet<string>) => void;
}) {
  const minimumCodes = new Set(exactPermissionCodes ? [] : permissionCodesForPreset(definitions.presets, preset));
  const normalizedExtra = exactPermissionCodes ?? normalizeExtraPermissionCodes(
    definitions,
    preset,
    extraPermissionCodes,
  );

  function changePreset(nextPreset: CompanyPermissionPreset) {
    if (disabled || (nextPreset !== "VIEWER" && !canManagePermissions)) return;
    if (onExactPermissionChange) onExactPermissionChange(new Set(permissionCodesForPreset(definitions.presets, nextPreset)));
    else onSelectionChange(nextPreset, new Set());
  }

  function toggleExtra(code: string, checked: boolean) {
    if (disabled || !canManagePermissions || minimumCodes.has(code)) return;
    const next = new Set(normalizedExtra);
    if (checked) next.add(code);
    else next.delete(code);
    const selectedCodes = new Set([...minimumCodes, ...next]);
    if (onExactPermissionChange) { onExactPermissionChange(selectedCodes); return; }
    const resolvedPreset = resolvePermissionPreset(selectedCodes, definitions.presets);
    onSelectionChange(
      resolvedPreset,
      normalizeExtraPermissionCodes(definitions, resolvedPreset, selectedCodes),
    );
  }

  return (
    <div>
      <TeamRoleChoices label={roleLabel}>
          {definitions.presets.map((definition) => (
            <button
              aria-pressed={preset === definition.role}
              className={`${teamRoleChoiceClass(preset === definition.role)} ${lockedRoles && preset !== definition.role ? "opacity-40" : ""}`}
              disabled={disabled || (definition.role !== "VIEWER" && !canManagePermissions)}
              key={definition.role}
              onClick={() => changePreset(definition.role)}
              type="button"
            >
              {presetLabels[definition.role]}
            </button>
          ))}
      </TeamRoleChoices>

      <div className={`mt-4 flex flex-col gap-2 ${expandedGroupSpacing ? "has-[[aria-expanded=true]]:gap-6" : ""}`}>
        {permissionPresentationGroups(definitions.categories).map((category) => {
          const selectedCount = category.permissions.filter(permission => minimumCodes.has(permission.code) || normalizedExtra.has(permission.code)).length;
          const summary = viewingPermissions
            ? `${selectedCount}개의 권한이 있어요!`
            : selectedCount === category.permissions.length && selectedCount > 0 ? allSelectedSummary : `${selectedCount}개의 권한을 선택했어요!`;
          return <TeamPermissionGroup key={category.code} title={category.name} expanded={expanded} summary={summary}>
              {category.permissions.map((permission) => {
                const minimum = minimumCodes.has(permission.code);
                const checked = minimum || normalizedExtra.has(permission.code);
                return (
                  <div className="flex min-h-[78px] items-start gap-3 rounded-lg bg-white p-4" key={permission.code}>
                    <CheckboxSquare
                      ariaLabel={permission.name}
                      checked={checked}
                      disabled={disabled || minimum || !canManagePermissions}
                      onCheckedChange={(nextChecked) => toggleExtra(permission.code, nextChecked)}
                    />
                    <div>
                      <p className="text-base font-bold leading-[22px] text-grayscale-800">{permission.name}</p>
                      <p className="mt-1 text-sm font-medium leading-5 text-grayscale-600">
                        {minimum ? "선택한 역할의 기본 권한, " : ""}{permission.description}
                      </p>
                    </div>
                  </div>
                );
              })}
          </TeamPermissionGroup>;
        })}
      </div>
      {!canManagePermissions ? (
        <p className={readOnlyMessageHidden ? "sr-only" : "mt-3 type-body-8 text-grayscale-500"}>
          {readOnlyMessage}
        </p>
      ) : null}
    </div>
  );
}
