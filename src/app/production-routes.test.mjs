import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readdir } from "node:fs/promises";
import { createRequire } from "node:module";
import test from "node:test";

// 빌드할 때 어떤 파일이 화면 경로가 되는지 정하는 Next.js 함수를 그대로 쓴다.
const { createValidFileMatcher } = createRequire(import.meta.url)("next/dist/server/lib/find-page-file.js");
const appFiles = (await readdir("src/app", { recursive: true })).map((file) => file.replaceAll("\\", "/"));
const previewOnly = /^(preview|my\/preview|fixtures)\//;

async function routesFor(nodeEnv) {
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = nodeEnv;
  try {
    const { default: config } = await import(`../../next.config.ts?env=${nodeEnv}`);
    const matcher = createValidFileMatcher(config.pageExtensions ?? ["tsx", "ts", "jsx", "js"], "");
    return appFiles.filter((file) => matcher.isAppRouterPage(file) || matcher.isAppLayoutPage(file));
  } finally {
    if (previous === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous;
  }
}

test("운영 빌드에는 미리보기 경로가 없고 제품 경로는 그대로 있다", async () => {
  const routes = await routesFor("production");
  assert.deepEqual(routes.filter((file) => previewOnly.test(file)), [], "미리보기 파일 이름은 page.preview.tsx, route.preview.ts로 끝나야 한다");
  for (const file of ["layout.tsx", "page.tsx", "my/page.tsx", "bids/[bidId]/page.tsx"]) assert.ok(routes.includes(file), file);
});

test("개발 서버에서는 미리보기 경로가 모두 열린다", async () => {
  const routes = (await routesFor("development")).filter((file) => previewOnly.test(file)).map((file) => file.replace(/\/(page|route|layout)\..+$/, " $1"));
  for (const route of [
    "preview layout", "preview page", "preview/[...screen] page", "preview/company-merge page",
    "preview/frames/[frameId] page", "preview/live/[[...screen]] page", "my/preview page",
    "fixtures/company-certificate.pdf route", "fixtures/company-certificate/download route", "fixtures/bid-attachments/[bidNoticeId]/[attachmentId] route",
  ]) assert.ok(routes.includes(route), route);
});

test("미리보기 샘플 파일은 정적 파일로 공개되지 않는다", () => {
  // public 아래 파일은 경로 설정과 관계없이 운영에서 그대로 내려간다.
  assert.equal(existsSync("public/fixtures"), false);
});
