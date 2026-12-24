import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

const root = fileURLToPath(new URL("../../../", import.meta.url));
let vite, cacheDir, framePage;

before(async () => {
  cacheDir = await mkdtemp(path.join(tmpdir(), "mate-mail-preview-"));
  vite = await createServer({
    root, cacheDir, appType: "custom", logLevel: "silent", server: { middlewareMode: true },
    resolve: { alias: { "@": path.join(root, "src"), "next/image": "virtual:mail-image", "next/link": "virtual:mail-link" } },
    plugins: [{
      name: "mail-preview", enforce: "pre",
      resolveId(id) { if (id.startsWith("virtual:mail-")) return "\0" + id; },
      load(id) {
        if (id === "\0virtual:mail-image") return 'import React from "react"; export default function Image({unoptimized, ...props}) { return React.createElement("img", props); }';
        if (id === "\0virtual:mail-link") return 'export default "a"';
      },
    }],
  });
  ({ default: framePage } = await vite.ssrLoadModule("/src/app/preview/frames/[frameId]/page.preview.tsx"));
});

after(async () => {
  await vite?.close();
  if (cacheDir) await rm(cacheDir, { recursive: true, force: true });
});

async function openFrame(frameId) {
  const page = await framePage({ params: Promise.resolve({ frameId }) });
  return JSDOM.fragment(renderToStaticMarkup(page));
}

test("가입 메일에서 가입 배너와 인증번호, 유효 시간을 확인한다", async () => {
  const mail = await openFrame("2673-97736");
  assert.equal(mail.querySelector("h1").textContent, "[메이트] 회원가입 이메일 인증");
  assert.ok(mail.querySelector('img[src="/images/mail/signup-body.png"]'));
  assert.match(mail.textContent, /1234.*10분간 유효/);
});

test("맞춤 공고 메일에서 공고와 목록으로 가는 링크를 확인한다", async () => {
  const mail = await openFrame("2673-97832");
  assert.match(mail.querySelector("h1").textContent, /나에게 딱 맞는 공고/);
  assert.ok(mail.querySelector('img[src="/images/mail/matched-bids.png"]'));
  assert.match(mail.querySelector("table").textContent, /R25BK01252718-000/);
  assert.equal(mail.querySelector('a[href="/preview/bids"]').textContent, "맞춤공고 확인하기");
});

for (const [id, banner] of [["2672-97007", "signup"], ["2675-97912", "matched-bids"]]) {
  test(`${id}에서 메일 본문 없이 ${banner} 배너만 보인다`, async () => {
    const frame = await openFrame(id);
    assert.equal(frame.textContent.trim(), "");
    assert.deepEqual([...frame.querySelectorAll("img")].map(image => image.src), [`/images/mail/${banner}.png`]);
  });
}
