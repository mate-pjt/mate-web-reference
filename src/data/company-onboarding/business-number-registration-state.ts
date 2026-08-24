export type BusinessNumberRegistrationView =
  | "LOADING_CURRENT"
  | "RESTORE_ERROR"
  | "CONNECTION"
  | "INPUT";

/** 입력 실패는 입력 화면에 남기고 current 복원 실패만 전체 오류 화면으로 보낸다. */
export function resolveBusinessNumberRegistrationView({
  hasConnection,
  loadingCurrent,
  restoreFailed,
}: {
  readonly hasConnection: boolean;
  readonly loadingCurrent: boolean;
  readonly restoreFailed: boolean;
}): BusinessNumberRegistrationView {
  if (loadingCurrent) return "LOADING_CURRENT";
  if (hasConnection) return "CONNECTION";
  return restoreFailed ? "RESTORE_ERROR" : "INPUT";
}
