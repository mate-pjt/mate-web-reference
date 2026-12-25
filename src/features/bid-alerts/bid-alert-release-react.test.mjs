import assert from "node:assert/strict";
import path from "node:path";
import test, { before, after } from "node:test";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { createServer } from "vite";

let dom, vite, Board;
const rootPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const mocks = {
  "@/lib/fixture-aware-router": 'export function useRouter(){return {push(){},replace(){},refresh(){},back(){}};}',
  "@/components/ui/figma-image": 'import React from "react"; export default function Image({src,alt}) { return React.createElement("img", {src,alt}); }',
  "@/components/ui/fixture-link": 'import React from "react"; export default function Link({children,...p}) { return React.createElement("a",p,children); }',
  "@/components/icons": 'export function RightArrowIcon() { return null; }',
  "@/components/ui/figma-page": 'import React from "react"; export function FigmaPageHeading(){return null;} export function FigmaToast({children}){return React.createElement("p",null,children);}',
  "@/components/my-page-shell": 'import React from "react"; export function MyPageShell({children}){return React.createElement("main",null,children);}',
  "@/components/ui/reference-controls": 'import React from "react"; export function ActionButton({children,tone,...p}){return React.createElement("button",p,children);}',
  "@/components/ui/reference-dialog": 'import React from "react"; export function ReferenceDialog({children,title,footer}){return React.createElement("section",{role:"dialog"},title,children,footer);}',
  "@/features/auth/session/auth-session-provider": 'export function useAuthSession(){return globalThis.__alertTest.session;}',
  "@/data/bid-alerts/client": 'export function getBidAlerts(...args){return globalThis.__alertTest.list(...args);} export function releaseBidAlerts(...args){return globalThis.__alertTest.release(...args);}',
  "@/data/bids/detail-reader": 'export function loadPublicBidDetail(){return Promise.reject(Error("no detail"));}',
  "@/data/company-team/client": 'export function getCurrentCompanyPermissions(...args){return globalThis.__alertTest.permissions(...args);}',
  "@/data/company-profile/client": `
    export function getCompanyBasicProfile(...args){return globalThis.__alertTest.basic(...args);}
    export function getCompanyConstructionCapabilities(...args){return globalThis.__alertTest.capabilities(...args);}
    export function getCompanyProfileChangeProposals(...args){return globalThis.__alertTest.proposals(...args);}
  `,
};
before(async () => {
  dom = new JSDOM("<html><body></body></html>", { url: "http://localhost/my/alerts" });
  Object.defineProperties(globalThis, { window: { configurable: true, value: dom.window }, document: { configurable: true, value: dom.window.document }, HTMLElement: { configurable: true, value: dom.window.HTMLElement }, MouseEvent: { configurable: true, value: dom.window.MouseEvent }, IS_REACT_ACT_ENVIRONMENT: { configurable: true, value: true } });
  vite = await createServer({ root: rootPath, appType: "custom", logLevel: "silent", resolve: { alias: [...Object.keys(mocks).map(find => ({ find, replacement: "virtual:alert-test:" + find })), { find: "@", replacement: path.join(rootPath, "src") }] }, server: { middlewareMode: true }, plugins: [{ name: "alert-release-tests", enforce: "pre", resolveId(id) { if (id.startsWith("virtual:alert-test:")) return "\0" + id; }, load(id) { if (id.startsWith("\0virtual:alert-test:")) return mocks[id.slice("\0virtual:alert-test:".length)]; } }] });
  Board = (await vite.ssrLoadModule("/src/features/bid-alerts/bid-alert-board.tsx")).BidAlertBoard;
});
after(async () => { await vite?.close(); dom?.window.close(); delete globalThis.__alertTest; });

const counts = total => ({ total, general: total, corrected: 0, closed: 0, resultCompleted: 0, cancelled: 0 });
const alert = id => ({ bidNoticeId: id, bidNtceNo: "R" + id, bidNtceOrd: "000", noticeName: "공고" + id, category: "GENERAL", status: "NORMAL", progressState: "OPEN", bidBeginAt: null, bidCloseAt: null, openAt: null, registeredAt: `2026-10-19T01:00:${String(id).padStart(2, "0")}Z` });
function fixture(ids) {
  const state = { ids: [...ids], releases: [], listCalls: 0 };
  return Object.assign(state, {
    session: { status: "authenticated", authentication: { account: { id: 1 }, accessToken: "token-1" }, refreshAuthentication: async () => {} },
    // 공고는 모두 GENERAL에 두고 20개씩 나눠 돌려준다. 최신 등록(큰 ID)이 먼저 온다.
    list: async (token, category, page = 0) => {
      state.listCalls += 1;
      if (category !== "GENERAL") return { category, page, size: 20, totalPages: 1, totalElements: 0, content: [], counts: counts(state.ids.length) };
      if (page === state.failPage) throw new Error("ALERT_HTTP_500");
      const sorted = [...state.ids].sort((a, b) => b - a);
      return { category, page, size: 20, totalPages: Math.max(1, Math.ceil(state.ids.length / 20)), totalElements: state.ids.length, content: sorted.slice(page * 20, page * 20 + 20).map(alert), counts: counts(state.ids.length) };
    },
  });
}
async function mount() { const host = document.createElement("div"); document.body.replaceChildren(host); const root = createRoot(host); await act(async () => { root.render(React.createElement(Board)); }); await settle(); return root; }
async function settle(fn = () => {}) { await act(async () => { await fn(); await new Promise(resolve => setTimeout(resolve, 0)); }); }
function button(text) { const result = [...document.querySelectorAll("button")].find(b => b.textContent.trim() === text); assert.ok(result, `button ${text}`); return result; }
async function click(element) { await settle(() => element.dispatchEvent(new MouseEvent("click", { bubbles: true }))); }
const cards = () => document.querySelectorAll("article").length;

test("개찰이 끝난 공고에는 우리 회사와 AI 투찰가의 결과를 적고, 백 건이 넘으면 나눠 물어 일부를 못 읽어도 읽은 값은 돌려준다", async (t) => {
  const h = globalThis.__alertTest = fixture([]);
  h.list = async (token, category) => ({ category, page: 0, size: 20, totalPages: 1, totalElements: 2, counts: counts(2), content: category === "RESULT_COMPLETED" ? [alert(1), alert(2)].map(item => ({ ...item, category })) : [] });
  const asked = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(new Headers(init.headers).get("Authorization"), "Bearer token-1");
    const ids = new URL(url, "http://localhost").searchParams.get("ids").split(",").map(Number);
    asked.push(ids.length);
    if (ids.length === 20) throw new Error("offline");
    const forecast = { bidAmount: 1000, result: { position: "BELOW_MINIMUM", openingRank: null, belowMinimumOrder: 3, sameAmountCompanyCount: 1 } };
    return Response.json({ isSuccess: true, code: "COMMON200", data: ids.map(bidNoticeId => ({ bidNoticeId, forecast: bidNoticeId === 1 ? forecast : null, myCompanyResult: bidNoticeId === 1 ? { position: "ELIGIBLE", openingRank: 11, belowMinimumOrder: null, sameAmountCompanyCount: 1 } : null })) });
  });
  const root = await mount();
  await settle();
  const card = id => [...document.querySelectorAll("article")].find(item => item.textContent.includes(`공고${id}`)).textContent;
  assert.match(card(1), /우리 회사11위AI 투찰가미달 3번째/);
  assert.doesNotMatch(card(2), /우리 회사|AI 투찰가/);
  const { loadBidNoticeAnalyses } = await vite.ssrLoadModule("/src/data/bid-analysis/notice-analysis.ts");
  const loaded = await loadBidNoticeAnalyses("token-1", Array.from({ length: 120 }, (_, index) => index + 1), new AbortController().signal);
  assert.deepEqual([loaded.analyses.size, loaded.failure.status], [100, "rejected"]);
  assert.deepEqual(asked, [2, 100, 20]);
  await settle(() => root.unmount());
});

test("더 본 공고의 개찰 결과를 못 읽어도 읽은 결과는 남기고, 다시 시도하면 못 읽은 공고만 묻는다", async (t) => {
  const h = globalThis.__alertTest = fixture([]);
  // 개찰이 끝난 공고 40건을 20건씩 나눠 준다.
  h.list = async (token, category, page = 0) => ({ category, page, size: 20, totalPages: 2, totalElements: 40, counts: counts(40), content: category === "RESULT_COMPLETED" ? Array.from({ length: 20 }, (_, index) => ({ ...alert(40 - page * 20 - index), category })) : [] });
  const asked = [];
  let failing = false;
  t.mock.method(globalThis, "fetch", async (url) => {
    const ids = new URL(url, "http://localhost").searchParams.get("ids").split(",").map(Number);
    asked.push(ids.length);
    if (failing) throw new Error("offline");
    return Response.json({ isSuccess: true, code: "COMMON200", data: ids.map(bidNoticeId => ({ bidNoticeId, forecast: null, myCompanyResult: { position: "ELIGIBLE", openingRank: 11, belowMinimumOrder: null, sameAmountCompanyCount: 1 } })) });
  });
  const failed = /우리 회사와 AI 투찰가의 개찰 결과를 불러오지 못했어요/;
  const ranked = () => [...document.querySelectorAll("article")].filter(card => card.textContent.includes("우리 회사11위")).length;
  const press = async name => { await click(button(name)); await settle(); };
  const root = await mount();
  await settle();
  failing = true;
  await press("더 보기");
  assert.deepEqual([cards(), ranked(), asked], [40, 20, [20, 20]]);
  assert.match(document.body.textContent, failed);
  failing = false;
  await press("다시 시도");
  assert.deepEqual([ranked(), asked], [40, [20, 20, 20]]);
  assert.doesNotMatch(document.body.textContent, failed);
  await settle(() => root.unmount());
});

test("선택 해제는 고른 공고만 한 요청으로 해제하고 응답 counts로 배지를 바꾼다", async () => {
  const h = globalThis.__alertTest = fixture([1, 2, 3, 4]);
  h.release = async (token, target) => { h.releases.push({ token, target }); return { releasedCount: 2, counts: counts(2) }; };
  const root = await mount();
  assert.equal(cards(), 4);
  await click(button("편집"));
  assert.equal(button("해제").disabled, true);
  assert.equal(button("해제").getAttribute("aria-label"), "선택 해제");
  assert.doesNotMatch(document.body.textContent, /전체 해제/);
  await click(document.querySelector('[aria-label="공고1 1 선택"]'));
  await click(document.querySelector('[aria-label="공고3 3 선택"]'));
  await click(button("해제"));
  assert.match(document.body.textContent, /공고 알림을 해제할까요\?/);
  const callsBeforeRelease = h.listCalls;
  await click(button("해제하기"));
  assert.deepEqual(h.releases, [{ token: "token-1", target: { scope: "SELECTED", bidNoticeIds: [1, 3] } }]);
  assert.equal(h.listCalls, callsBeforeRelease, "한 페이지뿐이면 목록을 다시 읽지 않는다");
  assert.equal(cards(), 2);
  assert.ok(button("전체2"));
  assert.match(document.body.textContent, /공고 알림을 해제했어요/);
  await settle(() => root.unmount());
});

test("전체 탭에서 전체선택 후 해제하면 확인한 공고 번호만 보낸다", async () => {
  const h = globalThis.__alertTest = fixture([1, 2, 3]);
  h.release = async (token, target) => { h.releases.push(target); return { releasedCount: 3, counts: counts(0) }; };
  const root = await mount();
  await click(button("편집"));
  await click(button("전체선택"));
  assert.equal(document.querySelectorAll('[role="checkbox"][aria-checked="true"]').length, 3);
  await click(button("해제"));
  assert.doesNotMatch(document.body.textContent, /다른 분류를 포함해/);
  await click(button("유지하기"));
  assert.deepEqual(h.releases, []);
  await click(button("전체선택"));
  assert.equal(button("해제").disabled, true);
  await click(button("전체선택"));
  await click(button("해제"));
  await click(button("해제하기"));
  assert.deepEqual(h.releases, [{ scope: "SELECTED", bidNoticeIds: [3, 2, 1] }]);
  assert.match(document.body.textContent, /아직 설정된 알림이 없어요/);
  await settle(() => root.unmount());
});

test("분류 탭의 전체 해제는 ALL 범위로 요청하고 목록과 배지를 비운다", async () => {
  const h = globalThis.__alertTest = fixture([1, 2, 3]);
  h.release = async (token, target) => { h.releases.push(target); return { releasedCount: 3, counts: counts(0) }; };
  const root = await mount();
  await click(button("일반3"));
  await click(button("편집"));
  assert.ok(button("선택 해제"));
  await click(button("전체 해제"));
  assert.match(document.body.textContent, /모든 공고 알림을 해제할까요\?/);
  // 전체 해제는 지금 보는 분류와 상관없이 계정의 모든 알림을 해제한다(scope ALL). 확인 창이 그 범위를 알려야 한다.
  assert.match(document.body.textContent, /다른 분류를 포함해 이 계정의 모든 공고 알림이 해제돼요\. 화면에 불러오지 않은 공고도 포함돼요\./);
  await click(button("해제하기"));
  assert.deepEqual(h.releases, [{ scope: "ALL" }]);
  assert.equal(cards(), 0);
  assert.match(document.body.textContent, /아직 설정된 알림이 없어요/);
  await settle(() => root.unmount());
});

test("서버가 400으로 거절하면 1,000개 상한 안내를 보여 주고 목록을 그대로 둔다", async () => {
  const h = globalThis.__alertTest = fixture([1, 2]);
  h.release = async () => { throw new Error("ALERT_HTTP_400"); };
  const root = await mount();
  await click(button("편집"));
  await click(button("전체선택"));
  await click(button("해제"));
  await click(button("해제하기"));
  assert.match(document.querySelector('[role="alert"]').textContent, /한 번에 최대 1,000개까지 해제할 수 있어요/);
  assert.equal(cards(), 2);
  assert.ok(button("전체2"));
  h.release = async () => { throw new Error("ALERT_HTTP_500"); };
  await click(button("해제하기"));
  assert.match(document.querySelector('[role="alert"]').textContent, /공고 알림을 해제하지 못했어요/);
  await settle(() => root.unmount());
});

test("다음 페이지가 남아 있으면 선택 해제 뒤 목록을 다시 읽어 남은 공고로 채운다", async () => {
  const h = globalThis.__alertTest = fixture(Array.from({ length: 25 }, (_, i) => i + 1));
  h.release = async (token, target) => { h.releases.push(target); h.ids = h.ids.filter(id => !target.bidNoticeIds.includes(id)); return { releasedCount: 1, counts: counts(h.ids.length) }; };
  const root = await mount();
  assert.equal(cards(), 20);
  assert.equal(document.querySelector('a[href="/bids/5"]'), null, "첫 페이지에는 공고5가 없다");
  await click(button("편집"));
  assert.ok(button("전체 해제"));
  await click(document.querySelector('[aria-label="공고25 25 선택"]'));
  await click(button("선택 해제"));
  const callsBeforeRelease = h.listCalls;
  await click(button("해제하기"));
  await settle();
  assert.deepEqual(h.releases, [{ scope: "SELECTED", bidNoticeIds: [25] }]);
  assert.ok(h.listCalls > callsBeforeRelease, "해제 뒤 목록을 다시 읽는다");
  assert.equal(cards(), 20);
  assert.ok(document.querySelector('a[href="/bids/5"]'), "다음 페이지에 있던 공고가 이어서 채워진다");
  assert.equal(document.querySelector('a[href="/bids/25"]'), null);
  await settle(() => root.unmount());
});

test("더 보기 실패 뒤 전체 해제에 성공하면 이전 조회 오류를 지우고 빈 화면을 보여 준다", async () => {
  const h = globalThis.__alertTest = fixture(Array.from({ length: 25 }, (_, i) => i + 1));
  h.failPage = 1;
  h.release = async (token, target) => { h.releases.push(target); return { releasedCount: 25, counts: counts(0) }; };
  const root = await mount();
  await click(button("더 보기"));
  assert.match(document.querySelector('[role="alert"]').textContent, /다음 공고를 불러오지 못했어요/);
  await click(button("편집"));
  await click(button("전체 해제"));
  await click(button("해제하기"));
  assert.deepEqual(h.releases, [{ scope: "ALL" }]);
  assert.equal(document.querySelector('[role="alert"]'), null);
  assert.doesNotMatch(document.body.textContent, /목록을 확인하지 못했어요/);
  assert.match(document.body.textContent, /아직 설정된 알림이 없어요/);
  await settle(() => root.unmount());
});

test("취소 탭은 마감과 구분하고 편집 중에는 이동을 막으며 마지막 선택 해제 뒤에는 숫자를 숨긴다", async () => {
  const h = globalThis.__alertTest = fixture([1, 2]);
  const totals = () => ({ ...counts(0), total: h.ids.length, closed: 1, cancelled: h.ids.length - 1 });
  h.list = async (token, category) => {
    const content = h.ids.map(id => ({ ...alert(id), category: id === 1 ? "CLOSED" : "CANCELLED" })).filter(row => row.category === category);
    return { category, content, page: 0, totalPages: 1, counts: totals() };
  };
  h.release = async (token, target) => {
    h.releases.push(target);
    h.ids = h.ids.filter(id => !target.bidNoticeIds.includes(id));
    return { releasedCount: 1, counts: totals() };
  };
  const root = await mount();
  assert.equal(cards(), 2);
  assert.deepEqual([...document.querySelectorAll("button[aria-pressed]")].map(b => b.textContent), ["전체2", "일반", "정정", "마감1", "개찰 완료", "취소1"]);
  await click(button("취소1"));
  assert.equal(button("취소1").getAttribute("aria-pressed"), "true");
  assert.equal(cards(), 1);
  assert.equal(document.querySelector("article a").textContent, "공고2");
  await click(button("편집"));
  assert.equal(button("마감1").disabled, true);
  await click(document.querySelector('[aria-label="공고2 2 선택"]'));
  await click(button("선택 해제"));
  await click(button("해제하기"));
  assert.deepEqual(h.releases, [{ scope: "SELECTED", bidNoticeIds: [2] }]);
  assert.equal(button("취소").getAttribute("aria-pressed"), "true");
  assert.equal(button("편집").disabled, true);
  assert.match(document.body.textContent, /아직 설정된 알림이 없어요/);
  await click(button("전체1"));
  assert.equal(cards(), 1);
  assert.equal(document.querySelector("article a").textContent, "공고1");
  await settle(() => root.unmount());
});

const permissions = ["COMPANY_INFORMATION_VIEW", "COMPANY_INFORMATION_REFRESH_REQUEST", "COMPANY_INFORMATION_CHANGE_REVIEW"];
const refresh = "해가 바뀌어 새로워진 우리 회사 정보를 가장 최신 정보로 업데이트해 보세요!";
const pending = "새로 확인된 우리 회사 정보를 확인하고 최신 정보로 업데이트해보세요!";
const yearEnd = "2026-12-31T23:59:59.999+09:00";
const newYear = "2027-01-01T00:00:00+09:00";
const julyEnd = "2026-07-31T23:59:59.999+09:00";
for (const [name, years, review, text, options = {}] of [
  ["7월에도 모든 업종의 실적이 이전 연도라면 갱신을 안내한다", [2024, 2025], false, refresh, { now: julyEnd }],
  ["7월에도 갱신 안내가 검토할 제안보다 우선한다", [2025], true, refresh, { now: julyEnd }],
  ["미인증 회사에는 지난 연도 실적 갱신을 안내하지 않는다", [2025], false, undefined, { status: "UNVERIFIED" }],
  ["미인증 회사에 검토할 제안이 있으면 제안을 안내한다", [2025], true, pending, { status: "UNVERIFIED" }],
  ["인증 상태를 알 수 없으면 갱신을 안내하지 않는다", [2025], false, undefined, { status: "UNKNOWN" }],
  ["연말에도 이전 연도 실적은 갱신을 안내한다", [2025], false, refresh],
  ["연말에 실적을 요청하고 새해에 응답이 오면 갱신을 먼저 안내한다", [2026], true, refresh, { crossYear: true }],
  ["서울 기준 1월 1일 0시부터 지난해 실적 갱신을 안내한다", [2026], false, refresh, { now: newYear }],
  ["올해 실적이 있으면 검토할 제안을 안내한다", [2026], true, pending],
  ["올해 실적이 섞여 있으면 갱신을 안내하지 않는다", [2025, 2026], false, undefined],
  ["평가 연도가 누락되면 갱신을 안내하지 않는다", [2025, null], false, undefined],
  ["실적이 없으면 갱신을 안내하지 않는다", [], false, undefined],
  ["실적 조회가 실패해도 검토할 제안은 안내한다", [2025], true, pending, { assessmentFailed: true }],
  ["읽기만 가능하면 갱신을 안내하지 않는다", [2025], false, undefined, { readOnly: true }],
  ["소속 전에는 회사 안내가 없다", [2025], true, undefined, { noCompany: true }],
]) {
  test(`알림 설정 공고에서 ${name}`, async t => {
    t.mock.timers.enable({ apis: ["Date"], now: Date.parse(options.now ?? yearEnd) });
    const h = globalThis.__alertTest = fixture([1]);
    if (!options.noCompany) h.session.authentication.companyContext = { companyId: 3, role: "ADMIN" };
    const calls = [];
    h.permissions = async () => { calls.push("권한"); return { permissionCodes: options.readOnly ? permissions.slice(0, 1) : permissions }; };
    h.basic = async () => { calls.push("기본"); return { verificationStatus: options.status ?? "VERIFIED" }; };
    h.capabilities = async () => {
      calls.push("실적");
      if (options.crossYear) t.mock.timers.tick(1);
      if (options.assessmentFailed) throw new Error("실적 조회 실패");
      return { industries: years.map(assessmentYear => ({ assessments: [{ assessmentYear }] })) };
    };
    h.proposals = async () => { calls.push("제안"); return { items: [{ items: [{ status: review ? "PENDING" : "ACCEPTED" }] }] }; };
    const root = await mount();
    t.after(() => settle(() => root.unmount()));
    const banner = document.querySelector('a[href="/my/company"]');
    assert.equal(banner?.textContent, text ? text + "최신 정보 불러오기" : undefined);
    if (options.noCompany) assert.deepEqual(calls, []);
    if (options.readOnly) assert.deepEqual(calls, ["권한"]);
    if (options.now === julyEnd || options.now === newYear) assert.deepEqual(calls.sort(), ["권한", "기본", "실적", "제안"]);
    assert.equal(cards(), 1);
  });
}
