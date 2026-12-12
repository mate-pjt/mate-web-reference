"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { usePathname } from "next/navigation";

import type { AccountWithdrawalConfirmation, AuthenticationResponse } from "@/data/auth/api-types";
import {
  logoutBrowserSession,
  refreshBrowserSession,
  withdrawMyAccount,
} from "@/data/auth/client";
import { setAuthenticatedFetchSession } from "@/data/auth/authenticated-fetch";
import { clearCompanyDocumentBrowserState } from "@/data/company-onboarding/document-session";
import { shouldBootstrapBrowserSession } from "./session-bootstrap-policy";

export type AuthSessionStatus =
  | "loading"
  | "authenticated"
  | "unauthenticated"
  | "error";

type WithdrawalResult = boolean | "expired" | "unconfirmed";

export type AuthSessionContextValue = {
  readonly status: AuthSessionStatus;
  readonly authentication: AuthenticationResponse | null;
  readonly acceptAuthentication: (
    authentication: AuthenticationResponse,
  ) => void;
  readonly refreshAuthentication: () => Promise<AuthenticationResponse>;
  readonly logout: () => Promise<void>;
  readonly withdrawAccount: (input: AccountWithdrawalConfirmation) => Promise<WithdrawalResult>;
};

const AuthSessionContext = createContext<AuthSessionContextValue | null>(null);

type SessionBootstrapResult =
  | { readonly kind: "authenticated"; readonly authentication: AuthenticationResponse }
  | { readonly kind: "unauthenticated" }
  | { readonly kind: "error" };

let cachedExpiresAt = 0;
let bootstrapPromise: Promise<SessionBootstrapResult> | null = null;

function isExpiredSession(error: unknown): boolean {
  return error instanceof Error && "status" in error && (
    error.status === 401 ||
    (error.status === 403 && "code" in error && error.code === "AUTHENTICATION_ACCOUNT_NOT_ACTIVE")
  );
}

function bootstrapSession(): Promise<SessionBootstrapResult> {
  if (cachedExpiresAt && cachedExpiresAt <= Date.now()) {
    bootstrapPromise = null;
    cachedExpiresAt = 0;
  }
  bootstrapPromise ??= refreshBrowserSession()
    .then((authentication) => {
      cachedExpiresAt = Date.now() + authentication.expiresInSeconds * 1000;
      return { kind: "authenticated", authentication } as const;
    })
    .catch((error: unknown) => {
      if (isExpiredSession(error)) {
        return { kind: "unauthenticated" } as const;
      }
      return { kind: "error" } as const;
    });
  return bootstrapPromise;
}

export function AuthSessionProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const bootstrapSession = shouldBootstrapBrowserSession(pathname);
  const sessionScope = pathname.startsWith("/auth/callback")
    ? "oauth-callback"
    : pathname.startsWith("/auth/signup")
      ? "social-signup"
      : pathname === "/preview" || pathname.startsWith("/preview/")
        ? "preview"
        : "default";

  return (
    <AuthSessionStateProvider
      key={sessionScope}
      skipBootstrap={!bootstrapSession}
    >
      {children}
    </AuthSessionStateProvider>
  );
}

function AuthSessionStateProvider({
  children,
  skipBootstrap,
}: {
  readonly children: React.ReactNode;
  readonly skipBootstrap: boolean;
}) {
  const [authentication, setAuthentication] =
    useState<AuthenticationResponse | null>(null);
  const [status, setStatus] = useState<AuthSessionStatus>(() =>
    skipBootstrap ? "unauthenticated" : "loading",
  );

  const authenticationRef = useRef<AuthenticationResponse | null>(null);
  const generationRef = useRef(0);
  const expiredGeneration = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const refreshRef = useRef<Promise<AuthenticationResponse> | null>(null);
  const refreshCallbackRef = useRef<() => Promise<AuthenticationResponse>>(async () => { throw new Error("Session is not initialized"); });
  const [expiresAt, setExpiresAt] = useState(0);

  const expireAuthentication = useCallback((expired = true) => {
    if (!mountedRef.current) return;
    expiredGeneration.current = expired ? generationRef.current : null;
    generationRef.current += 1;
    authenticationRef.current = null;
    refreshRef.current = null;
    cachedExpiresAt = 0;
    bootstrapPromise = Promise.resolve({ kind: "unauthenticated" });
    setAuthenticatedFetchSession(null, () => refreshCallbackRef.current(), () => {});
    if (mountedRef.current) {
      setAuthentication(null);
      setExpiresAt(0);
      setStatus("unauthenticated");
    }
  }, []);

  const acceptAuthentication = useCallback((result: AuthenticationResponse, deadline?: number) => {
    if (!mountedRef.current) return;
    if (authenticationRef.current?.account.id !== result.account.id) generationRef.current += 1;
    authenticationRef.current = result;
    cachedExpiresAt = deadline ?? Date.now() + result.expiresInSeconds * 1000;
    bootstrapPromise = Promise.resolve({ kind: "authenticated", authentication: result });
    setAuthenticatedFetchSession(result, () => refreshCallbackRef.current(), expireAuthentication);
    setAuthentication(result);
    setExpiresAt(cachedExpiresAt);
    setStatus("authenticated");
  }, [expireAuthentication]);

  const refreshAuthentication = useCallback((): Promise<AuthenticationResponse> => {
    if (!mountedRef.current) return Promise.reject(new Error("Session provider was disposed"));
    if (refreshRef.current) return refreshRef.current;
    const scope = generationRef.current;
    const before = authenticationRef.current;
    const pending = refreshBrowserSession().then((result) => {
      if (!mountedRef.current || scope !== generationRef.current) throw new Error("Session changed during refresh");
      if (before && result.account.id !== before.account.id) {
        expireAuthentication(false);
        throw new Error("Session account changed during refresh");
      }
      // An explicit authentication accepted while refresh was in flight wins.
      if (before && authenticationRef.current?.accessToken !== before.accessToken) return authenticationRef.current!;
      acceptAuthentication(result);
      return result;
    }).catch((cause: unknown) => {
      if (scope === generationRef.current && isExpiredSession(cause)) expireAuthentication();
      throw cause;
    });
    refreshRef.current = pending;
    void pending.finally(() => { if (refreshRef.current === pending) refreshRef.current = null; }).catch(() => {});
    return pending;
  }, [acceptAuthentication, expireAuthentication]);

  useEffect(() => { refreshCallbackRef.current = refreshAuthentication; }, [refreshAuthentication]);

  useEffect(() => {
    mountedRef.current = true;
    let active = true;
    const scope = generationRef.current;
    if (!skipBootstrap) {
      void bootstrapSession().then((result) => {
        if (!active || scope !== generationRef.current) return;
        if (result.kind === "authenticated") {
          acceptAuthentication(result.authentication, cachedExpiresAt);
        } else {
          setAuthentication(null);
          setStatus(result.kind);
        }
      });
    }
    return () => {
      active = false;
      mountedRef.current = false;
      generationRef.current += 1;
      refreshRef.current = null;
      setAuthenticatedFetchSession(null, () => refreshCallbackRef.current(), () => {});
    };
  }, [acceptAuthentication, skipBootstrap]);

  useEffect(() => {
    if (!authentication || !expiresAt) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const renew = async () => {
      if (!active) return;
      try { await refreshAuthentication(); }
      catch {
        if (active) {
          clearTimeout(timer);
          timer = setTimeout(() => void renew(), 30_000);
        }
      }
    };
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() >= expiresAt - 30_000) {
        clearTimeout(timer);
        void renew();
      }
    };
    timer = setTimeout(() => void renew(), Math.max(1_000, expiresAt - Date.now() - 30_000));
    document.addEventListener("visibilitychange", onVisible);
    return () => { active = false; clearTimeout(timer); document.removeEventListener("visibilitychange", onVisible); };
  }, [authentication, expiresAt, refreshAuthentication]);

  const logout = useCallback(async () => {
    if (!mountedRef.current) return;
    // Prevent pending API responses from surviving the logout intent.
    expireAuthentication(false);
    await logoutBrowserSession();
  }, [expireAuthentication]);

  const withdrawAccount = useCallback(async (input: AccountWithdrawalConfirmation): Promise<WithdrawalResult> => {
    if (!mountedRef.current || !authentication || authenticationRef.current !== authentication) return false;
    const scope = generationRef.current;
    const applies = () => mountedRef.current && (
      scope === generationRef.current ||
      (scope === expiredGeneration.current && generationRef.current === scope + 1 && !authenticationRef.current)
    );
    try {
      await withdrawMyAccount(authentication.accessToken, input);
    } catch (cause) {
      if (!applies()) return false;
      if (!authenticationRef.current) return isExpiredSession(cause) ? "expired" : "unconfirmed";
      throw cause;
    }
    if (!applies()) return false;
    // 알림 조회가 먼저 세션 만료를 알렸다면 종료 처리를 반복하지 않는다.
    if (authenticationRef.current) expireAuthentication(false);
    try {
      clearCompanyDocumentBrowserState(window.sessionStorage, authentication.account.id);
    } catch {
      // 브라우저 저장소 접근이 차단돼도 서버가 완료한 탈퇴 결과는 유지한다.
    }
    return true;
  }, [authentication, expireAuthentication]);

  const value = useMemo<AuthSessionContextValue>(
    () => ({
      status,
      authentication,
      acceptAuthentication,
      refreshAuthentication,
      logout,
      withdrawAccount,
    }),
    [acceptAuthentication, authentication, logout, refreshAuthentication, status, withdrawAccount],
  );

  return (
    <AuthSessionContext.Provider value={value}>
      {children}
    </AuthSessionContext.Provider>
  );
}

export function useAuthSession(): AuthSessionContextValue {
  const context = useContext(AuthSessionContext);

  if (!context) {
    throw new Error("useAuthSession must be used inside AuthSessionProvider");
  }

  return context;
}

/** Provides a scoped session without changing cookies, refresh caches, or the real session. */
export function AuthSessionOverrideProvider({ value, children }: { value: AuthSessionContextValue; children: React.ReactNode }) {
  return <AuthSessionContext.Provider value={value}>{children}</AuthSessionContext.Provider>;
}
