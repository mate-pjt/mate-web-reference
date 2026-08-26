import type {
  CompanyPermissionDefinitionResponse,
  CompanyPermissionPreset,
} from "./api-types";

type PermissionPresetDefinition = CompanyPermissionDefinitionResponse["presets"][number];

export function permissionCodesForPreset(
  presets: readonly PermissionPresetDefinition[],
  preset: CompanyPermissionPreset,
): readonly string[] {
  return presets.find((candidate) => candidate.role === preset)?.permissionCodes ?? [];
}

export function normalizeExtraPermissionCodes(
  definitions: CompanyPermissionDefinitionResponse,
  preset: CompanyPermissionPreset,
  extraPermissionCodes: ReadonlySet<string>,
): ReadonlySet<string> {
  const knownCodes = new Set(
    definitions.categories.flatMap((category) =>
      category.permissions.map((permission) => permission.code),
    ),
  );
  const presetCodes = new Set(permissionCodesForPreset(definitions.presets, preset));
  return new Set(
    [...extraPermissionCodes]
      .filter((code) => knownCodes.has(code) && !presetCodes.has(code))
      .sort(),
  );
}

export function resolvePermissionPreset(
  permissionCodes: ReadonlySet<string>,
  presets: readonly PermissionPresetDefinition[],
): CompanyPermissionPreset {
  for (const preset of ["ADMIN", "AGENT", "VIEWER"] as const) {
    const required = permissionCodesForPreset(presets, preset);
    if (required.length > 0 && required.every((code) => permissionCodes.has(code))) {
      return preset;
    }
  }
  return "VIEWER";
}
