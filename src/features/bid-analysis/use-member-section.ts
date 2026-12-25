"use client";

import { useBidSection } from "@/components/bids/use-bid-section";
import { useAuthSession } from "@/features/auth/session/auth-session-provider";

/** 로그인해야 볼 수 있는 분석을 읽는다. 로그인 전에는 요청하지 않고, 계정이 바뀌면 앞 계정의 값을 넘겨받지 않는다. */
export function useMemberSection<T>(key: string, load: (accessToken: string, signal: AbortSignal) => Promise<T>, enabled = true) {
  const { authentication } = useAuthSession();
  return useBidSection(`${authentication?.account.id}:${key}`, (signal) => load(authentication!.accessToken, signal), enabled && Boolean(authentication));
}
