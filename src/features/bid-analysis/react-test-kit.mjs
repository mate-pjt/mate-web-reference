import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, afterEach, before, beforeEach } from "node:test";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import React, { act } from "react";
import { createServer } from "vite";

/** 시계를 멈춘 테스트에서도 화면이 다시 그려지기를 기다릴 수 있게, 바뀌기 전의 타이머를 쓴다. */
const laterFor = setTimeout;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const mocks = {
  "@/features/auth/session/auth-session-provider": "export const useAuthSession = () => ({ authentication: globalThis.__screen.account, status: globalThis.__screen.account ? 'authenticated' : 'unauthenticated', ...globalThis.__screen.session });",
  "@/data/bids/api-client": "export const fetchBidApiData = (path, init) => globalThis.__screen.request(path, init);",
  "@/components/icons": 'const Icon = () => null; export { Icon as InfoIcon, Icon as CloseIcon, Icon as LeftArrowIcon, Icon as RightArrowIcon, Icon as DownArrowIcon, Icon as ResetIcon, Icon as SearchIcon, Icon as CheckIcon, Icon as LimitIcon };',
  "@/components/ui/reference-dialog": 'import React from "react"; export const ReferenceDialog = ({ title, children }) => React.createElement("section", { role: "dialog" }, title, children);',
  "next/image": "export default () => null;",
  // Next.js처럼 pushState로 주소를 먼저 바꾸고, 화면은 조금 뒤에 새 주소로 다시 그린다.
  "next/navigation": `import { useSyncExternalStore } from "react";
    const listeners = new Set(), push = window.history.pushState.bind(window.history);
    window.history.pushState = (...args) => { push(...args); setTimeout(() => listeners.forEach((listener) => listener()), 0); };
    const subscribe = (listener) => { listeners.add(listener); return () => listeners.delete(listener); };
    export const usePathname = () => useSyncExternalStore(subscribe, () => window.location.pathname);
    export const useSearchParams = () => new URLSearchParams(useSyncExternalStore(subscribe, () => window.location.search));`,
  "@/components/ui/fixture-link": 'import React from "react"; export default ({ href, children, ...props }) => React.createElement("a", { href, ...props }, children);',
  "@/components/ui/figma-page": 'import React from "react"; export const FigmaPageHeading = ({ title, description }) => React.createElement("header", null, title, description); export const PageTopButton = () => null;',
};

/** 투찰 분석 화면 테스트의 준비물. 화면이 부르는 API는 미리보기와 같은 합성 자료가 답하고, 요청은 requests에 쌓인다. */
export function screenTests(cacheName) {
  let dom, vite, createRoot, mounted, Component;
  const requests = [];
  before(async () => {
    dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/" });
    dom.window.HTMLElement.prototype.scrollIntoView = () => {};
    Object.defineProperties(globalThis, {
      window: { configurable: true, value: dom.window }, document: { configurable: true, value: dom.window.document },
      HTMLElement: { configurable: true, value: dom.window.HTMLElement }, Event: { configurable: true, value: dom.window.Event }, IS_REACT_ACT_ENVIRONMENT: { configurable: true, value: true },
    });
    ({ createRoot } = await import("react-dom/client"));
    vite = await createServer({
      root, cacheDir: path.join(tmpdir(), `mate-${cacheName}`), appType: "custom", logLevel: "silent", server: { middlewareMode: true },
      resolve: { alias: [...Object.keys(mocks).map((find) => ({ find, replacement: `virtual:screen:${find}` })), { find: "@", replacement: path.join(root, "src") }] },
      plugins: [{
        name: "screen-mocks", enforce: "pre",
        resolveId: (id) => (id.startsWith("virtual:screen:") ? `\0${id}` : null),
        load: (id) => (id.startsWith("\0virtual:screen:") ? mocks[id.slice("\0virtual:screen:".length)] : null),
      }],
    });
  });
  after(async () => { await vite?.close(); dom?.window.close(); delete globalThis.__screen; });
  beforeEach(() => { requests.length = 0; });
  const unmount = async () => { await act(async () => mounted?.unmount()); mounted = undefined; };
  // 시계를 멈춘 테스트의 타이머를 그 테스트 안에서 치운다. 다음 테스트로 넘어가면 새 타이머까지 함께 지워진다.
  afterEach(unmount);

  const settle = () => act(async () => { for (let turn = 0; turn < 5; turn += 1) await new Promise((resolve) => laterFor(resolve)); });
  return {
    requests,
    member: { accessToken: "test-token", account: { id: 1 } },
    text: () => document.body.textContent,
    /** 화면을 띄운다. session은 로그인 상태를 덮어쓴다. respond가 값을 돌려주면 합성 자료 대신 그 값으로 답한다. 합성 자료의 일부만 바꿀 때는 read()로 읽는다. */
    async mount({ screen, component, props = {}, account = null, session, handler, respond = () => undefined }) {
      globalThis.__screen = {
        account, session,
        request: async (url, init = {}) => {
          requests.push(url);
          // 실제 서버처럼 로그인 API는 토큰이 있어야 답한다.
          const token = new Headers(init.headers).get("Authorization");
          if (url.startsWith("/api/v1/bid-analysis/") && (!account || token !== `Bearer ${account.accessToken}`)) throw new Error(`401 ${url}`);
          const read = async () => JSON.parse(JSON.stringify((await (await handler(new URL(url, "http://localhost"), init)).json()).data));
          const custom = await respond(url, read);
          return custom !== undefined ? custom : read();
        },
      };
      Component = (await vite.ssrLoadModule(screen))[component];
      const host = document.createElement("div");
      document.body.replaceChildren(host);
      await unmount();
      mounted = createRoot(host);
      await act(async () => mounted.render(React.createElement(Component, props)));
      await settle();
    },
    /** 띄운 화면을 그대로 두고 props만 바꾼다. */
    async update(props) {
      await act(async () => mounted.render(React.createElement(Component, props)));
      await settle();
    },
    load: (module) => vite.ssrLoadModule(module),
    /** t.mock.timers로 멈춘 시계를 앞으로 돌린다. */
    async passTime(timers, milliseconds) {
      await act(async () => timers.tick(milliseconds));
      await settle();
    },
    wait: (milliseconds) => act(async () => { await new Promise((resolve) => setTimeout(resolve, milliseconds)); }),
    /** 이름을 여럿 주면 화면이 다시 그려지기를 기다리지 않고 잇달아 누른다. */
    async click(...names) {
      const elements = names.map((name) => {
        const element = [...document.querySelectorAll("button")].find((button) => button.textContent === name || button.getAttribute("aria-label")?.startsWith(name));
        assert.ok(element, `${name} 버튼이 없어요`);
        return element;
      });
      await act(async () => { for (const element of elements) element.dispatchEvent(new window.MouseEvent("click", { bubbles: true })); });
      await settle();
    },
    /** 손가락으로 누른다. iOS Safari는 버튼을 눌러도 포커스를 주지 않아 누름과 클릭만 온다. */
    async tap(element, types = ["pointerdown", "click"], pointerType = "touch") {
      await act(async () => { for (const type of types) element.dispatchEvent(new window.PointerEvent(type, { bubbles: true, pointerType })); });
      await settle();
    },
    async choose(label, value) {
      const select = document.querySelector(`select[aria-label="${label}"]`);
      await act(async () => { select.value = value; select.dispatchEvent(new window.Event("change", { bubbles: true })); });
      await settle();
    },
    async type(label, value) {
      const input = document.querySelector(`input[aria-label="${label}"]`) ?? [...document.querySelectorAll("label")].find((item) => item.textContent.startsWith(label))?.control;
      assert.ok(input, `${label} 입력칸이 없어요`);
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
      await act(async () => { setter.call(input, value); input.dispatchEvent(new window.Event("input", { bubbles: true })); });
      await settle();
    },
    async submit() {
      await act(async () => document.querySelector("form").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true })));
      await settle();
    },
  };
}
