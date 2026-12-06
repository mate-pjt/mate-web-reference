"use client";
import { useEffect, useRef, useState } from "react";
import { ActionButton } from "@/components/ui/reference-controls";
import { getNewsPage, type NewsCursor } from "@/data/news/client";
import type { NewsSummary } from "@/data/news/reader";
import { NewsFeed, type NewsTab } from "./news-feed";

type Status = "loading" | "ready" | "error";
const message = "py-16 text-center text-base font-medium leading-[22px] text-grayscale-600";

/**
 * /news 목록: GET /api/v1/news?category=&afterPublishedAt=&afterId= 를 브라우저에서 읽는다.
 * 탭(전체/업데이트/공지사항)을 바꾸면 커서 없이 첫 페이지부터, "더 보기"는 응답의 nextCursor로 이어 읽는다.
 */
export function NewsListClient() {
  const [tab, setTab] = useState<NewsTab>("ALL");
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<Status>("loading");
  const [items, setItems] = useState<readonly NewsSummary[]>([]);
  const [cursor, setCursor] = useState<NewsCursor | null>(null);
  const [more, setMore] = useState<"idle" | "loading" | "error">("idle");
  const moreRequest = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    getNewsPage(tab === "ALL" ? undefined : tab, null, controller.signal)
      .then(page => { if (controller.signal.aborted) return; setItems(page.items); setCursor(page.nextCursor); setStatus("ready"); })
      .catch(() => { if (!controller.signal.aborted) setStatus("error"); });
    // 탭이 바뀌면 이전 탭의 첫 페이지·다음 페이지 응답을 화면에 넣지 않는다.
    return () => { controller.abort(); moreRequest.current?.abort(); };
  }, [tab, attempt]);

  function reload(next: NewsTab) { setTab(next); setStatus("loading"); setItems([]); setCursor(null); setMore("idle"); setAttempt(value => value + 1); }
  function loadMore() {
    if (!cursor || moreRequest.current) return;
    const controller = new AbortController(); moreRequest.current = controller; setMore("loading");
    getNewsPage(tab === "ALL" ? undefined : tab, cursor, controller.signal)
      .then(page => { if (controller.signal.aborted) return; setItems(previous => [...previous, ...page.items]); setCursor(page.nextCursor); setMore("idle"); })
      .catch(() => { if (!controller.signal.aborted) setMore("error"); })
      .finally(() => { if (moreRequest.current === controller) moreRequest.current = null; });
  }

  return <NewsFeed articles={items} tab={tab} onTabChange={reload}>
    {status === "loading" ? <p className={message}>소식을 불러오고 있어요.</p>
      : status === "error" ? <div role="alert" className={message}>소식을 불러오지 못했어요.<ActionButton className="ml-3" tone="secondary" onClick={() => reload(tab)}>다시 시도</ActionButton></div>
      : !items.length ? <p className={message}>아직 소식이 없어요.</p>
      : more === "error" ? <div role="alert" className={message}>다음 소식을 불러오지 못했어요.<ActionButton className="ml-3" tone="secondary" onClick={loadMore}>다시 시도</ActionButton></div>
      : cursor ? <ActionButton className="mx-auto mt-8 block" tone="secondary" disabled={more === "loading"} onClick={loadMore}>더 보기</ActionButton>
      : null}
  </NewsFeed>;
}
