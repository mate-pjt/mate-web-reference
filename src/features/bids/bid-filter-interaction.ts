import type { PersonalBidFilterControllerState } from "./personal-filter-controller";

export type BidFilterInteraction = {
  readonly inputDisabled: boolean;
  readonly persistsPersonalFilter: boolean;
};

/** 인증 확인 중에는 기다리고, 개인 필터 GET 실패 후에는 공개 URL 필터로 계속 쓴다. */
export function resolveBidFilterInteraction(
  state: Pick<
    PersonalBidFilterControllerState,
    "sessionStatus" | "personalStatus" | "pendingOperation"
  >,
): BidFilterInteraction {
  const persistsPersonalFilter = state.sessionStatus === "authenticated" &&
    state.personalStatus === "ready";
  const waitsForPersonalFilter = state.sessionStatus === "authenticated" &&
    (state.personalStatus === "idle" || state.personalStatus === "loading");
  return {
    inputDisabled: state.sessionStatus === "loading" ||
      waitsForPersonalFilter ||
      state.pendingOperation !== null,
    persistsPersonalFilter,
  };
}
