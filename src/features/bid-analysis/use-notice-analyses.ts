"use client";

import { useState } from "react";
import { loadBidNoticeAnalyses, type BidNoticeAnalysis } from "@/data/bid-analysis/notice-analysis";
import { useAuthSession } from "@/features/auth/session/auth-session-provider";
import { useMemberSection } from "./use-member-section";

/** 화면에 보이는 공고들의 분석을 읽는다. 같은 목록(list)이 늘어나거나 일부를 못 읽으면 읽은 값은 두고 못 읽은 공고만 묻고, 목록을 새로 받으면 모두 다시 읽는다. */
export function useNoticeAnalyses(list: unknown, bidNoticeIds: readonly number[]) {
  const accountId = useAuthSession().authentication?.account.id;
  const [read, setRead] = useState<{ readonly list: unknown; readonly accountId?: number; readonly turn: number; readonly analyses: ReadonlyMap<number, BidNoticeAnalysis> }>({ list, accountId, turn: 0, analyses: new Map() });
  if (read.list !== list || read.accountId !== accountId) setRead({ list, accountId, turn: read.turn + 1, analyses: new Map() });
  const unread = bidNoticeIds.filter((id) => !read.analyses.has(id));
  const { error, retry } = useMemberSection(`notice-analyses:${read.turn}:${unread.join(",")}`, async (accessToken, signal) => {
    const loaded = await loadBidNoticeAnalyses(accessToken, unread, signal);
    setRead((current) => (current.turn === read.turn ? { ...current, analyses: new Map([...current.analyses, ...loaded.analyses]) } : current));
    if (loaded.failure) throw loaded.failure.reason;
  }, unread.length > 0);
  return { analyses: read.analyses, failed: error, retry };
}
