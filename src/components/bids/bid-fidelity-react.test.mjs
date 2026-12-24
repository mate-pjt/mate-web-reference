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
const searchQuery = { view: "ALL", regionCodes: ["28"], bidTypes: ["CONSTRUCTION"], industryCodes: ["4991"], page: 2, size: 20 };
const bidRow = noticeName => ({ noticeName, noticeNumber: "R26B0001", noticeAgencyName: null, demandAgencyName: null });
const choices = label => [...document.querySelectorAll(`[aria-label="${label}"] button`)].map(node => node.textContent);
const mocks = {
  "@/data/bids/browser-reader": "export const loadPublicBidList=(...args)=>globalThis.__loadBidKeywords(...args);",
  "next/navigation": "export const usePathname=()=>window.location.pathname, useSearchParams=()=>new URLSearchParams(window.location.search), useRouter=()=>({});",
  "@/components/ui/fixture-link": 'export default "a";',
  "@/features/auth/session/auth-session-provider": 'export const useAuthSession=()=>({status:"authenticated"});',
  "@/features/notifications/notification-realtime-provider": "export const useNotificationRealtime=()=>({unreadCount:0});",
  "./alarms/notification-bell": "export function NotificationBell(){return null;}",
  "./alarms/preview-notification-bell": "export function PreviewNotificationBell(){return null;}",
  "@/components/ui/figma-image": 'import React from "react"; export default function Image({unoptimized,...props}){return React.createElement("img",props);}',
  "@/components/ui/input": 'import React from "react"; export function SearchInput({onValueChange,onClear,showSearchIcon,...props}){return React.createElement("div",null,React.createElement("input",{...props,onInput:e=>onValueChange(e.target.value)}),React.createElement("button",{type:"button",onClick:onClear},"지우기"));}',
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

test("운영에서는 미리보기 주소로 들어와도 머리글에 예시 회사명과 미리보기 링크가 없다", async () => {
  const { SiteHeader } = await vite.ssrLoadModule("/src/components/site-header.tsx");
  const original = window.location.href, environment = process.env.NODE_ENV;
  try {
    for (const production of [false, true]) {
      process.env.NODE_ENV = production ? "production" : "development";
      window.history.replaceState(null, "", "/preview/my");
      const root = await mount(SiteHeader, {});
      try {
        const header = document.querySelector("header");
        assert.equal(/파인엠이에스/.test(header.textContent), !production);
        assert.equal(Boolean(header.querySelector('a[href^="/preview"]')), !production);
      } finally {
        await act(async () => root.unmount());
      }
    }
  } finally {
    if (environment === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = environment;
    window.history.replaceState(null, "", original);
  }
});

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
  const root=await mount(Search,{initialValue:"",query:searchQuery,items:[],onSearch:value=>queries.push(value),onActiveChange:value=>active.push(value)});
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
  assert.match(document.body.textContent,/입찰공고를 찾지 못했어요!필터를 바꾸거나 다시 검색해 보세요./);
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

for (const [label, initialValue, expected] of [
  ["최근 검색어", "", ["신축", "공사"]],
  ["추천 검색어", "실내", ["실내", "실내공사", "실내건축"]],
]) {
  test(`입찰공고 검색에서 Esc로 ${label}를 닫고 같은 입력칸을 클릭하면 다시 열린다`, async t => {
    sessionStorage.setItem("mate-public-bid-search-history", JSON.stringify(["신축", "공사"]));
    const active = [];
    const root = await mount(Search, {
      initialValue, query: searchQuery, items: [bidRow("실내공사 실내건축")],
      onSearch: assert.fail, onActiveChange: value => active.push(value),
    });
    t.after(async () => { await act(async () => root.unmount()); });
    const input = document.querySelector("input");
    await act(async () => input.focus());
    assert.deepEqual(choices(label), expected);
    await act(async () => input.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    assert.equal(document.activeElement, input);
    assert.deepEqual(choices(label), []);
    assert.equal(active.at(-1), false);
    await act(async () => input.click());
    assert.equal(input.value, initialValue);
    assert.deepEqual(choices(label), expected);
    assert.equal(active.at(-1), true);
  });
}

test("입찰공고 검색 폼 안에서는 추천을 유지하고 폼 밖으로 포커스가 이동하면 추천과 흐림을 닫는다", async t => {
  const active = [], searches = [];
  const root = await mount(Search, {
    initialValue: "실내", query: searchQuery, items: [bidRow("실내공사 실내건축")],
    onSearch: text => searches.push(text), onActiveChange: value => active.push(value),
  });
  const input = document.querySelector("input");
  const outside = document.createElement("button");
  document.body.append(outside);
  t.after(async () => { outside.remove(); await act(async () => root.unmount()); });
  await act(async () => input.focus());
  await act(async () => button("실내건축").focus());
  assert.equal(document.activeElement, button("실내건축"));
  assert.equal(active.at(-1), true);
  await act(async () => outside.focus());
  assert.deepEqual(choices("추천 검색어"), []);
  assert.equal(active.at(-1), false);
  await act(async () => input.focus());
  await act(async () => outside.focus());
  assert.deepEqual(choices("추천 검색어"), []);
  assert.equal(active.at(-1), false);
  assert.equal(input.value, "실내");
  assert.deepEqual(searches, []);

  await act(async () => input.focus());
  await act(async () => input.blur());
  await act(async () => button("실내공사").click());
  assert.deepEqual(searches, ["실내공사"]);
});

test("입력 중에는 같은 탭과 필터의 실제 단어만 제안하고, 선택할 때만 검색·기록한다", async t => {
  sessionStorage.clear();
  sessionStorage.setItem("mate-public-bid-search-history", JSON.stringify(["신축", "공사"]));
  const searches = [], requests = [];
  globalThis.__loadBidKeywords = async (query, signal) => {
    requests.push({ query, signal });
    return { items: [bidRow("대전 실내공사"), bidRow("실내공사 (실내건축)"), bidRow("실내디자인")] };
  };
  const root = await mount(Search, { initialValue: "", query: searchQuery, items: [], onSearch: text => searches.push(text) });
  t.after(async () => { delete globalThis.__loadBidKeywords; await act(async () => root.unmount()); });
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const input = document.querySelector("input");
  await event(input, "focusin");
  assert.deepEqual(choices("최근 검색어"), ["신축", "공사"]);
  input.value = "실내";
  await event(input, "input");
  await act(async () => t.mock.timers.tick(500));
  assert.deepEqual(requests.map(r => r.query), [{ ...searchQuery, keyword: "실내", page: 1, size: 10 }]);
  assert.deepEqual(choices("추천 검색어"), ["실내", "실내공사", "실내건축"]);
  assert.deepEqual(searches, []);
  assert.deepEqual(JSON.parse(sessionStorage.getItem("mate-public-bid-search-history")), ["신축", "공사"]);
  await event(button("실내건축"), "click");
  assert.deepEqual(searches, ["실내건축"]);
  assert.deepEqual(JSON.parse(sessionStorage.getItem("mate-public-bid-search-history")), ["실내건축", "신축", "공사"]);
  assert.deepEqual(choices("추천 검색어"), []);
});

test("공개 목록의 두 기관명은 별도 요청 없이 추천한다", async t => {
  sessionStorage.clear();
  const requests = [];
  globalThis.__loadBidKeywords = async query => { requests.push(query); return { items: [] }; };
  const items = [{
    ...bidRow("환경개선공사"), noticeAgencyName: "실내협회", demandAgencyName: "실내연구소",
  }];
  const root = await mount(Search, { initialValue: "실내", query: searchQuery, items, onSearch: () => {} });
  t.after(async () => { delete globalThis.__loadBidKeywords; await act(async () => root.unmount()); });
  t.mock.timers.enable({ apis: ["setTimeout"] });
  await event(document.querySelector("input"), "focusin");
  await act(async () => t.mock.timers.tick(500));
  assert.deepEqual(choices("추천 검색어"), ["실내", "실내협회", "실내연구소"]);
  assert.equal(requests.length, 0);
});

for (const [view, expected] of [
  ["ALL", ["실내"]],
  ["CLOSING_SOON", ["실내"]],
  ["RESULT", ["실내", "실내종합건설"]],
]) {
  test(`${view}에서 업종명은 제외하고 업체명은 개찰 탭에서만 추천한다`, async t => {
    sessionStorage.clear();
    const requests = [];
    globalThis.__loadBidKeywords = async query => { requests.push(query); return { items: [] }; };
    const items = [{
      ...bidRow("환경개선공사"), noticeAgencyName: "건설협회", demandAgencyName: "환경연구소",
      representativeIndustry: { name: "실내장식" }, resultSummary: { openingFirstPlace: { companyName: "실내종합건설" } },
    }];
    const query = { ...searchQuery, view };
    const root = await mount(Search, { initialValue: "실내", query, items, onSearch: () => {} });
    t.after(async () => { delete globalThis.__loadBidKeywords; await act(async () => root.unmount()); });
    t.mock.timers.enable({ apis: ["setTimeout"] });
    await event(document.querySelector("input"), "focusin");
    await act(async () => t.mock.timers.tick(500));
    assert.deepEqual(requests, [{ ...query, keyword: "실내", page: 1, size: 10 }]);
    assert.deepEqual(choices("추천 검색어"), expected);
  });
}

test("늦은 추천 응답은 바꾼 입력값을 덮지 않고 실패해도 검색을 실행한다", async t => {
  sessionStorage.clear();
  const calls = [], searches = [];
  globalThis.__loadBidKeywords = (query, signal) => {
    const request = Promise.withResolvers();
    calls.push({ query, signal, ...request });
    return request.promise;
  };
  const root = await mount(Search, { initialValue: "", query: { ...searchQuery, view: "RESULT" }, items: [], onSearch: term => searches.push(term) });
  t.after(async () => { delete globalThis.__loadBidKeywords; await act(async () => root.unmount()); });
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const input = document.querySelector("input");
  async function enter(value) {
    input.value = value;
    await event(input, "input");
    await act(async () => t.mock.timers.tick(500));
  }
  await enter("실내");
  await enter("도장");
  assert.equal(calls[0].signal.aborted, true);
  await act(async () => calls[1].resolve({ items: [{
    ...bidRow("도장공사"), resultSummary: { openingFirstPlace: { companyName: "도장건설" } },
  }] }));
  await act(async () => calls[0].resolve({ items: [bidRow("실내공사")] }));
  assert.deepEqual(choices("추천 검색어"), ["도장", "도장공사", "도장건설"]);
  await enter("새 검색");
  await act(async () => calls[2].reject(new Error("offline")));
  assert.deepEqual(choices("추천 검색어"), ["새 검색"]);
  await event(document.querySelector("form"), "submit");
  assert.deepEqual(searches, ["새 검색"]);
});

for (const [view, count, dimmed] of [
  ["ALL", 1, false],
  ["CLOSING_SOON", 1, true],
  ["RESULT", 1, true],
  ["CLOSING_SOON", 0, false],
]) {
  test(`실제 공고 목록 ${view} 검색 결과 ${count}건의 필터 진하기는 표시 중인 목록을 따른다`, async t => {
    const { BidListClient } = await vite.ssrLoadModule("/src/components/bids/bid-list-client.tsx");
    const { readPublicBidListUrlState, buildPublicBidListQuery } = await vite.ssrLoadModule("/src/features/bids/personal-filter-state.ts");
    const { readFigmaBidRows } = await vite.ssrLoadModule("/src/data/reference-preview/figma-bids.ts");
    const original = window.location.href;
    t.after(() => { window.history.replaceState(null, "", original); delete globalThis.__loadBidKeywords; });
    window.history.replaceState(null, "", `/bids?view=${view}&bidTypes=CONSTRUCTION&keyword=실내`);
    const initialUrlState = readPublicBidListUrlState(new URLSearchParams(window.location.search));
    const root = await mount(BidListClient, {
      initialUrlState, initialQuery: buildPublicBidListQuery(initialUrlState, null),
      initialResult: { items: readFigmaBidRows(count, true), totalCount: count, totalPages: count, page: 1 },
      regionError: false, regions: [],
    });
    t.after(async () => { await act(async () => root.unmount()); });
    const isDimmed = () => Boolean(button("공사").closest(".opacity-40"));
    assert.equal(isDimmed(), dimmed);
    const request = Promise.withResolvers();
    globalThis.__loadBidKeywords = () => request.promise;
    await event(button("지우기"), "click");
    assert.ok(document.querySelector('[aria-busy="true"]'));
    const loading = isDimmed();
    await act(async () => request.reject(new Error("offline")));
    assert.match(document.body.textContent, /기존 결과는 그대로 유지했어요/);
    assert.deepEqual([loading, isDimmed()], [dimmed, dimmed]);
  });
}

for (const [tab, frameId, dimmed] of [
  ["전체", "2085:70948", false],
  ["마감", "2110:12863", true],
  ["개찰", "3131:58887", true],
]) {
  test(`${tab} 검색 결과에서 필터를 열면 선명해지고 닫으면 탭별 진하기로 돌아간다`, async t => {
    const { FigmaBidList } = await vite.ssrLoadModule("/src/features/reference-preview/figma-bid-list.tsx");
    const root = await mount(FigmaBidList, { frameId });
    t.after(async () => { await act(async () => root.unmount()); });
    const filter = button("공사");
    const isDimmed = (element = filter) => Boolean(element.closest(".opacity-40"));
    assert.equal(isDimmed(), dimmed);
    await event(filter, "click");
    assert.equal(isDimmed(document.querySelector('[aria-label="공고 유형 필터"]')), false);
    await event(filter, "click");
    assert.equal(isDimmed(), dimmed);
    const input = document.querySelector('[aria-label="입찰공고 검색"]');
    input.value = "없는검색어";
    await event(input, "input");
    assert.equal(isDimmed(), true);
    await event(document.querySelector("form"), "submit");
    assert.equal(isDimmed(), false);
  });
}

test("공고 날짜가 비어 있으면 날짜 선택을 안내하고 값이 있으면 연월일을 표시한다", async t => {
  const { BidDateField } = await vite.ssrLoadModule("/src/components/bids/bid-date-field.tsx");
  const props = { label: "기간 시작일", className: "", iconSize: 16, onChange: () => {} };
  const root = await mount(BidDateField, { ...props, value: "" });
  t.after(async () => { await act(async () => root.unmount()); });
  assert.equal(document.body.textContent, "날짜 선택");
  await act(async () => root.render(React.createElement(BidDateField, { ...props, value: "2026-05-01" })));
  assert.equal(document.body.textContent, "2026.05.01");
});

test("공고 보기 메뉴 안에서는 열린 상태를 유지하고 검색칸으로 이동하면 탭 변경 없이 닫힌다", async t => {
  const { BidViewSelector } = await vite.ssrLoadModule("/src/components/bids/bid-view-selector.tsx");
  const root = await mount(BidViewSelector, { value: "ALL", onValueChange: assert.fail });
  const search = document.createElement("input");
  document.body.append(search);
  t.after(async () => { search.remove(); await act(async () => root.unmount()); });
  const trigger = button("전체 입찰공고");
  await event(trigger, "click");
  await act(async () => button("곧 마감되는 입찰공고").focus());
  assert.equal(trigger.getAttribute("aria-expanded"), "true");
  await act(async () => search.focus());
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
  assert.equal(trigger.textContent, "전체 입찰공고");
});

test("페이지당 공고 수 메뉴에서 검색칸으로 돌아오면 표시 개수를 바꾸지 않고 검색 추천만 남긴다", async t => {
  const { FigmaBidList } = await vite.ssrLoadModule("/src/features/reference-preview/figma-bid-list.tsx");
  const root = await mount(FigmaBidList, { frameId: "2110:12863" });
  t.after(async () => { await act(async () => root.unmount()); });
  const trigger = document.querySelector('[aria-label="페이지당 공고 수"]');
  await event(trigger, "click");
  await act(async () => button("20개씩 표시").focus());
  assert.equal(trigger.getAttribute("aria-expanded"), "true");
  await act(async () => document.querySelector('[aria-label="입찰공고 검색"]').focus());
  assert.ok(choices("추천 검색어").includes("실내공사"));
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
  assert.equal(trigger.textContent, "10개씩 표시");
});

test("마감 검색 결과에서 필터 안을 이동하면 필터를 유지하고 검색칸에 들어가면 추천만 남긴다", async t => {
  const { FigmaBidList } = await vite.ssrLoadModule("/src/features/reference-preview/figma-bid-list.tsx");
  const root = await mount(FigmaBidList, { frameId: "2110:12863" });
  t.after(async () => { await act(async () => root.unmount()); });
  const panel = () => document.querySelector('[aria-label="공고 유형 필터"]');
  await event(button("공사"), "click");
  await act(async () => button("용역").focus());
  assert.ok(panel());
  const input = document.querySelector('[aria-label="입찰공고 검색"]');
  await act(async () => input.focus());
  assert.equal(document.activeElement, input);
  assert.ok(choices("추천 검색어").includes("실내공사"));
  assert.equal(panel() !== null, false, "검색 추천과 공고 유형 필터가 겹치지 않아야 한다");
});

test("새 빈 화면은 마감 공고로 열리고 개찰 검색 결과와 구분된다", async () => {
  const { bidFrameState } = await vite.ssrLoadModule("/src/data/reference-preview/figma-bids.ts");
  const { bidListFrames } = await vite.ssrLoadModule("/src/data/reference-preview/figma-coverage.ts");
  assert.ok(bidListFrames.includes("4070:66227"));
  const empty = bidFrameState("4070:66227");
  assert.equal(empty.view, "CLOSING_SOON");
  assert.equal(empty.empty, true);
  assert.equal(empty.filtered, true);
  assert.equal(empty.result, false);
  const results = bidFrameState("3131:58887");
  assert.equal(results.view, "RESULT");
  assert.equal(results.result, true);
  assert.equal(results.empty, false);
});

test("검색 중 뒤로가기로 입력창이 바뀌면 대기 중인 추천 조회와 화면 흐림을 해제한다", async t => {
  const requests = [], active = [];
  globalThis.__loadBidKeywords = async (_, signal) => { requests.push(signal); return { items: [] }; };
  const props = { query: searchQuery, items: [], onSearch: () => {}, onActiveChange: value => active.push(value) };
  const root = await mount(Search, { ...props, key: "공사", initialValue: "공사" });
  t.after(async () => { delete globalThis.__loadBidKeywords; await act(async () => root.unmount()); });
  t.mock.timers.enable({ apis: ["setTimeout"] });
  await event(document.querySelector("input"), "focusin");
  await act(async () => t.mock.timers.tick(500));
  assert.equal(active.at(-1), true);
  await act(async () => root.render(React.createElement(Search, { ...props, key: "신축", initialValue: "신축" })));
  assert.equal(requests[0].aborted, true);
  assert.equal(active.at(-1), false);
  assert.equal(document.querySelector("input").value, "신축");
  assert.deepEqual(choices("추천 검색어"), []);
});

test("개찰 검색의 1순위 업체명과 투찰률은 시안 행에 실제로 표시된다", async () => {
  const { readFigmaBidRows } = await vite.ssrLoadModule("/src/data/reference-preview/figma-bids.ts");
  const { presentPublicBidListRow } = await vite.ssrLoadModule("/src/components/bids/bid-list-presentation.ts");
  const row = presentPublicBidListRow(readFigmaBidRows(1)[0], "/preview/bids");
  assert.equal(row.firstPlaceName, "(주)파인엠이에스");
  assert.equal(row.firstPlaceBidRate, "87.745%");
});
