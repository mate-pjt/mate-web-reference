export const BROWSER_SESSION_MUTATION_LOCK_NAME =
  "mate.browser-session-cookie-mutation";

export type BrowserSessionLockManager = {
  request<T>(
    name: string,
    options: { readonly mode: "exclusive" },
    callback: () => Promise<T>,
  ): Promise<T>;
};

let fallbackMutationQueue: Promise<void> = Promise.resolve();

function browserLockManager(): BrowserSessionLockManager | undefined {
  if (typeof navigator === "undefined") return undefined;

  return (navigator as Navigator & { locks?: BrowserSessionLockManager }).locks;
}

function withInTabFallbackLock<T>(mutation: () => Promise<T>): Promise<T> {
  const result = fallbackMutationQueue.then(mutation, mutation);
  fallbackMutationQueue = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

/**
 * refresh/logout처럼 같은 cookie를 변경하는 요청을 직렬화한다.
 * Web Locks가 있으면 동일 origin의 모든 탭을, 없으면 현재 탭의 호출만 보호한다.
 */
export function withBrowserSessionMutationLock<T>(
  mutation: () => Promise<T>,
  lockManager: BrowserSessionLockManager | undefined = browserLockManager(),
): Promise<T> {
  if (!lockManager) return withInTabFallbackLock(mutation);

  return lockManager.request(
    BROWSER_SESSION_MUTATION_LOCK_NAME,
    { mode: "exclusive" },
    mutation,
  );
}
