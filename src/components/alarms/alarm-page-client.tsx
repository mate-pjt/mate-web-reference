"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "@/lib/fixture-aware-router";

import { Button, ButtonLink } from "@/components/ui/button";
import { FigmaPageHeading, FigmaToast, PageTopButton } from "@/components/ui/figma-page";
import type {
  AccountNotificationPageResponse,
  AccountNotificationResponse,
} from "@/data/notifications/api-types";
import {
  AccountNotificationApiError,
  deleteMyNotifications,
  getMyNotifications,
  markMyNotificationRead,
} from "@/data/notifications/client";
import { useAuthSession } from "@/features/auth/session/auth-session-provider";
import { useNotificationRealtime } from "@/features/notifications/notification-realtime-provider";

import { AlarmEmpty } from "./alarm-empty";
import { AlarmListItem, notificationActionPath } from "./alarm-list-item";

const PAGE_SIZE = 20;

type DeleteFeedback =
  | { kind: "success"; accountId: number; message: string }
  | { kind: "delete" | "refresh"; message: string };

export function AlarmPageClient() {
  const router = useRouter();
  const { authentication, status } = useAuthSession();
  const { requestResync, resyncRevision } = useNotificationRealtime();
  const authenticationRef = useRef(authentication);
  const latestLoadRef = useRef(0);
  const latestReadRef = useRef(0);
  const latestDeleteRef = useRef(0);
  const deletingRef = useRef(false);
  const observedRevisionRef = useRef(resyncRevision);
  const resyncRevisionRef = useRef(resyncRevision);
  const loadingRef = useRef(false);
  const loadedPageRef = useRef(0);
  const nextPageRef = useRef<HTMLDivElement>(null);
  const [notifications, setNotifications] = useState<readonly AccountNotificationResponse[]>([]);
  const [pageResult, setPageResult] = useState<AccountNotificationPageResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [readPendingId, setReadPendingId] = useState<number | null>(null);
  const [readError, setReadError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState<number[]>([]);
  const [allSelected, setAllSelected] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteFeedback, setDeleteFeedback] = useState<DeleteFeedback | null>(null);
  const [failedLoad, setFailedLoad] = useState({ page: 0, append: false });

  useEffect(() => {
    authenticationRef.current = authentication;
  }, [authentication]);

  useEffect(() => {
    resyncRevisionRef.current = resyncRevision;
  }, [resyncRevision]);

  useEffect(() => {
    if (deleteFeedback?.kind !== "success") return;
    const timer = window.setTimeout(() => {
      setDeleteFeedback(current => current === deleteFeedback ? null : current);
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [deleteFeedback]);

  const load = useCallback(async (page: number, append: boolean) => {
    const currentAuthentication = authenticationRef.current;
    if (!currentAuthentication || deletingRef.current || (append && loadingRef.current)) return false;
    const requestId = ++latestLoadRef.current;
    loadingRef.current = true;
    setLoading(true);
    setLoadError(null);
    try {
      // Resync every loaded page so a new arrival cannot collapse the list or skip a page.
      let refreshed: readonly AccountNotificationResponse[] = [];
      for (let pageIndex = append ? page : 0; pageIndex <= page; pageIndex += 1) {
        const next = await getMyNotifications(currentAuthentication.accessToken, pageIndex, PAGE_SIZE);
        if (requestId !== latestLoadRef.current) return false;
        refreshed = mergeNotifications(refreshed, next.content);
        if (append || pageIndex === page || pageIndex + 1 >= next.totalPages) {
          loadedPageRef.current = next.page;
          setPageResult(next);
          setDeleteFeedback(current => current?.kind === "refresh" ? null : current);
          setNotifications((current) => append ? mergeNotifications(current, refreshed) : refreshed);
          return next;
        }
      }
      return false;
    } catch (cause) {
      if (requestId !== latestLoadRef.current) return false;
      setFailedLoad({ page, append });
      setLoadError(notificationErrorMessage(cause));
      return false;
    } finally {
      if (requestId === latestLoadRef.current) {
        loadingRef.current = false;
        setLoading(false);
      }
    }
  }, []);

  const accountId = authentication?.account.id ?? null;

  useEffect(() => {
    // 계정·로그인 상태가 바뀌는 즉시 이전 계정의 진행 중인 REST 응답을 무효화한다.
    latestLoadRef.current += 1;
    latestReadRef.current += 1;
    latestDeleteRef.current += 1;
    deletingRef.current = false;
    loadingRef.current = false;
    loadedPageRef.current = 0;
    if (status !== "authenticated" || accountId === null) {
      void Promise.resolve().then(() => {
        setDeleting(false);
        setDeleteFeedback(null);
        setAllSelected(false);
        setReadPendingId(null);
        setReadError(null);
      });
      return;
    }
    observedRevisionRef.current = resyncRevisionRef.current;
    void Promise.resolve().then(() => {
      setDeleting(false);
      setDeleteFeedback(null);
      setAllSelected(false);
      setReadPendingId(null);
      setReadError(null);
      setNotifications([]);
      setPageResult(null);
      setEditing(false);
      setSelected([]);
      return load(0, false);
    });
    return () => {
      latestLoadRef.current += 1;
      latestReadRef.current += 1;
      latestDeleteRef.current += 1;
    };
  }, [accountId, load, status]);

  useEffect(() => {
    if (status !== "authenticated" || accountId === null) {
      observedRevisionRef.current = resyncRevision;
      return;
    }
    if (deleting || observedRevisionRef.current === resyncRevision) return;
    observedRevisionRef.current = resyncRevision;
    void load(loadedPageRef.current, false);
  }, [accountId, load, resyncRevision, status, deleting]);

  const hasMore = !!pageResult && pageResult.page + 1 < pageResult.totalPages;
  useEffect(() => {
    const sentinel = nextPageRef.current;
    if (!sentinel || !hasMore || deleting || loading || loadError || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) void load(loadedPageRef.current + 1, true);
    }, { rootMargin: "200px" });
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, load, loadError, loading, deleting, notifications.length]);

  async function markRead(notificationId: number) {
    const currentAuthentication = authenticationRef.current;
    if (!currentAuthentication || deletingRef.current || readPendingId !== null) return false;
    const requestId = ++latestReadRef.current;
    setReadPendingId(notificationId);
    setReadError(null);
    try {
      const updated = await markMyNotificationRead(currentAuthentication.accessToken, notificationId);
      if (requestId !== latestReadRef.current) return false;
      setNotifications((current) => current.map((item) => item.notificationId === updated.notificationId ? updated : item));
      setPageResult((current) => current ? { ...current, unreadCount: Math.max(0, current.unreadCount - 1) } : current);
      requestResync();
      return true;
    } catch (cause) {
      if (requestId !== latestReadRef.current) return false;
      setReadError(notificationErrorMessage(cause));
      return false;
    } finally {
      if (requestId === latestReadRef.current) setReadPendingId(null);
    }
  }

  async function openNotification(notification: AccountNotificationResponse) {
    if (notification.readAt === null && !await markRead(notification.notificationId)) return;
    const target = notificationActionPath(notification);
    if (target) router.push(target);
  }
  function toggleSelected(id: number) {
    if (deletingRef.current) return;
    if (allSelected) {
      // 계정 전체 선택에서 한 건을 빼면 현재 불러온 항목들의 명시적 선택으로 전환한다.
      setAllSelected(false);
      setSelected(notifications.map(item => item.notificationId).filter(value => value !== id));
    } else {
      setSelected(current => current.includes(id) ? current.filter(value => value !== id) : [...current, id]);
    }
  }

  async function deleteSelected() {
    const currentAuthentication = authenticationRef.current;
    if (!currentAuthentication || deletingRef.current || (!allSelected && selected.length === 0)) return;
    const requestId = ++latestDeleteRef.current;
    const stillCurrent = () => requestId === latestDeleteRef.current && authenticationRef.current?.account.id === currentAuthentication.account.id;
    const loadedDepth = loadedPageRef.current;
    const ids = [...selected];
    // 삭제 전 목록/읽음 응답은 폐기한다. 실시간 재조회도 삭제 도중 시작하지 않는다.
    latestLoadRef.current += 1;
    latestReadRef.current += 1;
    loadingRef.current = false;
    deletingRef.current = true;
    setLoading(false);
    setReadPendingId(null);
    setReadError(null);
    setDeleting(true);
    setDeleteFeedback(null);
    let acknowledged = false;
    let completed = false;
    try {
      const batches = allSelected ? [null] : Array.from({ length: Math.ceil(ids.length / 1000) }, (_, index) => ids.slice(index * 1000, (index + 1) * 1000));
      for (const batch of batches) {
        const result = await deleteMyNotifications(currentAuthentication.accessToken, batch === null ? { scope: "ALL" } : { scope: "SELECTED", notificationIds: batch });
        if (!stillCurrent()) return;
        acknowledged = true;
        const deleted = new Set(batch);
        setNotifications(current => batch === null ? [] : current.filter(item => !deleted.has(item.notificationId)));
        setSelected(current => batch === null ? [] : current.filter(id => !deleted.has(id)));
        setPageResult(current => current ? { ...current, unreadCount: result.unreadCount } : current);
      }
      completed = true;
      setAllSelected(false);
    } catch (cause) {
      if (!stillCurrent()) return;
      const message = cause instanceof AccountNotificationApiError ? cause.message : "삭제 결과를 확인하지 못했습니다.";
      setDeleteFeedback({ kind: "delete", message: `${acknowledged ? "일부 소식을 삭제했습니다. 남은 선택은 다시 삭제할 수 있어요. " : "소식을 삭제하지 못했거나 응답을 확인하지 못했습니다. 선택을 유지합니다. "}${message}` });
    } finally {
      if (stillCurrent()) {
        deletingRef.current = false;
        // offset이 당겨진 목록을 첫 페이지부터 채우고 새 총수에 맞춰 다음 cursor를 잡는다.
        const refreshed = await load(loadedDepth, false);
        if (stillCurrent()) {
          if (completed && refreshed) {
            setEditing(false);
            setDeleteFeedback({
              kind: "success",
              accountId: currentAuthentication.account.id,
              message: refreshed.totalElements > 0 ? "선택한 소식을 삭제했어요!" : "소식을 삭제했어요!",
            });
          } else if (completed) {
            setDeleteFeedback({ kind: "refresh", message: "삭제는 완료됐지만 목록을 다시 불러오지 못했습니다. 다시 불러오기를 눌러 주세요." });
          }
          setDeleting(false);
          requestResync();
        }
      }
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
  const deleteError = deleteFeedback?.kind === "success" ? null : deleteFeedback;
  const toast = deleteFeedback?.kind === "success" && deleteFeedback.accountId === accountId
    ? <FigmaToast className="bg-[#212529]!">{deleteFeedback.message}</FigmaToast>
    : null;
  if (notifications.length === 0 && loadError) {
    return <CenteredState label={deleteError?.message ?? loadError}><Button onClick={() => void load(loadedPageRef.current, false)} size="lg">다시 불러오기</Button></CenteredState>;
  }
  if (notifications.length === 0 && !deleting && (!loading || toast)) return <><AlarmEmpty />{toast}</>;

  return (
    <>
    <section aria-label="받은 소식 목록" className="mx-auto w-[calc(100%-40px)] max-w-[1180px] pb-16 pt-[30px] min-[1600px]:-translate-x-[6px]" id="alarms-page-top">
      <FigmaPageHeading title="메이트가 사장님의 소식을 가져왔어요!" description="메이트의 소식, 입찰 소식 사장님의 모든 소식을 한 곳에서" />
      <p className="sr-only" aria-live="polite">읽지 않은 소식이 {pageResult.unreadCount}개 있습니다.</p>
      <div className="mb-6 mt-8 flex h-[38px] items-center justify-between">
        {editing ? <button type="button" aria-label="계정의 모든 소식 선택 또는 해제" disabled={deleting} onClick={() => { setAllSelected(!allSelected); setSelected([]); }} className="h-[38px] w-[88px] rounded-lg border border-grayscale-200 text-base font-semibold leading-[22px] text-grayscale-700">{allSelected ? "전체해제" : "전체선택"}</button> : <span />}
        <div className="flex gap-2">{editing ? <><button type="button" disabled={deleting || (!allSelected && selected.length === 0)} aria-busy={deleting} onClick={() => void deleteSelected()} className="h-[38px] w-[60px] rounded-lg bg-[#ffebee] text-base font-semibold leading-[22px] text-[#ee2f3f] disabled:opacity-40">삭제</button><button type="button" disabled={deleting} onClick={() => { setEditing(false); setSelected([]); setAllSelected(false); setDeleteFeedback(null); }} className="h-[38px] w-[60px] rounded-lg bg-primary-400 text-base font-semibold leading-[22px] text-white">완료</button></> : <button type="button" onClick={() => setEditing(true)} className="h-[38px] w-[60px] rounded-lg bg-grayscale-50 text-base font-semibold leading-[22px] text-grayscale-700">편집</button>}</div>
      </div>
      <div>
        {deleteError ? <p role="alert" className="rounded-lg bg-[#fff4f4] px-4 py-3 type-body-8 text-[#c63f3f]">{deleteError.message}</p> : null}
        {readError ? <p aria-live="polite" className="rounded-lg bg-[#fff4f4] px-4 py-3 type-body-8 text-[#c63f3f]">{readError}</p> : null}
        <ul aria-label="받은 소식" className="flex flex-col">
          {notifications.map((notification, index) => (
            <li key={notification.notificationId}>
              <AlarmListItem
                index={index}
                notification={notification}
                onRead={() => void openNotification(notification)}
                pending={deleting || readPendingId === notification.notificationId}
                editing={editing}
                striped={!toast}
                selected={allSelected || selected.includes(notification.notificationId)}
                onSelect={() => toggleSelected(notification.notificationId)}
              />
            </li>
          ))}
        </ul>

        {loadError ? <div className="mt-6 text-center"><p role="alert" className="mb-3 type-body-8 text-[#c63f3f]">{loadError}</p><Button disabled={loading} onClick={() => void load(failedLoad.page, failedLoad.append)} variant="outline">다시 불러오기</Button></div> : null}
        {hasMore ? <div ref={nextPageRef} data-testid="notification-next-page" className="h-1" /> : null}
        {loading ? <p role="status" className="py-4 text-center text-sm text-grayscale-600">소식을 불러오고 있어요.</p> : null}
      </div>
    </section>
    {toast ?? <PageTopButton />}
    </>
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
