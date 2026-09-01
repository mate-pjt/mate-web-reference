"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { InfoIcon, UpArrowIcon } from "@/components/icons";
import { Button, ButtonLink } from "@/components/ui/button";
import type {
  AccountNotificationPageResponse,
  AccountNotificationResponse,
} from "@/data/notifications/api-types";
import {
  AccountNotificationApiError,
  getMyNotifications,
  markMyNotificationRead,
} from "@/data/notifications/client";
import { useAuthSession } from "@/features/auth/session/auth-session-provider";
import { useNotificationRealtime } from "@/features/notifications/notification-realtime-provider";

import { AlarmEmpty } from "./alarm-empty";
import { AlarmListItem } from "./alarm-list-item";

const PAGE_SIZE = 20;

export function AlarmPageClient() {
  const { authentication, status } = useAuthSession();
  const { requestResync, resyncRevision } = useNotificationRealtime();
  const authenticationRef = useRef(authentication);
  const latestLoadRef = useRef(0);
  const latestReadRef = useRef(0);
  const observedRevisionRef = useRef(resyncRevision);
  const resyncRevisionRef = useRef(resyncRevision);
  const [notifications, setNotifications] = useState<readonly AccountNotificationResponse[]>([]);
  const [pageResult, setPageResult] = useState<AccountNotificationPageResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [readPendingId, setReadPendingId] = useState<number | null>(null);
  const [readError, setReadError] = useState<string | null>(null);

  useEffect(() => {
    authenticationRef.current = authentication;
  }, [authentication]);

  useEffect(() => {
    resyncRevisionRef.current = resyncRevision;
  }, [resyncRevision]);

  const load = useCallback(async (page: number, append: boolean) => {
    const currentAuthentication = authenticationRef.current;
    if (!currentAuthentication) return;
    const requestId = ++latestLoadRef.current;
    setLoading(true);
    setLoadError(null);
    try {
      const next = await getMyNotifications(currentAuthentication.accessToken, page, PAGE_SIZE);
      if (requestId !== latestLoadRef.current) return;
      setPageResult(next);
      setNotifications((current) => append ? mergeNotifications(current, next.content) : next.content);
    } catch (cause) {
      if (requestId !== latestLoadRef.current) return;
      setLoadError(notificationErrorMessage(cause));
    } finally {
      if (requestId === latestLoadRef.current) setLoading(false);
    }
  }, []);

  const accountId = authentication?.account.id ?? null;

  useEffect(() => {
    // 계정·로그인 상태가 바뀌는 즉시 이전 계정의 진행 중인 REST 응답을 무효화한다.
    latestLoadRef.current += 1;
    latestReadRef.current += 1;
    if (status !== "authenticated" || accountId === null) {
      void Promise.resolve().then(() => {
        setReadPendingId(null);
        setReadError(null);
      });
      return;
    }
    observedRevisionRef.current = resyncRevisionRef.current;
    void Promise.resolve().then(() => {
      setReadPendingId(null);
      setReadError(null);
      setNotifications([]);
      setPageResult(null);
      return load(0, false);
    });
  }, [accountId, load, status]);

  useEffect(() => {
    if (status !== "authenticated" || accountId === null) {
      observedRevisionRef.current = resyncRevision;
      return;
    }
    if (observedRevisionRef.current === resyncRevision) return;
    observedRevisionRef.current = resyncRevision;
    void load(0, false);
  }, [accountId, load, resyncRevision, status]);

  async function markRead(notificationId: number) {
    const currentAuthentication = authenticationRef.current;
    if (!currentAuthentication || readPendingId !== null) return;
    const requestId = ++latestReadRef.current;
    setReadPendingId(notificationId);
    setReadError(null);
    try {
      const updated = await markMyNotificationRead(currentAuthentication.accessToken, notificationId);
      if (requestId !== latestReadRef.current) return;
      setNotifications((current) => current.map((item) => item.notificationId === updated.notificationId ? updated : item));
      setPageResult((current) => current ? { ...current, unreadCount: Math.max(0, current.unreadCount - 1) } : current);
      requestResync();
    } catch (cause) {
      if (requestId !== latestReadRef.current) return;
      setReadError(notificationErrorMessage(cause));
    } finally {
      if (requestId === latestReadRef.current) setReadPendingId(null);
    }
  }

  if (status === "loading") return <CenteredState label="받은 소식을 확인하고 있어요." loading />;
  if (status !== "authenticated" || !authentication) {
    return (
      <CenteredState label="받은 소식을 확인하려면 Google 로그인이 필요해요.">
        <ButtonLink href="/auth?returnTo=/alarms" size="lg">Google 로그인</ButtonLink>
      </CenteredState>
    );
  }
  if (!pageResult && loading) return <CenteredState label="받은 소식을 불러오고 있어요." loading />;
  if (!pageResult && loadError) {
    return <CenteredState label={loadError}><Button onClick={() => void load(0, false)} size="lg">다시 불러오기</Button></CenteredState>;
  }
  if (!pageResult) return <CenteredState label="받은 소식을 불러오고 있어요." loading />;
  if (pageResult && notifications.length === 0) return <AlarmEmpty />;

  return (
    <section aria-labelledby="alarm-page-title" className="mx-auto flex w-full max-w-[1180px] flex-col gap-8 px-4 pb-24 pt-[30px] sm:px-6 xl:px-0" id="alarms-page-top">
      <header className="flex flex-col items-start p-2">
        <div className="flex flex-col gap-2.5">
          <h1 className="type-heading-1 text-grayscale-900" id="alarm-page-title">메이트가 사장님의 소식을 가져왔어요!</h1>
          <p className="type-heading-10 text-grayscale-600">회사 소속 신청과 팀원 초대 소식을 한 곳에서 확인해요.</p>
        </div>
      </header>

      <div className="flex flex-col gap-6">
        <p className="type-body-7 flex items-center gap-2 text-grayscale-600">
          <InfoIcon className="size-5 shrink-0" aria-hidden />
          읽지 않은 회사 소식이 {pageResult?.unreadCount ?? 0}개 있습니다.
        </p>

        {readError ? <p aria-live="polite" className="rounded-lg bg-[#fff4f4] px-4 py-3 type-body-8 text-[#c63f3f]">{readError}</p> : null}
        <ul aria-label="받은 소식" className="flex flex-col">
          {notifications.map((notification, index) => (
            <li key={notification.notificationId}>
              <AlarmListItem
                index={index}
                notification={notification}
                onRead={(notificationId) => void markRead(notificationId)}
                pending={readPendingId === notification.notificationId}
              />
            </li>
          ))}
        </ul>

        {loadError ? <p aria-live="polite" className="text-center type-body-8 text-[#c63f3f]">{loadError}</p> : null}
        {pageResult && pageResult.page + 1 < pageResult.totalPages ? (
          <div className="flex justify-center">
            <Button disabled={loading} onClick={() => void load(pageResult.page + 1, true)} variant="outline">
              {loading ? "불러오는 중" : "소식 더 보기"}
            </Button>
          </div>
        ) : null}
      </div>

      {notifications.length >= 4 ? (
        <a aria-label="알림 페이지 맨 위로 이동" className="fixed bottom-[50px] right-[50px] hidden size-16 items-center justify-center rounded-full bg-grayscale-800 text-white sm:inline-flex" href="#alarms-page-top">
          <UpArrowIcon className="size-8" aria-hidden />
        </a>
      ) : null}
    </section>
  );
}

function mergeNotifications(current: readonly AccountNotificationResponse[], next: readonly AccountNotificationResponse[]): readonly AccountNotificationResponse[] {
  const byId = new Map(current.map((item) => [item.notificationId, item]));
  next.forEach((item) => byId.set(item.notificationId, item));
  return [...byId.values()];
}

function notificationErrorMessage(error: unknown): string {
  if (!(error instanceof AccountNotificationApiError)) return "받은 소식을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.";
  return error.message;
}

function CenteredState({ children, label, loading = false }: { readonly children?: React.ReactNode; readonly label: string; readonly loading?: boolean }) {
  return (
    <section className="mx-auto mt-16 w-full max-w-[560px] rounded-2xl bg-grayscale-50 px-8 py-12 text-center">
      {loading ? <span aria-hidden className="mx-auto mb-5 block size-9 animate-spin rounded-full border-4 border-primary-200 border-t-primary-400" /> : null}
      <p className="type-body-6 text-grayscale-700">{label}</p>
      {children ? <div className="mt-6">{children}</div> : null}
    </section>
  );
}
