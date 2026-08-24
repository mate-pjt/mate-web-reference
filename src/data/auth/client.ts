import type {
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
  ) {
    super(code ?? `AUTH_HTTP_${status}`);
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

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(apiUrl(path), {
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
    );
  }

  return body.data;
}

export function beginGoogleAuthentication(returnTo: string): void {
  const query = new URLSearchParams({ returnTo });
  window.location.assign(
    apiUrl(`/api/v1/auth/oauth/google/authorizations?${query.toString()}`),
  );
}

export function refreshBrowserSession(): Promise<AuthenticationResponse> {
  return withBrowserSessionMutationLock(() =>
    request<AuthenticationResponse>("/api/v1/auth/token/refresh", {
      method: "POST",
    }),
  );
}

export function completeGoogleOAuthSession(): Promise<AuthenticationResponse> {
  return withBrowserSessionMutationLock(() =>
    request<AuthenticationResponse>(
      "/api/v1/auth/oauth/google/session-completions",
      { method: "POST" },
    ),
  );
}

export async function logoutBrowserSession(): Promise<void> {
  return withBrowserSessionMutationLock(async () => {
    const response = await fetch(apiUrl("/api/v1/auth/logout"), {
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
      );
    }
  });
}

export function getCurrentSocialSignup(): Promise<SocialSignupContextResponse> {
  return request<SocialSignupContextResponse>(
    "/api/v1/auth/social-signups/current",
  );
}

export function completeSocialSignup(
  signup: CompleteSocialSignupRequest,
): Promise<AuthenticationResponse> {
  return withBrowserSessionMutationLock(() =>
    request<AuthenticationResponse>("/api/v1/auth/social-signups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(signup),
    }),
  );
}
