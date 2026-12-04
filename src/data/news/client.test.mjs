import assert from "node:assert/strict";
import test from "node:test";
import { getNewsArticle, getNewsPage, NewsApiError } from "./client.ts";

const ok = data => Response.json({ isSuccess: true, data, code: "COMMON200", message: "OK" });

test("목록은 분류와 커서를 쿼리로 보내고 카드에 쓸 필드만 한국 날짜로 바꾼다", async t => {
  const urls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    urls.push(new URL(url));
    assert.equal(options.credentials, undefined);
    return ok({ items: [{ id: 7, category: "NOTICE", title: "공지", summary: "요약", publishedAt: "2026-12-03T16:30:00Z" }], nextCursor: { publishedAt: "2026-12-03T16:30:00Z", id: 7 } });
  });
  const first = await getNewsPage(undefined, null);
  assert.deepEqual(first.items, [{ id: "7", type: "NOTICE", date: "2026.12.04", title: "공지", summary: "요약" }]);
  await getNewsPage("NOTICE", first.nextCursor);
  assert.equal(urls[0].pathname, "/api/v1/news");
  assert.equal(urls[0].search, "");
  assert.equal(urls[1].searchParams.get("category"), "NOTICE");
  assert.equal(urls[1].searchParams.get("afterPublishedAt"), "2026-12-03T16:30:00Z");
  assert.equal(urls[1].searchParams.get("afterId"), "7");
});

test("상세 본문은 빈 줄 기준 문단으로만 나누고 HTML을 해석하지 않는다", async t => {
  t.mock.method(globalThis, "fetch", async () => ok({ id: 3, category: "UPDATE", title: "제목", summary: "요약", body: "첫 문단\n같은 문단\n\n  \n<b>둘째</b>\r\n\r\n", publishedAt: "2026-05-24T00:00:00+09:00" }));
  const article = await getNewsArticle("3");
  assert.equal(article.date, "2026.05.24");
  assert.deepEqual(article.paragraphs, ["첫 문단\n같은 문단", "<b>둘째</b>"]);
});

test("미발행·없는 글은 404 오류로 구분된다", async t => {
  t.mock.method(globalThis, "fetch", async () => Response.json({ isSuccess: false, code: "NEWS002", message: "없음" }, { status: 404 }));
  await assert.rejects(getNewsArticle("99"), error => error instanceof NewsApiError && error.status === 404 && error.code === "NEWS002");
});
