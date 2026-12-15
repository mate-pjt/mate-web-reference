type Industry = { readonly name: string; readonly categoryCodes?: readonly string[] };

export type IndustryFilter = {
  readonly label: string;
  readonly categoryCode?: string;
  readonly matches: (item: Industry) => boolean;
};

// 서버가 한 분류로 제공하는 업종은 해당 묶음 안에서만 이름으로 좁힌다.
function group(label: string, categoryCode: string, byName = false): IndustryFilter {
  return {
    label, categoryCode,
    matches: item => !!item.categoryCodes?.includes(categoryCode) && (!byName || item.name.includes(label)),
  };
}

const groups = [
  group("종합", "GENERAL_CONSTRUCTION"),
  group("전문", "SPECIALTY_CONSTRUCTION"),
  ...["전기", "통신", "소방"].map(label => group(label, "ELECTRIC_COMM_FIRE", true)),
  group("문화재", "FOREST_LANDSCAPE_HERITAGE", true),
];

export const allIndustries: IndustryFilter = { label: "전체", matches: () => true };
export const industryFilters: readonly IndustryFilter[] = [
  allIndustries,
  ...groups,
  { label: "기타", matches: item => !groups.some(group => group.matches(item)) },
];
