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

/** 공개 글의 CommonMark 원문을 그대로 전달한다. 미발행·게시 중단·없는 글은 404(NEWS002)다. */
export async function getNewsArticle(id: string, signal?: AbortSignal): Promise<NewsArticle> {
  const article = await request<NewsDetailResponse>(`/${encodeURIComponent(id)}`, signal);
  return { ...toSummary(article), body: article.body };
}
