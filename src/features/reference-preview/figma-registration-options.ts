import type { CompanyRegistrationOptionsDraft, RoleStep } from "@/features/company-onboarding/company-registration-options";

/** 신규 회사 등록 시안에 보이는 선택만 초기값으로 채운다. */
export function previewOptions(frameId: string) {
  const previousTeam = ["3162:51950", "3140:123469", "3141:55492"].includes(frameId);
  const cleared = ["3140:123674", "3141:55594"].includes(frameId);
  const previousRepresentative = ["3162:51892", "3140:123383", "3141:55269"].includes(frameId);
  const amount = ["4051:78204", "4051:83040", "4051:84195", "4051:79533", "4000:68009", "4000:68925", "3988:77128", "4051:75582", "3988:77224", "4026:69389"].includes(frameId);
  const representative = previousRepresentative || ["4051:77795", "4051:82898", "4051:84053", "4000:68669", "3988:76223", "4051:75493"].includes(frameId);
  const pickedTeam = ["4051:78892", "4001:69428", "4026:68993"].includes(frameId);
  const positions = ["4051:79096", "4022:67628", "4026:69613"].includes(frameId);
  const filled = ["4054:78167", "4022:67784", "4026:69470", "4051:79533", "3988:77224", "4026:69389"].includes(frameId);
  const custom = previousTeam || cleared || filled || ["4051:79337", "4061:66908", "4061:66393"].includes(frameId);
  const draft: CompanyRegistrationOptionsDraft = {
    representative: pickedTeam || positions || custom ? false : representative || amount ? true : null,
    positionName: previousTeam ? "사원" : filled ? "매니저" : "",
    preferredRange: previousTeam || cleared || previousRepresentative || amount ? "FROM_100_MILLION_TO_500_MILLION" : null,
  };
  return {
    draft,
    step: amount ? "amount" : custom ? "custom" : positions ? "positions" : pickedTeam ? "role" : undefined,
    fromBusinessNumber: ["3141:55492", "3141:55594", "3141:55269", "3988:77128", "3988:76223", "4061:66908"].includes(frameId),
  } as const;
}

type DocumentOptionFrame = {
  step: RoleStep | "amount";
  representative: boolean;
  positionName?: string;
  manual?: boolean;
};

const documentOptionFrames: Readonly<Record<string, DocumentOptionFrame>> = {
  "4052:70467": { step: "role", representative: true, manual: true },
  "4052:70778": { step: "amount", representative: true, manual: true },
  "3135:79000": { step: "role", representative: true },
  "3135:82035": { step: "amount", representative: false, positionName: "사원" },
  "4052:64965": { step: "amount", representative: true },
  "4052:67727": { step: "role", representative: false },
  "4052:68036": { step: "positions", representative: false },
  "4052:71288": { step: "custom", representative: false, positionName: "매니저" },
  "4060:78607": { step: "custom", representative: false },
  "4052:71619": { step: "amount", representative: false, positionName: "매니저" },
};

export function previewDocumentOptions(frameId: string | undefined) {
  const frame = frameId ? documentOptionFrames[frameId] : undefined;
  const draft: CompanyRegistrationOptionsDraft = {
    representative: frame?.representative ?? null,
    positionName: frame?.positionName ?? "",
    preferredRange: frame?.step === "amount" ? "FROM_100_MILLION_TO_500_MILLION" : null,
  };
  return { draft, step: frame?.step, manual: frame?.manual };
}
