import { formatCompanyDate } from "../shared/company-date.ts";
import { readLosslessJson } from "../shared/lossless-json.ts";
import type { CommonResponse } from "@/data/auth/api-types";
import type { NewsArticle, NewsCategory, NewsSummary } from "./reader";

// 로그인 없이 읽는 공개 API라 인증 복구(authenticatedFetch)와 쿠키를 쓰지 않는다.
const DEFAULT_API_BASE_URL = "http://localhost:8080";

/** Backend가 준 다음 페이지 커서. 다음 요청에 값을 그대로 돌려보낸다. */
export type NewsCursor = { readonly publishedAt: string; readonly id: number | string };
export type NewsPage = { readonly items: readonly NewsSummary[]; readonly nextCursor: NewsCursor | null };

type NewsItemResponse = { id: number | string; category: NewsCategory; title: string; summary: string; publishedAt: string };
type NewsPageResponse = { items: NewsItemResponse[]; nextCursor: NewsCursor | null };
type NewsDetailResponse = NewsItemResponse & { body: string };

export class NewsApiError extends Error {
  readonly status: number;
  readonly code?: string;
  constructor(status: number, code?: string) {
    super(code ?? `NEWS_HTTP_${status}`);
    this.name = "NewsApiError";
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, signal?: AbortSignal): Promise<T> {
  const baseUrl = process.env.NEXT_PUBLIC_MATE_API_BASE_URL ?? DEFAULT_API_BASE_URL;
  const response = await fetch(`${baseUrl.replace(/\/$/, "")}/api/v1/news${path}`, { signal, cache: "no-store", credentials: "omit", headers: { Accept: "application/json" } });
  const body = await readLosslessJson<CommonResponse<T>>(response).catch(() => undefined);
  if (!response.ok || !body?.isSuccess || body.data === undefined) throw new NewsApiError(response.status, body?.code);
  return body.data;
}

/** 발행 시각을 한국 시간 기준 `YYYY.MM.DD`로 보여 준다. */
function toSummary(item: NewsItemResponse): NewsSummary {
  return { id: String(item.id), type: item.category, date: formatCompanyDate(item.publishedAt).replaceAll("-", "."), title: item.title, summary: item.summary };
}

/** 분류를 생략하면 전체를 읽는다. 분류를 바꿀 때는 커서 없이 처음부터 다시 읽는다. */
export async function getNewsPage(category: NewsCategory | undefined, cursor: NewsCursor | null, signal?: AbortSignal): Promise<NewsPage> {
  const query = new URLSearchParams();
  if (category) query.set("category", category);
  if (cursor) { query.set("afterPublishedAt", cursor.publishedAt); query.set("afterId", String(cursor.id)); }
  const page = await request<NewsPageResponse>(query.size ? `?${query}` : "", signal);
  return { items: page.items.map(toSummary), nextCursor: page.nextCursor };
}

/**
 * 발행 중인 글만 돌려준다. 임시저장·게시 중단·없는 글은 404(NEWS002)다.
 * body는 CommonMark 원문이지만 이번 범위는 텍스트만 보여 주므로 빈 줄 기준 문단으로만 나누고 HTML·마크다운은 해석하지 않는다.
 * 문단 안의 한 줄 줄바꿈은 그대로 두고 화면(`whitespace-pre-line`)에서 줄을 바꿔 보여 준다.
 */
export async function getNewsArticle(id: string, signal?: AbortSignal): Promise<NewsArticle> {
  const article = await request<NewsDetailResponse>(`/${encodeURIComponent(id)}`, signal);
  return { ...toSummary(article), paragraphs: article.body.split(/\r?\n[ \t]*\r?\n/).map(text => text.trim()).filter(Boolean) };
}
