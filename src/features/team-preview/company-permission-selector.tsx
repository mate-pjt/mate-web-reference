"use client";

import { CheckboxSquare } from "@/components/ui/checkbox";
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
      <div>
        <span className="mb-2 block type-body-7 text-grayscale-600">기본 역할</span>
        <div className="grid grid-cols-3 gap-2">
          {definitions.presets.map((definition) => (
            <button
              aria-pressed={preset === definition.role}
              className={`h-12 rounded-lg border type-body-6 ${
                preset === definition.role
                  ? "border-primary bg-primary-100 text-primary-700"
                  : "border-grayscale-200 text-grayscale-600"
              }`}
              disabled={disabled || (definition.role !== "VIEWER" && !canManagePermissions)}
              key={definition.role}
              onClick={() => changePreset(definition.role)}
              type="button"
            >
              {presetLabels[definition.role]}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-6 space-y-5">
        {definitions.categories.map((category) => (
          <section className="rounded-xl border border-grayscale-200 p-5" key={category.code}>
            <h3 className="type-body-2 text-grayscale-800">{category.name}</h3>
            <div className="mt-4 grid grid-cols-2 gap-3">
              {category.permissions.map((permission) => {
                const minimum = minimumCodes.has(permission.code);
                const checked = minimum || normalizedExtra.has(permission.code);
                return (
                  <div className="flex items-start gap-3 rounded-lg bg-grayscale-50 px-4 py-3" key={permission.code}>
                    <CheckboxSquare
                      ariaLabel={permission.name}
                      checked={checked}
                      disabled={disabled || minimum || !canManagePermissions}
                      onCheckedChange={(nextChecked) => toggleExtra(permission.code, nextChecked)}
                    />
                    <div>
                      <p className="type-body-7 text-grayscale-700">{permission.name}</p>
                      <p className="mt-1 type-caption-3 text-grayscale-500">
                        {minimum ? "선택한 역할의 기본 권한 · " : ""}{permission.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
      {!canManagePermissions ? (
        <p className="mt-3 type-body-8 text-grayscale-500">
          {readOnlyMessage}
        </p>
      ) : null}
    </div>
  );
}
