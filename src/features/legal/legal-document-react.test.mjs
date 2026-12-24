import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import React, { act } from "react";
import { createServer } from "vite";

const project = fileURLToPath(new URL("../../../", import.meta.url));
let dom, vite, cacheDir, createRoot, LegalDocumentPage, generateMetadata, HomeLanding, SettingsScreen;

const terms = [
  { code: "PRIVACY_POLICY", version: "v1", title: "개인정보 처리방침", content: "처리방침 안내 문구\n\n제1조 (처리 목적)\n본문" },
  { code: "TERMS_OF_SERVICE", version: "v3", title: "서비스 이용약관", content: "제1조 (목적)\n   - 들여쓴 줄\n<b>굵게</b> & **강조**" },
];

before(async () => {
  dom = new JSDOM("<body></body>", { url: "http://localhost/" });
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true });
  ({ createRoot } = await import("react-dom/client"));
  const stubs = {
    "next/navigation": `
      export function notFound() { throw new Error("NEXT_NOT_FOUND"); }
      export function usePathname() { return window.location.pathname; }
      export function useRouter() { return { refresh: () => { globalThis.__legalRefreshes += 1; } }; }
    `,
    "@/components/ui/figma-image": "export default function Image() { return null; }",
    "@/components/ui/fixture-link": 'import React from "react"; export default function Link({children, ...props}) { return React.createElement("a", props, children); }',
    "@/components/my-page-shell": "export function MyPageShell({children}) { return children; }",
    "@/components/home/home-hero": "export function HomeHero() { return null; }",
    "./home-hero": "export function HomeHero() { return null; }",
    "./home-auth-cta": "export function HomeAuthCta() { return null; }",
    "@/features/auth/session/auth-session-provider": "export function useAuthSession() { return { authentication: null, logout: async () => {} }; }",
    "./feedback-panel": "export function FeedbackPanel() { return null; }",
    "./service-version-info": 'import React from "react"; export function ServiceVersionInfo() { return React.createElement("span", null, "버전 안내"); }',
  };
  cacheDir = await mkdtemp(path.join(tmpdir(), "mate-legal-"));
  vite = await createServer({
    root: project, cacheDir, appType: "custom", logLevel: "silent", server: { middlewareMode: true },
    resolve: { alias: [
      ...Object.keys(stubs).map(find => ({ find, replacement: "virtual:" + find })),
      { find: "@", replacement: path.join(project, "src") },
    ] },
    plugins: [{
      name: "legal-document", enforce: "pre",
      resolveId(source) { return source.startsWith("virtual:") ? "\0" + source : null; },
      load(id) { return id.startsWith("\0virtual:") ? stubs[id.slice(9)] : null; },
    }],
  });
  ({ default: LegalDocumentPage, generateMetadata } = await vite.ssrLoadModule("/src/app/legal/[document]/page.tsx"));
  ({ HomeLanding } = await vite.ssrLoadModule("/src/components/home/home-landing.tsx"));
  ({ SettingsScreen } = await vite.ssrLoadModule("/src/features/settings/settings-screen.tsx"));
});

after(async () => {
  await vite?.close();
  dom?.window.close();
  if (cacheDir) await rm(cacheDir, { recursive: true, force: true });
});

function render(t, element) {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  act(() => root.render(element));
  t.after(() => { act(() => root.unmount()); host.remove(); });
  return host;
}

async function open(t, name) {
  return render(t, await LegalDocumentPage({ params: Promise.resolve({ document: name }) }));
}

function visit(t, pathname) {
  dom.reconfigure({ url: `http://localhost${pathname}` });
  t.after(() => dom.reconfigure({ url: "http://localhost/" }));
}

const links = host => Object.fromEntries([...host.querySelectorAll("a")].map(link => [link.textContent, link]));

test("주소에 맞는 문서의 제목·버전·전문을 줄바꿈 그대로 일반 텍스트로 보여 준다", async t => {
  t.mock.method(globalThis, "fetch", async () => Response.json({ isSuccess: true, data: terms }));
  const terms3 = await open(t, "terms");
  assert.equal(terms3.querySelector("h1").textContent, "서비스 이용약관");
  assert.match(terms3.textContent, /버전 v3/);
  const body = [...terms3.querySelectorAll("div")].find(node => node.textContent === terms[1].content);
  assert.match(body.className, /whitespace-pre-wrap/);
  assert.equal(terms3.querySelector("b"), null);

  const privacy = await open(t, "privacy");
  assert.equal(privacy.querySelector("h1").textContent, "개인정보 처리방침");
  assert.ok(privacy.textContent.includes(terms[0].content));

  assert.equal((await generateMetadata({ params: Promise.resolve({ document: "privacy" }) })).title, "개인정보 처리방침");
  assert.equal((await generateMetadata({ params: Promise.resolve({ document: "terms" }) })).alternates.canonical, "/legal/terms");
});

test("없는 문서 이름은 서버에 묻지 않고 404로 처리한다", async t => {
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({ isSuccess: true, data: terms }));
  for (const name of ["cookies", "TERMS", "constructor", "__proto__"]) {
    const params = Promise.resolve({ document: name });
    await assert.rejects(LegalDocumentPage({ params }), /NEXT_NOT_FOUND/, name);
    assert.deepEqual(await generateMetadata({ params }), {}, name);
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test("불러오지 못하면 안내와 다시 시도 버튼을 보여 주고, 누르면 화면을 다시 읽는다", async t => {
  globalThis.__legalRefreshes = 0;
  t.mock.method(globalThis, "fetch", async () => { throw new TypeError("fetch failed"); });
  const host = await open(t, "terms");
  const alert = host.querySelector('[role="alert"]');
  assert.match(alert.textContent, /서비스 이용약관.*불러오지 못했어요/);
  const retry = [...host.querySelectorAll("button")].find(node => node.textContent === "다시 시도");
  act(() => retry.click());
  assert.equal(globalThis.__legalRefreshes, 1);
});

test("전문이 아직 없으면 빈 화면 대신 미제공을 알린다", async t => {
  t.mock.method(globalThis, "fetch", async () => Response.json({ isSuccess: true, data: [{ ...terms[1], content: null }] }));
  assert.match((await open(t, "terms")).textContent, /전문은 아직 제공되지 않아요/);
});

test("홈 맨 아래와 서비스 이용안내의 링크가 약관 화면을 열고 처리방침만 굵게 보인다", t => {
  for (const element of [React.createElement(HomeLanding, { bids: null }), React.createElement(SettingsScreen, { page: "service" })]) {
    const found = links(render(t, element));
    assert.equal(found["서비스 이용약관"].getAttribute("href"), "/legal/terms");
    assert.equal(found["개인정보처리방침"].getAttribute("href"), "/legal/privacy");
    assert.match(found["개인정보처리방침"].className, /font-bold/);
    assert.doesNotMatch(found["서비스 이용약관"].className, /font-bold/);
  }
});

test("미리보기 화면의 링크와 서비스 이용안내는 바뀌지 않는다", t => {
  const footer = links(render(t, React.createElement(HomeLanding, { bids: null, preview: true })));
  assert.equal(footer["서비스 이용약관"].getAttribute("href"), "/preview/my/settings/service");
  assert.equal(footer["개인정보처리방침"].getAttribute("href"), "/preview/my/settings/service");
  assert.equal(footer["개인정보처리방침"].className, "");
  assert.deepEqual(links(render(t, React.createElement(SettingsScreen, { page: "service", preview: true })))["개인정보처리방침"], undefined);

  // 목 화면은 실제 화면 컴포넌트를 그대로 쓰므로 주소로 구분한다. 접두어는 fixture-link가 붙인다.
  visit(t, "/preview/live/home");
  const live = links(render(t, React.createElement(HomeLanding, { bids: null })));
  assert.equal(live["개인정보처리방침"].getAttribute("href"), "/my/settings/service");
  assert.equal(live["개인정보처리방침"].className, "");
  assert.equal(links(render(t, React.createElement(SettingsScreen, { page: "service" })))["개인정보처리방침"], undefined);
});
