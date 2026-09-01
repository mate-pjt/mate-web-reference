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

import type { AuthenticationResponse } from "@/data/auth/api-types";
import {
  AccountNotificationApiError,
  getMyNotificationUnreadCount,
} from "@/data/notifications/client";
import { connectAccountNotificationRealtime } from "@/data/notifications/realtime-client";
import {
  createNotificationResyncCoordinator,
  type NotificationResyncCoordinator,
} from "@/data/notifications/resync-coordinator";
import { useAuthSession } from "@/features/auth/session/auth-session-provider";

type NotificationRealtimeContextValue = {
  readonly unreadCount: number | null;
  readonly resyncRevision: number;
  readonly requestResync: () => void;
};

const NotificationRealtimeContext = createContext<NotificationRealtimeContextValue | null>(null);

type AccountUnreadCount = {
  readonly accountId: number;
  readonly count: number;
};

/** 로그인 계정당 STOMP 연결 하나와 REST 미확인 수 재동기화 수명주기를 소유한다. */
export function NotificationRealtimeProvider({ children }: { readonly children: React.ReactNode }) {
  const { authentication, refreshAuthentication, status } = useAuthSession();
  const authenticationRef = useRef<AuthenticationResponse | null>(authentication);
  const coordinatorRef = useRef<NotificationResyncCoordinator | null>(null);
  const [accountUnreadCount, setAccountUnreadCount] = useState<AccountUnreadCount | null>(null);
  const [resyncRevision, setResyncRevision] = useState(0);

  useEffect(() => {
    authenticationRef.current = authentication;
  }, [authentication]);

  const requestResync = useCallback(() => {
    coordinatorRef.current?.request();
  }, []);

  const accountId = authentication?.account.id ?? null;

  useEffect(() => {
    const initialAuthentication = authenticationRef.current;
    if (status !== "authenticated" || !initialAuthentication || accountId === null) return;

    let active = true;
    const initialAccessToken = initialAuthentication.accessToken;

    async function refreshForAccount(): Promise<AuthenticationResponse | null> {
      try {
        const refreshed = await refreshAuthentication();
        return refreshed.account.id === accountId ? refreshed : null;
      } catch {
        return null;
      }
    }

    async function synchronize() {
      const current = authenticationRef.current;
      if (!current || current.account.id !== accountId) return;
      setResyncRevision((revision) => revision + 1);

      try {
        const result = await getMyNotificationUnreadCount(current.accessToken);
        if (active) setAccountUnreadCount({ accountId, count: result.unreadCount });
      } catch (cause) {
        if (!(cause instanceof AccountNotificationApiError) || (cause.status !== 401 && cause.status !== 403)) return;
        const refreshed = await refreshForAccount();
        if (!refreshed) return;
        try {
          const result = await getMyNotificationUnreadCount(refreshed.accessToken);
          if (active) setAccountUnreadCount({ accountId, count: result.unreadCount });
        } catch {
          // WebSocket과 unread-count 장애는 기존 REST 화면을 막지 않는다.
        }
      }
    }

    const coordinator = createNotificationResyncCoordinator(synchronize);
    coordinatorRef.current = coordinator;
    coordinator.request();

    const connection = connectAccountNotificationRealtime({
      initialAccessToken,
      resolveReconnectAccessToken: async () => {
        const refreshed = await refreshForAccount();
        return refreshed?.accessToken ?? authenticationRef.current?.accessToken ?? initialAccessToken;
      },
      onConnected: coordinator.request,
      onNotificationChanged: coordinator.request,
    });

    return () => {
      active = false;
      if (coordinatorRef.current === coordinator) coordinatorRef.current = null;
      coordinator.dispose();
      void connection.deactivate();
    };
  }, [accountId, refreshAuthentication, status]);

  const unreadCount = accountId !== null && accountUnreadCount?.accountId === accountId
    ? accountUnreadCount.count
    : null;
  const value = useMemo<NotificationRealtimeContextValue>(
    () => ({ unreadCount, resyncRevision, requestResync }),
    [requestResync, resyncRevision, unreadCount],
  );

  return (
    <NotificationRealtimeContext.Provider value={value}>
      {children}
    </NotificationRealtimeContext.Provider>
  );
}

export function useNotificationRealtime(): NotificationRealtimeContextValue {
  const context = useContext(NotificationRealtimeContext);
  if (!context) throw new Error("useNotificationRealtime must be used inside NotificationRealtimeProvider");
  return context;
}
