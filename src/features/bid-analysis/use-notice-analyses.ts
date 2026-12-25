"use client";

import { useState } from "react";
import { loadBidNoticeAnalyses, type BidNoticeAnalysis } from "@/data/bid-analysis/notice-analysis";
import { useAuthSession } from "@/features/auth/session/auth-session-provider";
import { useMemberSection } from "./use-member-section";

/** 화면에 보이는 공고들의 분석을 읽는다. 목록이 늘어나거나 일부를 못 읽어도 읽은 값은 그대로 두고, 아직 못 읽은 공고만 다시 묻는다. */
export function useNoticeAnalyses(bidNoticeIds: readonly number[]) {
  const accountId = useAuthSession().authentication?.account.id;
  const [read, setRead] = useState<{ readonly accountId?: number; readonly analyses: ReadonlyMap<number, BidNoticeAnalysis> }>({ analyses: new Map() });
  const analyses = new Map([...(read.accountId === accountId ? read.analyses : [])].filter(([id]) => bidNoticeIds.includes(id)));
  const unread = bidNoticeIds.filter((id) => !analyses.has(id));
  const { error, retry } = useMemberSection(`notice-analyses:${unread.join(",")}`, async (accessToken, signal) => {
    const loaded = await loadBidNoticeAnalyses(accessToken, unread, signal);
    signal.throwIfAborted();
    setRead({ accountId, analyses: new Map([...analyses, ...loaded.analyses]) });
    if (loaded.failure) throw loaded.failure.reason;
  }, unread.length > 0);
  return { analyses, failed: error, retry };
}
