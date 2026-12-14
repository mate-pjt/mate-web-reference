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
let dom, vite, cacheDir, createRoot, SettingsScreen;

before(async () => {
  dom = new JSDOM("<body></body>", { url: "http://localhost/preview/my/settings/account" });
  Object.assign(globalThis, {
    window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true,
  });
  ({ createRoot } = await import("react-dom/client"));
  const stubs = {
    "next/image": "export default function Image() { return null; }",
    "next/navigation": "export function useRouter() { return {}; }",
    "@/components/ui/fixture-link": "export default function Link({children}) { return children; }",
    "@/components/my-page-shell": "export function MyPageShell({children}) { return children; }",
    "@/features/auth/session/auth-session-provider": 'export function useAuthSession() { return { authentication: { account: { email: "account@example.invalid" } } }; }',
  };
  cacheDir = await mkdtemp(path.join(tmpdir(), "mate-withdrawal-"));
  vite = await createServer({
    root: project, cacheDir, appType: "custom", logLevel: "silent", server: { middlewareMode: true },
    resolve: { alias: [
      ...Object.keys(stubs).map(find => ({ find, replacement: "virtual:" + find })),
      { find: "@", replacement: path.join(project, "src") },
    ] },
    plugins: [{
      name: "withdrawal-preview", enforce: "pre",
      resolveId(source) { return source.startsWith("virtual:") ? "\0" + source : null; },
      load(id) { return id.startsWith("\0virtual:") ? stubs[id.slice(9)] : null; },
    }],
  });
  ({ SettingsScreen } = await vite.ssrLoadModule("/src/features/settings/settings-screen.tsx"));
});

after(async () => {
  await vite?.close();
  dom?.window.close();
  if (cacheDir) await rm(cacheDir, { recursive: true, force: true });
});

function render(t, props = {}) {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  act(() => root.render(React.createElement(SettingsScreen, { page: "account", preview: true, ...props })));
  t.after(() => { act(() => root.unmount()); host.remove(); });
  return host;
}

function button(scope, text) {
  return [...scope.querySelectorAll("button")].find(node => node.textContent === text || node.getAttribute("aria-label") === text);
}

function click(node) {
  act(() => node.click());
}

function fill(input, value) {
  act(() => {
    Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, "value").set.call(input, value);
    input.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
  });
}

test("탈퇴 미리보기는 동의 후 정확한 확인 문구를 입력해야 완료 안내를 연다", t => {
  const screen = render(t);
  click(button(screen, "탈퇴하기"));
  const dialog = screen.querySelector('[role="dialog"]');
  const confirm = button(dialog, "탈퇴하기");
  const agree = dialog.querySelector('[role="checkbox"]');
  assert.ok(confirm.disabled);
  assert.equal(dialog.querySelector("input"), null);
  click(agree);
  const input = dialog.querySelector("input");
  assert.equal(input.type, "text");
  for (const text of ["확인", "확인했어요 ", "확인했습니다."]) {
    fill(input, text);
    assert.ok(confirm.disabled);
  }
  fill(input, "확인했어요");
  assert.ok(!confirm.disabled);
  click(button(dialog, "입력값 지우기"));
  assert.equal(input.value, "");
  assert.ok(confirm.disabled);
  fill(input, "확인했어요");
  click(agree);
  assert.ok(confirm.disabled);
  click(agree);
  assert.equal(dialog.querySelector("input").value, "");
  fill(dialog.querySelector("input"), "확인했어요");
  click(confirm);
  assert.match(screen.textContent, /회원 탈퇴가 완료되었어요/);
  click(button(screen, "확인"));
  assert.equal(screen.querySelector('[role="dialog"]'), null);
  assert.match(screen.textContent, /abcd@mate\.com/);
});

test("완료 직전 계속 이용하기를 선택하면 감사 문구를 표시하고 다시 열 때 동의를 초기화한다", t => {
  const screen = render(t, { frameId: "3139:53295" });
  const dialog = screen.querySelector('[role="dialog"]');
  assert.equal(dialog.querySelector('[role="checkbox"]').getAttribute("aria-checked"), "true");
  assert.equal(dialog.querySelector("input").value, "확인했어요");
  assert.equal(button(dialog, "탈퇴하기").disabled, false);
  click(button(screen, "계속 이용하기"));
  assert.equal(screen.querySelector('[role="dialog"]'), null);
  assert.equal(screen.querySelector('[role="status"]').textContent, "메이트와 다시 함께해주셔서 감사드려요!");
  click(button(screen, "탈퇴하기"));
  assert.equal(screen.querySelector('[role="status"]'), null);
  assert.equal(screen.querySelector('[role="checkbox"]').getAttribute("aria-checked"), "false");
  assert.equal(screen.querySelector("input"), null);
  click(button(screen, "닫기"));
  assert.equal(screen.querySelector('[role="dialog"]'), null);
  assert.equal(screen.querySelector('[role="status"]'), null);
});

test("실제 계정에서는 완료 시안 번호가 전달되어도 탈퇴 버튼이 비활성이고 완료 안내가 없다", t => {
  const screen = render(t, { preview: false, frameId: "3139:56270" });
  const withdraw = button(screen, "탈퇴하기");
  assert.ok(withdraw.disabled);
  click(withdraw);
  assert.match(screen.textContent, /account@example\.invalid/);
  assert.equal(screen.querySelector('[role="dialog"]'), null);
  assert.doesNotMatch(screen.textContent, /탈퇴완료/);
});

for (const preview of [true, false]) {
  test(`${preview ? "미리보기" : "설정 화면"}에서 로그아웃 확인 문구와 두 동작을 표시하고 취소하거나 닫을 수 있다`, t => {
    const screen = render(t, { page: "main", preview, initialModal: "logout" });
    const dialog = screen.querySelector('[role="dialog"]');
    assert.equal(dialog.querySelector("h2").textContent, "정말 로그아웃할까요?");
    assert.match(dialog.textContent, /안전하게 로그아웃한 뒤, 첫 화면으로 돌아갈게요\./);
    assert.deepEqual([...dialog.querySelectorAll("button:not([aria-label])")].map(node => node.textContent), ["로그아웃하기", "취소"]);
    click(button(dialog, preview ? "닫기" : "취소"));
    assert.equal(screen.querySelector('[role="dialog"]'), null);
  });
}
