import type { CompanyRegistrationOptionsDraft } from "@/features/company-onboarding/company-registration-options";

/** 신규 회사 등록 시안에 보이는 선택만 초기값으로 채운다. */
export function previewOptions(frameId: string) {
  const amount = ["4051:78204", "4051:83040", "4051:84195", "4051:79533", "4000:68009", "4000:68925", "3988:77128", "4051:75582", "3988:77224", "4026:69389"].includes(frameId);
  const representative = ["4051:77795", "4051:82898", "4051:84053", "3140:123383", "4000:68669", "3988:76223", "4051:75493"].includes(frameId);
  const pickedTeam = ["4051:78892", "4001:69428", "4026:68993"].includes(frameId);
  const positions = ["4051:79096", "4022:67628", "4026:69613"].includes(frameId);
  const filled = ["4054:78167", "4022:67784", "4026:69470", "4051:79533", "3988:77224", "4026:69389"].includes(frameId);
  const custom = filled || ["4051:79337", "4061:66908", "4061:66393"].includes(frameId);
  const draft: CompanyRegistrationOptionsDraft = {
    representative: pickedTeam || positions || custom ? false : representative || amount ? true : null,
    positionName: filled ? "매니저" : "",
    preferredRange: amount ? "FROM_100_MILLION_TO_500_MILLION" : null,
  };
  return {
    draft,
    step: amount ? "amount" : custom ? "custom" : positions ? "positions" : pickedTeam ? "role" : undefined,
    fromBusinessNumber: ["3988:77128", "3988:76223", "4061:66908"].includes(frameId),
  } as const;
}
