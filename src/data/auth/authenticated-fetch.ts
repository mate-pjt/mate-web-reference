import type { AuthenticationResponse } from "./api-types";
import { isLiveFixturePath, LIVE_FIXTURE_TOKEN, liveFixtureFetch } from "../reference-preview/live-transport.ts";

type Refresh = () => Promise<AuthenticationResponse>;
const recoveredResponses = new WeakSet<Response>();

/** Lets a legacy controller avoid starting a second recovery after this boundary. */
export function hasAttemptedSessionRecovery(response: Response): boolean {
  return recoveredResponses.has(response);
}

function unauthorized(code = "SESSION_INVALID"): Response {
  const response = Response.json({ isSuccess: false, code, message: "로그인이 만료되었습니다. 다시 로그인해 주세요." }, { status: 401 });
  recoveredResponses.add(response);
  return response;
}

async function errorCode(response: Response): Promise<string | undefined> {
  try { return (await response.clone().json()).code; } catch { return undefined; }
}

// 요청 하나의 대기만 취소한다. 다른 화면도 같은 갱신 응답을 기다릴 수 있다.
async function waitForRefresh(promise: Promise<AuthenticationResponse>, signal?: AbortSignal | null) {
  if (!signal) return promise;
  signal.throwIfAborted();
  const aborted = Promise.withResolvers<never>();
  const cancel = () => aborted.reject(signal.reason);
  signal.addEventListener("abort", cancel, { once: true });
  try {
    return await Promise.race([promise, aborted.promise]);
  } finally {
    signal.removeEventListener("abort", cancel);
  }
}

/** Cookie refresh is shared; a request can only be replayed within its original account lifetime. */
export function createAuthenticatedFetchSession() {
  let configured = false;
  let generation = 0;
  let authentication: AuthenticationResponse | null = null;
  let refresh: Refresh | null = null;
  let expire: (() => void) | null = null;
  let pending: { generation: number; promise: Promise<AuthenticationResponse> } | null = null;
  const tokens = new Set<string>();

  function setSession(next: AuthenticationResponse | null, refreshSession: Refresh, expireSession: () => void) {
    configured = true;
    if (authentication?.account.id !== next?.account.id) {
      generation += 1;
      tokens.clear();
      pending = null;
    }
    authentication = next;
    refresh = refreshSession;
    expire = expireSession;
    if (next) tokens.add(next.accessToken);
  }

  async function authenticatedFetch(input: RequestInfo | URL, init?: RequestInit, purpose?: "withdrawal"): Promise<Response> {
    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
    const authorization = headers.get("Authorization");
    // Public requests and server rendering do not own a browser session.
    if (!configured || !authorization?.startsWith("Bearer ")) return fetch(input, init);
    const requestedToken = authorization.slice(7);
    if (!authentication || !tokens.has(requestedToken)) return unauthorized();
    const scope = generation;
    const accountId = authentication.account.id;
    const belongsToRequest = () => generation === scope && authentication?.account.id === accountId;
    // 세션이 먼저 만료돼도 본인 탈퇴의 완료(200)와 결과 미확인(5xx)을 구분한다. 새 로그인 뒤에는 둘 다 버린다.
    const canReceive = (reply: Response) => belongsToRequest() || (
      purpose === "withdrawal" && !authentication && generation === scope + 1 &&
      (reply.status === 200 || reply.status >= 500)
    );
    const original = input instanceof Request ? input.clone() : input;
    const send = (token: string) => {
      init?.signal?.throwIfAborted();
      headers.set("Authorization", `Bearer ${token}`);
      return fetch(original instanceof Request ? original.clone() : original, { ...init, headers });
    };
    const sentToken = authentication.accessToken;
    const response = await send(sentToken);
    if (!canReceive(response)) return unauthorized();
    if (response.status === 403) {
      const code = await errorCode(response);
      if (!belongsToRequest()) return unauthorized();
      if (code === "AUTHENTICATION_ACCOUNT_NOT_ACTIVE") expire?.();
      return response;
    }
    if (response.status !== 401) return response;
    recoveredResponses.add(response);
    const code = await errorCode(response);
    if (!belongsToRequest()) return unauthorized();
    if (code === "SESSION_REPLACED" || code === "SESSION_INVALID") {
      expire?.();
      return response;
    }
    // Business 401s (e.g. an expired invitation handoff) must not replay mutations.
    if (code !== "ACCESS_TOKEN_INVALID" || !refresh) return response;
    init?.signal?.throwIfAborted();
    try {
      if (authentication?.accessToken === sentToken) {
        if (pending?.generation !== scope) {
          const promise = refresh();
          pending = { generation: scope, promise };
          void promise.finally(() => { if (pending?.promise === promise) pending = null; }).catch(() => {});
        }
        const refreshed = await waitForRefresh(pending!.promise, init?.signal);
        if (refreshed.account.id !== accountId) return unauthorized();
      }
    } catch {
      init?.signal?.throwIfAborted();
      return response;
    }
    if (!belongsToRequest() || !authentication || authentication.accessToken === sentToken) return unauthorized();
    const retried = await send(authentication.accessToken);
    recoveredResponses.add(retried);
    if (!canReceive(retried)) return unauthorized();
    if (retried.status === 401 || retried.status === 403) {
      const retryCode = await errorCode(retried);
      if (belongsToRequest() && ["ACCESS_TOKEN_INVALID", "SESSION_INVALID", "SESSION_REPLACED", "AUTHENTICATION_ACCOUNT_NOT_ACTIVE"].includes(retryCode ?? "")) expire?.();
    }
    return retried;
  }

  return { setSession, authenticatedFetch };
}

const browserSession = createAuthenticatedFetchSession();
export const setAuthenticatedFetchSession = browserSession.setSession;
export function authenticatedFetch(input: RequestInfo | URL, init?: RequestInit, purpose?: "withdrawal"): Promise<Response> {
  const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
  if (typeof window !== "undefined" && isLiveFixturePath(window.location.pathname)) return liveFixtureFetch(input, init);
  // Late fixture callbacks must not send a synthetic credential outside the fixture route.
  if (headers.get("Authorization") === `Bearer ${LIVE_FIXTURE_TOKEN}`) return Promise.resolve(unauthorized("FIXTURE_CONTEXT_CLOSED"));
  return browserSession.authenticatedFetch(input, init, purpose);
}
