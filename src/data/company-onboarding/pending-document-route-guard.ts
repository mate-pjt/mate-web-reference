import {
  loadCompanyDocumentBrowserState,
  type CompanyDocumentBrowserState,
} from "./document-session.ts";

type SessionStorage = Pick<Storage, "getItem" | "removeItem" | "setItem">;

export const COMPANY_DOCUMENT_RECOVERY_PATH = "/auth/company/register/document";

export type PendingDocumentRouteDecision =
  | { readonly kind: "ALLOW" }
  | {
      readonly kind: "RECOVER_DOCUMENT";
      readonly redirectTo: typeof COMPANY_DOCUMENT_RECOVERY_PATH;
      readonly state: CompanyDocumentBrowserState & { readonly state: "PENDING" };
    };

/** account 귀속 및 schema 검증을 통과한 pending 문서가 있으면 다른 등록 flow 진입을 막는다. */
export function resolvePendingDocumentRouteDecision({
  accountId,
  storage,
  targetPath,
}: {
  readonly accountId: number;
  readonly storage: SessionStorage;
  readonly targetPath: string;
}): PendingDocumentRouteDecision {
  const state = loadCompanyDocumentBrowserState(storage, accountId);
  if (state?.state !== "PENDING" || targetPath === COMPANY_DOCUMENT_RECOVERY_PATH) {
    return { kind: "ALLOW" };
  }
  return {
    kind: "RECOVER_DOCUMENT",
    redirectTo: COMPANY_DOCUMENT_RECOVERY_PATH,
    state,
  };
}

/** client route effect와 실제 후속 API 시작 사이의 순서를 한 곳에서 보장한다. */
export function guardCompanyOnboardingRouteEntry({
  accountId,
  onAllow,
  onRedirect,
  storage,
  targetPath,
}: {
  readonly accountId: number;
  readonly onAllow: () => void;
  readonly onRedirect: (path: typeof COMPANY_DOCUMENT_RECOVERY_PATH) => void;
  readonly storage: SessionStorage;
  readonly targetPath: string;
}): PendingDocumentRouteDecision {
  const decision = resolvePendingDocumentRouteDecision({ accountId, storage, targetPath });
  if (decision.kind === "RECOVER_DOCUMENT") onRedirect(decision.redirectTo);
  else onAllow();
  return decision;
}

export function hasAccountOwnedPendingCompanyDocument(
  storage: SessionStorage,
  accountId: number,
): boolean {
  return loadCompanyDocumentBrowserState(storage, accountId)?.state === "PENDING";
}
