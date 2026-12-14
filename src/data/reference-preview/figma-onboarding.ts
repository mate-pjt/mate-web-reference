import { findFigmaFrame } from "./figma-coverage";

export type OnboardingStep = "login" | "signup" | "empty" | "start" | "method" | "upload" | "loading" | "number" | "company" | "performance" | "manual" | "final" | "complete" | "membership" | "wrong-account" | "invitation" | "accepted" | "bids";
const membershipFrames = {
  empty: ["3162:52186", "3140:121705"],
  short: ["4051:89218", "3140:121916"],
  partial: ["4051:89353", "4037:70494"],
  absent: ["4051:89576", "4037:70571", "3162:52343"],
  loading: ["4051:90140", "4037:70812"],
  results: ["3162:52207", "3140:121777"],
  selected: ["4051:89017", "4037:75805"],
  confirm: ["3162:52229", "4012:138501", "3140:121981"],
  representative: ["4051:90677"],
  teamHover: ["4051:91536", "4050:68327"],
  positions: ["4051:91572", "4050:68426", "3162:52284", "3140:122094"],
  custom: ["4051:91627", "4050:68578"],
  typed: ["4056:78411", "4050:68526"],
  message: ["4051:92344", "4050:68806"],
  written: ["4051:92698", "4050:69008"],
  pending: ["4051:90819", "3140:122231", "3162:52364"],
  rejected: ["4051:93078", "3162:52427"],
};
export type MembershipFrame = keyof typeof membershipFrames;
const membershipSteps = Object.keys(membershipFrames) as MembershipFrame[];

const groups: [OnboardingStep, string[]][] = [
  ["login", ["2306:88681"]],
  ["signup", ["3140:119739", "3140:119875", "3140:120573", "3141:56088"]],
  ["empty", ["3162:51271", "3162:52416", "4051:91396"]],
  ["start", ["3162:51281", "3140:120851", "3140:120942", "3140:121614", "3140:122322"]],
  ["method", ["3162:51308", "3162:51335", "3140:122511", "3140:122589", "3140:123776"]],
  ["upload", ["3162:51362", "3189:116500", "3162:51414", "3140:122667", "3140:122773", "3140:122897"]],
  ["loading", ["3162:51531", "3162:51537", "3140:123030", "3140:123075"]],
  ["number", ["3162:52075", "3162:52093", "3162:52111", "3141:52692", "3141:52750", "3141:52809", "3141:53001"]],
  ["company", ["3162:51543", "3162:52131", "3173:51667", "3162:55352", "3140:123143", "3175:51961", "3141:52871", "3175:52148"]],
  ["performance", ["3162:51592", "3140:123224", "3141:52919"]],
  ["manual", ["3162:51679", "3162:51750", "3162:51821", "3162:52001", "3141:53469", "3141:54055", "3141:54519", "3141:54963"]],
  ["final", ["3162:51892", "3162:51950", "3140:123383", "3140:123469", "3141:55492", "3140:123674", "3141:55594", "3141:55269"]],
  ["complete", ["3162:51941"]],
  ["membership", Object.values(membershipFrames).flat()],
  ["wrong-account", ["3141:56082", "3141:56085"]],
  ["invitation", ["3141:56135"]],
  ["accepted", ["3141:56172"]],
  ["bids", ["3140:121033"]],
];
export const onboardingFrameIds = groups.flatMap(([, ids]) => ids);
export function onboardingState(id: string) {
  const name = findFigmaFrame(id)?.name ?? "";
  return {
    step: groups.find(([, ids]) => ids.includes(id))?.[0] ?? "start",
    signup: findFigmaFrame(id)?.category === "13",
    selectedChoice: id === "3140:120942" ? 2 : id === "3140:121614" ? 1 : ["3140:122322", "3140:122589", "3162:51335"].includes(id) ? 0 : id === "3140:123776" ? 1 : -1,
    attached: ["3162:51414", "3140:122773"].includes(id),
    fileError: ["3189:116500", "3140:122897"].includes(id),
    employee: /팀원|아닐경우/.test(name) || ["3162:52284", "3140:122094"].includes(id),
    positionEmpty: /직급지울/.test(name),
    verified: ["3162:55352", "3173:51667", "3175:51961", "3175:52148"].includes(id),
    numberFilled: ["3162:52093", "3162:52111", "3141:52750", "3141:52809", "3141:53001"].includes(id),
    numberError: ["3162:52111", "3141:52809"].includes(id),
    lookupFailed: id === "3141:53001",
    manualMissing: ["3162:51750", "3141:54055", "3141:54963"].includes(id),
    manualLookupFailed: ["3162:51750", "3162:51821", "3162:52001", "3141:54055", "3141:54963"].includes(id),
    numberResult: ["3162:52131", "3173:51667", "3141:52871", "3175:52148"].includes(id),
    manualError: id === "3162:52001",
    membership: membershipSteps.find(step => membershipFrames[step].includes(id)),
    signupPartial: id === "3140:119875",
    signupFilled: ["3140:120573", "3141:56088"].includes(id),
    cancel: id === "3162:52416" || id === "4051:91396",
    loadingSecond: ["3162:51537", "3140:123075"].includes(id),
  };
}
