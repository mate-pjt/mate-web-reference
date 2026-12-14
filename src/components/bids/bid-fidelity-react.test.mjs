import assert from "node:assert/strict";
import path from "node:path";
import test, { before, after } from "node:test";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { createServer } from "vite";

let dom, vite, Search, Dialog, Prompt, Empty, MoneyMode, MoneyAmount, Countdown;
const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const mocks = {
  "next/navigation": "export const usePathname=()=>window.location.pathname, useSearchParams=()=>new URLSearchParams(window.location.search);",
  "@/components/ui/fixture-link": 'export default "a";',
  "@/features/auth/session/auth-session-provider": 'export const useAuthSession=()=>({status:"authenticated"});',
  "@/features/notifications/notification-realtime-provider": "export const useNotificationRealtime=()=>({unreadCount:0});",
  "./alarms/notification-bell": "export function NotificationBell(){return null;}",
  "./alarms/preview-notification-bell": "export function PreviewNotificationBell(){return null;}",
  "@/components/icons": "export function LimitIcon(){return null;}",
  "@/components/ui/figma-image": 'import React from "react"; export default function Image({unoptimized,...props}){return React.createElement("img",props);}',
  "@/components/ui/input": 'import React from "react"; export function SearchInput({onValueChange,onClear,...props}){return React.createElement("div",null,React.createElement("input",{...props,onInput:e=>onValueChange(e.target.value)}),React.createElement("button",{type:"button",onClick:onClear},"지우기"));}',
  "@/components/ui/reference-dialog": 'import React from "react";export function ReferenceDialog({title,children,footer}){return React.createElement("section",{role:"dialog"},title,children,footer);}',
};
before(async () => {
  dom = new JSDOM("<html><body></body></html>", { url: "http://localhost/bids" });
  // React is imported before JSDOM and selects its legacy input listener branch.
  // JSDOM emits the standard focus/input events used below; these IE hooks are no-ops.
  dom.window.HTMLElement.prototype.attachEvent = function () {};
  dom.window.HTMLElement.prototype.detachEvent = function () {};
  Object.defineProperties(globalThis, {
    window: { configurable: true, value: dom.window }, document: { configurable: true, value: dom.window.document },
    Node: { configurable: true, value: dom.window.Node }, HTMLElement: { configurable: true, value: dom.window.HTMLElement },
    sessionStorage: { configurable: true, value: dom.window.sessionStorage },
    IS_REACT_ACT_ENVIRONMENT: { configurable: true, value: true },
  });
  vite = await createServer({ root: projectRoot, appType: "custom", logLevel: "silent", server: { middlewareMode: true },
    resolve: { alias: [...Object.keys(mocks).map(find => ({ find, replacement: "virtual:fidelity:" + find })), { find: "@", replacement: path.join(projectRoot, "src") }] },
    plugins: [{ name: "bid-fidelity", enforce: "pre", resolveId(id) { if (id.startsWith("virtual:fidelity:")) return "\0" + id; }, load(id) { if (id.startsWith("\0virtual:fidelity:")) return mocks[id.slice("\0virtual:fidelity:".length)]; } }],
  });
  Search = (await vite.ssrLoadModule("/src/components/bids/bid-list-search.tsx")).BidListSearch;
  Empty = (await vite.ssrLoadModule("/src/components/bids/bid-list-empty.tsx")).BidListEmpty;
  ({ BidAlertPrompt: Prompt, BidAlertSettingsDialog: Dialog, BidDeadlineCountdown: Countdown } = await vite.ssrLoadModule("/src/components/bids/bid-alert-presentation.tsx"));
  ({ BidDetailMoneyMode: MoneyMode, BidMoneyAmount: MoneyAmount } = await vite.ssrLoadModule("/src/components/bids/bid-detail-money.tsx"));
});
after(async () => { await vite?.close(); dom?.window.close(); });
async function mount(component, props) { const host=document.createElement("div");document.body.replaceChildren(host);const root=createRoot(host);await act(async()=>root.render(React.createElement(component,props)));return root; }
async function event(element, name) { await act(async()=>element.dispatchEvent(new dom.window.Event(name,{bubbles:true,cancelable:true}))); }
const button = name => [...document.querySelectorAll("button")].find(node => node.textContent===name);

test("미인증 공고 상세에서 공사는 일반 인사말을, 용역과 물품은 회사명을 표시한다", async () => {
  const { SiteHeader } = await vite.ssrLoadModule("/src/components/site-header.tsx");
  const { framePath } = await vite.ssrLoadModule("/src/data/reference-preview/figma-coverage.ts");
  const original = window.location.href;
  try {
    for (const [frameId, greeting] of [
      ["2181:10878", "반가운 사장님"],
      ["2196:16865", "(주)파인엠이에스님"],
      ["2196:21375", "(주)파인엠이에스님"],
    ]) {
      window.history.replaceState(null, "", framePath(frameId));
      const root = await mount(SiteHeader, {});
      try {
        assert.equal(document.querySelector('header a[href="/preview/my"]')?.textContent, greeting, frameId);
      } finally {
        await act(async () => root.unmount());
      }
    }
  } finally {
    window.history.replaceState(null, "", original);
  }
});

test("live search recalls only actually submitted terms and clear restores the unsearched list", async () => {
  sessionStorage.clear(); const queries=[], active=[];
  const root=await mount(Search,{initialValue:"",onSearch:value=>queries.push(value),onActiveChange:value=>active.push(value)});
  const input=document.querySelector("input");
  await event(input,"focusin"); input.value="  실내공사  "; await event(input,"input"); await event(document.querySelector("form"),"submit");
  assert.deepEqual(queries,["실내공사"]); assert.equal(active.at(-1),false);
  await event(input,"focusin"); assert.ok(button("실내공사")); assert.equal(button("실내공사건축"),undefined);
  await event(button("실내공사"),"click"); assert.deepEqual(queries,["실내공사","실내공사"]);
  await event(button("지우기"),"click"); assert.equal(queries.at(-1),"");
  await act(async()=>root.unmount());
});

test("shared alert dialog requires an explicit changed toggle before saving", async () => {
  let current=false, saved=0;
  function Harness(){const [value,setValue]=React.useState(false);current=value;return React.createElement(Dialog,{value,unchanged:!value,onChange:setValue,onClose:()=>{},onSave:()=>saved++});}
  const root=await mount(Harness);
  const checkAlertGuide = () => {
    const dialog = document.querySelector('[role="dialog"]');
    assert.deepEqual([...dialog.querySelectorAll('[aria-label="알림 대상"] li')].map(item => item.textContent), ["정정", "마감", "개찰 완료", "취소"]);
    assert.match(dialog.textContent, /알림이 오지 않는다면 마이페이지 > 알림 설정을 확인해 주세요\./);
    assert.match(dialog.textContent, /나의 알림에서 모든 알림 관리가 가능해요\./);
  };
  checkAlertGuide();
  assert.equal(button("알림 설정하기").disabled,true);
  await event(document.querySelector('[role="switch"]'),"click");
  checkAlertGuide();
  assert.equal(current,true);assert.equal(button("알림 설정하기").disabled,false);assert.equal(saved,0);
  await event(button("알림 설정하기"),"click");assert.equal(saved,1);
  await act(async()=>root.unmount());
});

test("guest prompt and empty results reuse the exact source assets and text", async () => {
  const root=await mount(Prompt,{signedOut:true,active:false,countdown:"마감일 미제공",children:React.createElement("a",{href:"/auth"},"로그인하고 알림 받기")});
  assert.equal(document.querySelector("img").getAttribute("src"),"/icon/24dp/lock.svg");
  assert.equal(document.querySelector("img").getAttribute("width"),"80");
  assert.match(document.body.textContent,/우리 회사에 딱 맞는 입찰공고/);
  await act(async()=>root.render(React.createElement(Empty)));
  assert.equal(document.querySelector("img").getAttribute("src"),"/images/alarms/no-result.png");
  assert.equal(document.querySelector("img").getAttribute("width"),"80");
  assert.match(document.body.textContent,/입찰공고를 찾지 못했어요!필터를 바꾸거나 다시 검색해보세요./);
  await act(async()=>root.unmount());
});

test("detail money switch retains the exact API amount while changing its display unit", async () => {
  const root = await mount(MoneyMode, { children: React.createElement(MoneyAmount, { value: 165000000 }) });
  assert.equal(document.querySelector("[data-money-mode]").dataset.moneyMode, "number");
  assert.match(document.body.textContent, /165,000,000원/);
  await event(button("원"), "click");
  assert.equal(document.querySelector("[data-money-mode]").dataset.moneyMode, "compact");
  assert.equal(document.querySelector("[title='165,000,000원']").textContent, "1.65억 원");
  await event(button("숫자"), "click");
  assert.equal(document.querySelector("[data-money-mode]").dataset.moneyMode, "number");
  await act(async () => root.unmount());
});


test("deadline countdown separates days and fixed two-digit clock fields without losing rollovers", async () => {
  const root=await mount(Countdown,{seconds:3*86400+17*3600+5*60+43});
  assert.equal(document.body.textContent,"D-317:05:43");
  await act(async()=>root.render(React.createElement(Countdown,{seconds:86400})));
  assert.equal(document.body.textContent,"D-100:00:00");
  await act(async()=>root.render(React.createElement(Countdown,{seconds:59})));
  assert.equal(document.body.textContent,"D-000:00:59");
  await act(async()=>root.unmount());
});
