import { capturePreviewAwareFetch, isLiveFixturePath, previewAwareFetch } from "../reference-preview/live-transport.ts";
import { authenticatedFetch } from "./authenticated-fetch.ts";
import type {
  AccountWithdrawalConfirmation,
  AuthenticationResponse,
  CommonResponse,
  CompleteSocialSignupRequest,
  SocialSignupContextResponse,
} from "./api-types";
import { withBrowserSessionMutationLock } from "./browser-session-mutation-lock.ts";

const DEFAULT_API_BASE_URL = "http://localhost:8080";

export class AuthApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly retryAfterSeconds?: number;

  constructor(
    status: number,
    code?: string,
    retryAfterSeconds?: number,
    message?: string,
  ) {
    super(message ?? code ?? `AUTH_HTTP_${status}`);
    this.name = "AuthApiError";
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

function apiUrl(path: string): string {
  const baseUrl =
    process.env.NEXT_PUBLIC_MATE_API_BASE_URL ?? DEFAULT_API_BASE_URL;

  return `${baseUrl.replace(/\/$/, "")}${path}`;
}

async function request<T>(path: string, init?: RequestInit, fetcher = previewAwareFetch): Promise<T> {
  const response = await fetcher(apiUrl(path), {
    ...init,
    cache: "no-store",
    credentials: "include",
    headers: {
      Accept: "application/json",
      ...init?.headers,
    },
  });
  const body = (await response.json()) as CommonResponse<T>;

  if (!response.ok || !body.isSuccess || body.data === undefined) {
    throw new AuthApiError(
      response.status,
      body.code,
      body.retryAfterSeconds,
      body.message,
    );
  }

  return body.data;
}

/** 소셜 로그인 공급자. 백엔드 경로 `/api/v1/auth/oauth/{provider}/…`의 이름과 같다. */
export type SocialAuthProvider = "google" | "naver";

/** 콜백·가입 주소의 `provider` 값을 읽는다. 백엔드는 네이버일 때만 `provider=naver`를 붙인다. */
export function readSocialAuthProvider(value?: string): SocialAuthProvider {
  return value === "naver" ? "naver" : "google";
}

export function beginSocialAuthentication(provider: SocialAuthProvider, returnTo: string): void {
  if (isLiveFixturePath(window.location.pathname)) {
    window.location.assign("/preview/live/auth/signup");
    return;
  }
  const query = new URLSearchParams({
    returnTo,
    returnOrigin: window.location.origin,
  });
  window.location.assign(
    apiUrl(`/api/v1/auth/oauth/${provider}/authorizations?${query.toString()}`),
  );
}

export function beginGoogleAuthentication(returnTo: string): void {
  beginSocialAuthentication("google", returnTo);
}

export function refreshBrowserSession(): Promise<AuthenticationResponse> {
  const fetcher = capturePreviewAwareFetch();
  return withBrowserSessionMutationLock(() =>
    request<AuthenticationResponse>("/api/v1/auth/token/refresh", {
      method: "POST",
    }, fetcher),
  );
}

export function completeGoogleOAuthSession(
  flowId: string,
): Promise<AuthenticationResponse> {
  return completeSocialOAuthSession(flowId, "google");
}

/** 콜백이 알려 준 공급자의 로그인 완료 경로로만 시도를 소비한다. 다른 공급자 경로는 그 시도를 받지 않는다. */
export function completeSocialOAuthSession(
  flowId: string,
  provider: SocialAuthProvider,
): Promise<AuthenticationResponse> {
  const fetcher = capturePreviewAwareFetch();
  return withBrowserSessionMutationLock(() =>
    request<AuthenticationResponse>(
      `/api/v1/auth/oauth/${provider}/session-completions?${new URLSearchParams({ flowId })}`,
      { method: "POST" },
      fetcher,
    ),
  );
}

export async function logoutBrowserSession(): Promise<void> {
  const fetcher = capturePreviewAwareFetch();
  return withBrowserSessionMutationLock(async () => {
    const response = await fetcher(apiUrl("/api/v1/auth/logout"), {
      method: "POST",
      cache: "no-store",
      credentials: "include",
      headers: { Accept: "application/json" },
    });
    const body = (await response.json()) as CommonResponse<unknown>;

    if (!response.ok || !body.isSuccess) {
      throw new AuthApiError(
        response.status,
        body.code,
        body.retryAfterSeconds,
      body.message,
      );
    }
  });
}

export async function withdrawMyAccount(accessToken: string, input: AccountWithdrawalConfirmation): Promise<void> {
  const response = await authenticatedFetch(apiUrl("/api/v1/me/withdrawal"), {
    method: "POST",
    cache: "no-store",
    credentials: "include",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(input),
    signal: AbortSignal.timeout(30_000),
  }, "withdrawal");
  const body: CommonResponse<void> | null = await response.json().catch(() => null);
  if (response.status !== 200 || body?.isSuccess !== true) {
    throw new AuthApiError(response.status, body?.code);
  }
}

export function getCurrentSocialSignup(
  flowId: string,
): Promise<SocialSignupContextResponse> {
  return request<SocialSignupContextResponse>(
    `/api/v1/auth/social-signups/current?${new URLSearchParams({ flowId })}`,
  );
}

export function completeSocialSignup(
  flowId: string,
  signup: CompleteSocialSignupRequest,
): Promise<AuthenticationResponse> {
  const fetcher = capturePreviewAwareFetch();
  return withBrowserSessionMutationLock(() =>
    request<AuthenticationResponse>(
      `/api/v1/auth/social-signups?${new URLSearchParams({ flowId })}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(signup),
      },
      fetcher,
    ),
  );
}
