"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { usePathname } from "next/navigation";

import type { AuthenticationResponse } from "@/data/auth/api-types";
import {
  logoutBrowserSession,
  refreshBrowserSession,
} from "@/data/auth/client";
import { shouldBootstrapBrowserSession } from "./session-bootstrap-policy";

export type AuthSessionStatus =
  | "loading"
  | "authenticated"
  | "unauthenticated"
  | "error";

type AuthSessionContextValue = {
  readonly status: AuthSessionStatus;
  readonly authentication: AuthenticationResponse | null;
  readonly acceptAuthentication: (
    authentication: AuthenticationResponse,
  ) => void;
  readonly refreshAuthentication: () => Promise<AuthenticationResponse>;
  readonly logout: () => Promise<void>;
};

const AuthSessionContext = createContext<AuthSessionContextValue | null>(null);

type SessionBootstrapResult =
  | { readonly kind: "authenticated"; readonly authentication: AuthenticationResponse }
  | { readonly kind: "unauthenticated" }
  | { readonly kind: "error" };

let bootstrapPromise: Promise<SessionBootstrapResult> | null = null;

function bootstrapSession(): Promise<SessionBootstrapResult> {
  bootstrapPromise ??= refreshBrowserSession()
    .then((authentication) => ({ kind: "authenticated", authentication }) as const)
    .catch((error: unknown) => {
      if (
        error instanceof Error &&
        "status" in error &&
        (error.status === 401 || error.status === 403)
      ) {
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

  useEffect(() => {
    if (skipBootstrap) {
      return;
    }

    let active = true;

    void bootstrapSession().then((result) => {
      if (!active) return;
      if (result.kind === "authenticated") {
        setAuthentication(result.authentication);
        setStatus("authenticated");
        return;
      }
      setAuthentication(null);
      setStatus(result.kind);
    });

    return () => {
      active = false;
    };
  }, [skipBootstrap]);

  const acceptAuthentication = useCallback(
    (result: AuthenticationResponse) => {
      bootstrapPromise = Promise.resolve({
        kind: "authenticated",
        authentication: result,
      });
      setAuthentication(result);
      setStatus("authenticated");
    },
    [],
  );

  const logout = useCallback(async () => {
    await logoutBrowserSession();
    bootstrapPromise = Promise.resolve({ kind: "unauthenticated" });
    setAuthentication(null);
    setStatus("unauthenticated");
  }, []);

  const refreshAuthentication = useCallback(async () => {
    const authentication = await refreshBrowserSession();
    bootstrapPromise = Promise.resolve({
      kind: "authenticated",
      authentication,
    });
    setAuthentication(authentication);
    setStatus("authenticated");
    return authentication;
  }, []);

  const value = useMemo<AuthSessionContextValue>(
    () => ({
      status,
      authentication,
      acceptAuthentication,
      refreshAuthentication,
      logout,
    }),
    [acceptAuthentication, authentication, logout, refreshAuthentication, status],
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
