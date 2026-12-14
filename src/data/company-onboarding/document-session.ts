import type { CreateCompanyDocumentRequest, CreateCompanyDocumentResponse } from "./api-types";

export type PendingInitialCompanyDocumentIntent = {
  readonly state: "PENDING";
  readonly kind: "INITIAL";
  readonly ownerAccountId: number;
  readonly idempotencyKey: string;
  readonly metadataDigest: string;
};

export type PendingReplacementCompanyDocumentIntent = {
  readonly state: "PENDING";
  readonly kind: "REPLACEMENT";
  readonly ownerAccountId: number;
  readonly documentId: string;
  readonly replacesVersionId: string;
  readonly idempotencyKey: string;
  readonly metadataDigest: string;
};

export type ResolvedCompanyDocumentSession = {
  readonly state: "RESOLVED";
  readonly ownerAccountId: number;
  readonly documentId: string;
  readonly versionId: string;
  readonly versionNumber: number;
  readonly uploadExpired?: true;
  readonly idempotencyKey: string;
  readonly replacesVersionId: string | null;
  readonly metadataDigest: string;
};

export type CompanyDocumentBrowserState =
  | PendingInitialCompanyDocumentIntent
  | PendingReplacementCompanyDocumentIntent
  | ResolvedCompanyDocumentSession;

const STORAGE_KEY = "mate.company-onboarding.document-session.v2";
export const COMPANY_DOCUMENT_BROWSER_STATE_CHANGED_EVENT =
  "mate:company-document-browser-state-changed";

type SessionStorage = Pick<Storage, "getItem" | "removeItem" | "setItem">;
const fixtureSessions = new Map<string, Map<string, string>>();

/** Explicit preview sessions must never read, overwrite, or remove a real pending upload. */
function isolatedStorage(storage: SessionStorage): SessionStorage {
  if (typeof window === "undefined" || !/^\/preview\/live(?:\/|$)/.test(window.location.pathname)) return storage;
  if (storage !== window.sessionStorage) return storage;
  const scope = new URLSearchParams(window.location.search).get("state") ?? "default";
  let values = fixtureSessions.get(scope);
  if (!values) { values = new Map(); fixtureSessions.set(scope, values); }
  const memory = values;
  return {
    getItem: key => memory.get(key) ?? null,
    setItem: (key, value) => { memory.set(key, value); },
    removeItem: key => { memory.delete(key); },
  };
}

/** 파일명을 포함한 멱등 metadata를 원문 없이 비교하기 위한 탭 로컬 digest다. */
export async function digestCompanyDocumentMetadata(
  metadata: CreateCompanyDocumentRequest,
): Promise<string> {
  const canonical = JSON.stringify([
    metadata.documentType,
    metadata.originalFilename,
    metadata.contentType,
    metadata.sizeBytes,
    metadata.sha256,
  ]);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonical));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** POST 응답 전 저장한 intent를 응답 식별자가 있는 resolved session으로 승격한다. */
export function resolveCompanyDocumentBrowserSession(
  intent: PendingInitialCompanyDocumentIntent | PendingReplacementCompanyDocumentIntent,
  created: Pick<CreateCompanyDocumentResponse, "documentId" | "versionId" | "versionNumber">,
): ResolvedCompanyDocumentSession {
  return {
    state: "RESOLVED",
    ownerAccountId: intent.ownerAccountId,
    documentId: created.documentId,
    versionId: created.versionId,
    versionNumber: created.versionNumber,
    idempotencyKey: intent.idempotencyKey,
    replacesVersionId: intent.kind === "REPLACEMENT" ? intent.replacesVersionId : null,
    metadataDigest: intent.metadataDigest,
  };
}

/**
 * POST 응답 유실과 새로고침을 복구할 비민감 intent/session만 탭 수명의 sessionStorage에 둔다.
 * 원본 파일명, 추출값, presigned URL, access token은 저장하지 않는다.
 */
export function saveCompanyDocumentBrowserState(
  storage: SessionStorage,
  state: CompanyDocumentBrowserState,
): void {
  isolatedStorage(storage).setItem(STORAGE_KEY, JSON.stringify(state));
  clearCompanyDocumentReview(storage, state.ownerAccountId);
  notifyBrowserStateChanged(storage);
}

export function loadCompanyDocumentBrowserState(
  storage: SessionStorage,
  currentAccountId: number,
): CompanyDocumentBrowserState | null {
  const isolated = isolatedStorage(storage);
  const serialized = isolated.getItem(STORAGE_KEY);
  if (!serialized) return null;
  try {
    const value = JSON.parse(serialized) as Partial<CompanyDocumentBrowserState>;
    if (!isValidState(value) || value.ownerAccountId !== currentAccountId) {
      isolated.removeItem(STORAGE_KEY);
      notifyBrowserStateChanged(storage);
      return null;
    }
    return value;
  } catch {
    isolated.removeItem(STORAGE_KEY);
    notifyBrowserStateChanged(storage);
    return null;
  }
}

// 진행 중 요청이 아니므로 다른 온보딩 경로를 잠그지 않는다. 동의한 판본과 서류 내용은 보관하지 않는다.
const reviewKey = (accountId: number) => STORAGE_KEY + ".review." + accountId;

export function rememberCompanyDocumentForReview(storage: SessionStorage, accountId: number, documentId: string): void {
  isolatedStorage(storage).setItem(reviewKey(accountId), documentId);
  clearCompanyDocumentBrowserState(storage);
}

export function loadCompanyDocumentReviewId(storage: SessionStorage, accountId: number): string | null {
  return isolatedStorage(storage).getItem(reviewKey(accountId));
}

export function clearCompanyDocumentReview(storage: SessionStorage, accountId: number): void {
  isolatedStorage(storage).removeItem(reviewKey(accountId));
}

export function clearCompanyDocumentBrowserState(storage: SessionStorage, ownerAccountId?: number): void {
  const target = isolatedStorage(storage);
  if (ownerAccountId !== undefined) {
    const state = target.getItem(STORAGE_KEY);
    if (!state || JSON.parse(state)?.ownerAccountId !== ownerAccountId) return;
  }
  target.removeItem(STORAGE_KEY);
  notifyBrowserStateChanged(storage);
}

/** 응답 유실 가능성이 있는 pending intent는 read 403/404만으로 자동 폐기하지 않는다. */
export function shouldClearCompanyDocumentStateAfterReadError(
  state: CompanyDocumentBrowserState,
  status: number,
): boolean {
  return state.state === "RESOLVED" && (status === 403 || status === 404);
}

function isValidState(value: Partial<CompanyDocumentBrowserState>): value is CompanyDocumentBrowserState {
  if (
    typeof value.ownerAccountId !== "number" ||
    !Number.isSafeInteger(value.ownerAccountId) ||
    typeof value.idempotencyKey !== "string" ||
    typeof value.metadataDigest !== "string" ||
    !/^[0-9a-f]{64}$/.test(value.metadataDigest)
  ) {
    return false;
  }
  if (value.state === "PENDING" && value.kind === "INITIAL") return true;
  if (value.state === "PENDING" && value.kind === "REPLACEMENT") {
    return typeof value.documentId === "string" && typeof value.replacesVersionId === "string";
  }
  if (value.state !== "RESOLVED") return false;
  return (
    typeof value.documentId === "string" &&
    typeof value.versionId === "string" &&
    typeof value.versionNumber === "number" &&
    (value.uploadExpired === undefined || value.uploadExpired === true) &&
    (typeof value.replacesVersionId === "string" || value.replacesVersionId === null)
  );
}

function notifyBrowserStateChanged(storage: SessionStorage): void {
  if (typeof window === "undefined") return;
  try {
    if (storage === window.sessionStorage) {
      window.dispatchEvent(new window.Event(COMPANY_DOCUMENT_BROWSER_STATE_CHANGED_EVENT));
    }
  } catch {
    // sessionStorage 접근이 차단된 환경에서는 상태 저장 호출 자체의 결과만 유지한다.
  }
}
