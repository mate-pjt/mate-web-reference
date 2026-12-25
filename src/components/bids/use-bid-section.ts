"use client";

import { useEffect, useEffectEvent, useState } from "react";

export type Resource<T> = {
  readonly data: T | null;
  readonly loading: boolean;
  readonly error: boolean;
  readonly retry: () => void;
};

export function useBidSection<T>(
  key: string,
  loader: (signal: AbortSignal) => Promise<T>,
  enabled = true,
): Resource<T> {
  const loadLatest = useEffectEvent(loader);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{
    data: T | null;
    error: boolean;
    key: string | null;
    attempt: number;
  }>({
    data: null,
    error: false,
    key: null,
    attempt: -1,
  });

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    loadLatest(controller.signal).then(
      (data) => { if (!controller.signal.aborted) setState({ data, error: false, key, attempt }); },
      (error: unknown) => {
        if (controller.signal.aborted || (error instanceof DOMException && error.name === "AbortError")) return;
        // 다시 시도가 실패하면 읽어 둔 값을 유지하되, 다른 공고나 분류의 값은 넘겨받지 않는다.
        setState((current) => ({ data: current.key === key ? current.data : null, error: true, key, attempt }));
      },
    );
    return () => controller.abort();
  }, [attempt, enabled, key]);

  if (!enabled) {
    return { data: null, loading: false, error: false, retry: () => undefined };
  }

  const currentRequestSettled = state.key === key && state.attempt === attempt;

  return {
    data: state.key === key ? state.data : null,
    loading: !currentRequestSettled,
    error: currentRequestSettled && state.error,
    retry: () => setAttempt((value) => value + 1),
  };
}
