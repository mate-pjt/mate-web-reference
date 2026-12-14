import type { PublicBidListView, PublicContractMethod } from "./contracts";

export const contractMethodLabels = {
  GENERAL: "일반경쟁",
  LIMITED: "제한경쟁",
  PRIVATE: "수의계약",
  NOMINATION: "지명경쟁",
  NEGOTIATED: "협상계약",
} as const satisfies Record<PublicContractMethod, string>;

export const contractMethods = Object.keys(contractMethodLabels) as PublicContractMethod[];

/** 전체 탭에서는 저장된 협상계약을 지우지 않고 표시와 조회에서만 제외한다. */
export function contractMethodsForView(view: PublicBidListView, methods: readonly PublicContractMethod[]) {
  return view === "ALL" ? methods.filter(method => method !== "NEGOTIATED") : methods;
}

export function contractOptionsForView(view: PublicBidListView) {
  return [
    { value: "ALL", label: "전체" },
    ...contractMethodsForView(view, contractMethods).map(value => ({ value, label: contractMethodLabels[value] })),
  ];
}
