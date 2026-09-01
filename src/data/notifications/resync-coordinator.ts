export type NotificationResyncCoordinator = {
  readonly request: () => void;
  readonly dispose: () => void;
};

/**
 * 짧은 시간에 겹친 WebSocket 신호를 한 번의 REST 재조회로 합치고, 조회 중 도착한 신호는 마지막 한 번 더 실행한다.
 *
 * @param synchronize DB 원본 REST 조회 한 회차
 * @return 신호 요청과 계정 session 종료를 제어하는 coordinator
 */
export function createNotificationResyncCoordinator(
  synchronize: () => Promise<void>,
): NotificationResyncCoordinator {
  let disposed = false;
  let running = false;
  let scheduled = false;
  let pending = false;

  async function drain() {
    scheduled = false;
    if (disposed || running) return;

    running = true;
    try {
      do {
        pending = false;
        await synchronize();
      } while (pending && !disposed);
    } finally {
      running = false;
    }
  }

  return {
    request() {
      if (disposed) return;
      pending = true;
      if (running || scheduled) return;
      scheduled = true;
      queueMicrotask(() => void drain());
    },
    dispose() {
      disposed = true;
      pending = false;
    },
  };
}
