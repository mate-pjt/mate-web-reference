import assert from "node:assert/strict";
import path from "node:path";
import test, { after, before } from "node:test";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import React, { act } from "react";
import { createServer } from "vite";

const project = fileURLToPath(new URL("../../../", import.meta.url));
const stubs = {
  "next/navigation": 'export function usePathname() { return "/bids"; } export function useSearchParams() { return new URLSearchParams(window.location.search); }',
  "@/lib/fixture-aware-router": "export function useRouter() { return { push() {}, replace() {} }; }",
  "@/features/auth/session/auth-session-provider": "export function useAuthSession() { return globalThis.__returnTest.session; }",
  "@/data/bids/browser-reader": "export function loadPublicBidList(query, signal) { return globalThis.__returnTest.loadList(query, signal); }",
  "./bid-filter-toolbar": "export function BidFilterToolbar() { return null; }",
  "./bid-list-search": "export function BidListSearch() { return null; } export function shouldDimBidFilters() { return false; }",
  "./bid-view-selector": 'import React from "react"; export function BidViewSelector({ onMatchedSelect, onValueChange }) { return [["맞춤", onMatchedSelect], ["개찰 발표", () => onValueChange("RESULT")]].map(([name, onClick]) => React.createElement("button", { key: name, onClick }, name)); }',
  "./bid-list-table": `import React from "react";
    export function BidListTable({ analyses, bids, onPageChange, onReset, resetDisabled }) {
      Object.assign(globalThis.__returnTest, { analyses }).shown.push(bids[0].id);
      return React.createElement("div", null, React.createElement("b", null, bids[0].id), React.createElement("button", { onClick: () => onPageChange(2) }, "2쪽"), React.createElement("button", { onClick: onReset, disabled: resetDisabled }, "초기화"));
    }`,
};
let dom, vite, createRoot, BidListClient, state;

before(async () => {
  dom = new JSDOM("<body></body>", { url: "http://localhost/bids" });
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true });
  ({ createRoot } = await import("react-dom/client"));
  vite = await createServer({
    root: project, appType: "custom", logLevel: "silent", server: { middlewareMode: true },
    resolve: { alias: [
      ...Object.keys(stubs).map(find => ({ find, replacement: "virtual:" + find })),
      { find: "@", replacement: path.join(project, "src") },
    ] },
    plugins: [{
      name: "bid-list-return", enforce: "pre",
      resolveId(source) { return source.startsWith("virtual:") ? "\0" + source : null; },
      load(id) { return id.startsWith("\0virtual:") ? stubs[id.slice(9)] : null; },
    }],
  });
  ({ BidListClient } = await vite.ssrLoadModule("/src/components/bids/bid-list-client.tsx"));
  state = await vite.ssrLoadModule("/src/features/bids/personal-filter-state.ts");
});
after(async () => { await vite?.close(); dom?.window.close(); delete globalThis.__returnTest; });

const list = name => ({ items: [{ id: name }], page: 1, size: 10, totalCount: 300, totalPages: 30, hasNext: true });
const member = (id = 1) => ({
  status: "authenticated", acceptAuthentication() {},
  authentication: { account: { id, email: "member@example.invalid" }, accessToken: "token-" + id, companyContext: null },
});
const guest = { status: "unauthenticated", authentication: null, acceptAuthentication() {} };

/** 저장한 필터는 1번 계정만 공사로 갖고 있다. 목록 이름에 필터와 페이지를 담아 어떤 결과가 보였는지 구분한다. */
function fixture(session) {
  const h = globalThis.__returnTest = {
    session, shown: [], requests: [], writes: [], filterGate: null, filterFails: false, listGate: null, listFails: false,
    async loadList(query) {
      const name = `${query.bidTypes.join() || "전체"}-${query.page}`;
      h.requests.push(name);
      await h.listGate;
      if (h.listFails) throw new Error("목록 조회 실패");
      return list(name);
    },
  };
  globalThis.fetch = async (_url, init) => {
    if (init.method && init.method !== "GET") h.writes.push([init.method, JSON.parse(init.body)]);
    await h.filterGate;
    if (h.filterFails) return Response.json({ isSuccess: false }, { status: 500 });
    const saved = new Headers(init.headers).get("Authorization") === "Bearer token-1";
    return Response.json({ isSuccess: true, data: {
      source: saved ? "SAVED" : "EMPTY_DEFAULT", version: saved ? 1 : null, canImportCompany: false,
      filter: { ...state.emptyPersonalBidNoticeFilter(), bidTypes: saved ? ["CONSTRUCTION"] : [] },
    } });
  };
  dom.window.history.replaceState(null, "", "/bids");
  return h;
}
function serverProps(name = "서버-1") {
  const initialUrlState = state.readPublicBidListUrlState(new URLSearchParams());
  return { initialUrlState, initialQuery: state.buildPublicBidListQuery(initialUrlState, null), initialResult: list(name), regions: [], regionError: false };
}
const settle = () => act(async () => { for (let i = 0; i < 5; i++) await new Promise(resolve => setTimeout(resolve, 0)); });
async function open(props) {
  globalThis.__returnTest.shown = [];
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  await act(async () => root.render(React.createElement(BidListClient, props)));
  await settle();
  return {
    host,
    async click(text) {
      await act(async () => [...host.querySelectorAll("button")].find(b => b.textContent === text).dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true })));
      await settle();
      await act(async () => root.render(React.createElement(BidListClient, props)));
      await settle();
    },
    /** 화면을 그대로 둔 채 다시 그린다. 목록에서 "입찰공고" 메뉴를 다시 누르면 Next가 새 서버 결과를 이렇게 넘긴다. */
    async rerender(nextProps = props) {
      props = nextProps;
      await act(async () => root.render(React.createElement(BidListClient, props)));
      await settle();
    },
    async leave() { await act(async () => root.unmount()); host.remove(); },
  };
}

for (const [name, session, expected] of [["로그인하지 않은 사람", guest, "전체-2"], ["필터를 저장한 회원", member(), "CONSTRUCTION-2"]]) {
  test(`${name}이 2페이지에서 단건을 보고 뒤로 오면 1페이지를 거치지 않고 2페이지를 바로 본다`, async () => {
    const h = fixture(session), props = serverProps();
    let page = await open(props);
    await page.click("2쪽");
    assert.equal(h.shown.at(-1), expected);
    await page.leave();
    h.requests = [];

    page = await open(props);
    assert.deepEqual([...new Set(h.shown)], [expected]);
    assert.deepEqual(h.requests, [], "이미 받은 목록을 다시 받지 않는다");
    await page.leave();
  });
}

test("AI 투찰가를 못 읽으면 목록은 그대로 두고 다시 시도할 수 있고, 같은 공고가 개찰 발표 탭에도 나오면 결과를 새로 읽는다", async () => {
  const h = Object.assign(fixture(member()), { loadList: async () => list(3001) }), readFilter = globalThis.fetch, failed = /AI 투찰가를 불러오지 못했어요/;
  let readAnalyses = () => { throw new Error("offline"); };
  const answer = result => id => Response.json({ isSuccess: true, data: [{ bidNoticeId: Number(id), forecast: { bidAmount: 1000, result }, myCompanyResult: null }] });
  globalThis.fetch = async (url, init) => (String(url).includes("/bid-analysis/") ? readAnalyses(new URL(url, "http://localhost").searchParams.get("ids")) : readFilter(url, init));
  const page = await open(serverProps(3001));
  assert.match(page.host.textContent, failed);
  assert.equal(page.host.querySelector("b").textContent, "3001");
  readAnalyses = answer(null);
  await page.click("다시 시도");
  assert.doesNotMatch(page.host.textContent, failed);
  assert.equal(h.analyses.get(3001).forecast.result, null);
  readAnalyses = answer({ position: "ELIGIBLE", openingRank: 3, belowMinimumOrder: null, sameAmountCompanyCount: 1 });
  await page.click("개찰 발표");
  assert.equal(h.shown.at(-1), 3001);
  assert.equal(h.analyses.get(3001).forecast.result.openingRank, 3);
  await page.leave();
});

test("맞춤 공고에서 단건을 보고 뒤로 오면 필터를 다시 확인하는 동안에도 목록이 그대로 보인다", async () => {
  const h = fixture(member()), props = serverProps();
  let page = await open(props);
  await page.click("맞춤");
  assert.match(dom.window.location.search, /matched=1/);
  await page.leave();

  let release;
  h.filterGate = new Promise(resolve => { release = resolve; });
  page = await open(props);
  const reset = () => [...page.host.querySelectorAll("button")].find(b => b.textContent === "초기화");
  assert.equal(page.host.querySelector("b")?.textContent, "CONSTRUCTION-1");
  assert.doesNotMatch(page.host.textContent, /불러오고 있어요/);
  assert.equal(reset().disabled, true, "필터를 저장할 수 있을 때까지 초기화를 막는다");
  release();
  await settle();
  assert.equal(reset().disabled, false);
  assert.deepEqual([...new Set(h.shown)], ["CONSTRUCTION-1"]);

  await page.click("초기화");
  assert.deepEqual(h.writes, [["POST", { expectedVersion: 1 }]], "다시 확인한 버전으로 초기화를 요청한다");
  await page.leave();
});

test("맞춤 공고로 돌아온 뒤 필터를 다시 확인하지 못하면 초기화할 수 있는 목록 대신 안내를 보인다", async () => {
  const h = fixture(member()), props = serverProps();
  let page = await open(props);
  await page.click("맞춤");
  await page.leave();

  h.filterFails = true;
  page = await open(props);
  assert.match(page.host.textContent, /맞춤 필터를 불러온 뒤 공고를 확인할 수 있어요/);
  assert.doesNotMatch(page.host.textContent, /초기화/);
  await page.leave();
});

test("다른 계정으로 바뀐 뒤 돌아오면 앞사람의 필터 결과를 보이지 않는다", async () => {
  const h = fixture(member(1)), props = serverProps();
  let page = await open(props);
  await page.click("2쪽");
  await page.leave();

  h.session = member(2);
  page = await open(props);
  assert.equal(h.shown.some(name => name.startsWith("CONSTRUCTION")), false);
  assert.equal(h.shown.at(-1), "전체-2");
  await page.leave();
});

test("목록을 새로 열면 떠나기 전 상태 대신 새로 받은 결과를 보인다", async () => {
  const h = fixture(guest);
  let page = await open(serverProps());
  await page.click("2쪽");
  await page.leave();

  dom.window.history.replaceState(null, "", "/bids");
  page = await open(serverProps("새 서버-1"));
  assert.deepEqual([...new Set(h.shown)], ["새 서버-1"]);
  await page.leave();
});

test("로그인이 풀려 목록을 다시 받던 중에 떠났다가 돌아오면 앞사람의 필터 결과를 보이지 않는다", async () => {
  const h = fixture(member(1)), props = serverProps();
  let page = await open(props);
  await page.click("2쪽");
  h.session = guest;
  h.listGate = new Promise(() => {});
  await page.rerender();
  assert.equal(h.requests.at(-1), "전체-2", "비로그인 목록을 받는 중이다");
  await page.leave();

  h.listGate = null;
  page = await open(props);
  assert.equal(h.shown.some(name => name.startsWith("CONSTRUCTION")), false);
  assert.equal(h.shown.at(-1), "전체-2");
  await page.leave();
});

test("마지막 목록을 받지 못한 채 떠났다가 돌아오면 다시 받는다", async () => {
  const h = fixture(guest), props = serverProps();
  let page = await open(props);
  h.listFails = true;
  await page.click("2쪽");
  await page.leave();

  Object.assign(h, { listFails: false, requests: [] });
  page = await open(props);
  assert.deepEqual(h.requests, ["전체-2"]);
  assert.equal(h.shown.at(-1), "전체-2");
  await page.leave();
});

test("같은 첫 결과라도 주소가 다르면 떠나기 전 목록을 보이지 않는다", async () => {
  const h = fixture(guest), props = serverProps();
  let page = await open(props);
  await page.click("2쪽");
  await page.leave();

  dom.window.history.replaceState(null, "", "/bids");
  page = await open(props);
  assert.deepEqual([...new Set(h.shown)], ["서버-1"]);
  await page.leave();
});

test("목록에서 입찰공고 메뉴를 다시 누른 뒤에도 2페이지로 바로 돌아온다", async () => {
  const h = fixture(guest), renewed = serverProps("새 서버-1");
  let page = await open(serverProps());
  await page.rerender(renewed);
  await page.click("2쪽");
  await page.leave();

  page = await open(renewed);
  assert.deepEqual([...new Set(h.shown)], ["전체-2"]);
  await page.leave();
});
