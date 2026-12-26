import assert from "node:assert/strict";
import test from "node:test";
import { screenTests } from "./react-test-kit.mjs";

const { mount: mountScreen, load, click, type, submit, text, requests, member, passTime } = screenTests("forecast-screens-tests");

const fixture = (name) => load(`/src/features/reference-preview/live-fixtures/${name}.ts`);
const createRuntime = async (scenario = "analysis") => (await fixture("runtime")).createLiveFixtureRuntime(scenario);
/** AI 예측 목록을 주소에 적은 조건으로 연다. */
async function mountList({ search = "", account = member, scenario, runtime, respond } = {}) {
  window.history.replaceState(null, "", `/forecasts${search}`);
  const { handler } = runtime ?? await createRuntime(scenario);
  await mountScreen({ screen: "/src/features/bid-analysis/forecast-list-screen.tsx", component: "ForecastListScreen", account, handler, respond });
}
const rows = () => [...document.querySelectorAll("tbody tr")];
/** 그 열의 값. 칸마다 휴대폰에서만 보이는 열 이름이 앞에 붙어 있다. */
const cell = (row, label) => [...row.cells].map((item) => item.textContent).find((content) => content.startsWith(label))?.slice(label.length);
const names = () => rows().map((row) => row.querySelector("a").textContent);
const link = (label) => [...document.querySelectorAll("a")].find((item) => item.textContent === label)?.getAttribute("href");
const lastList = () => new URL(requests.findLast((url) => url.startsWith("/api/v1/bid-analysis/forecasts?")), "http://localhost").searchParams;
/** 주소에 담은 조건. 예: { page: "2" } */
const address = () => Object.fromEntries(new URLSearchParams(window.location.search));

test("로그인하기 전에는 성적만 보여 주고, 로그인하면 보던 조건으로 돌아오게 한다", async () => {
  await mountList({ search: "?bidType=SERVICE&sort=AVERAGE_MULTIPLE", account: null });
  assert.deepEqual(requests, ["/api/v1/bid-notices/forecast-scorecard"]);
  assert.match(text(), /AI 투찰가는 최근 개찰 150건에서 참여 업체 평균보다 1\.4배 유리했어요/);
  assert.equal(link("AI 성적표 보기"), "/forecasts/scorecard");
  assert.equal(link("로그인하기"), `/auth?returnTo=${encodeURIComponent("/forecasts?bidType=SERVICE&sort=AVERAGE_MULTIPLE")}`);
  assert.equal(rows().length, 0);
});

test("먼저 마감하는 공고부터 보여 주고, 금액은 그 공고를 열었을 때와 같다", async () => {
  await mountList();
  assert.deepEqual(Object.fromEntries(lastList()), { matchedOnly: "false", sort: "CLOSING_SOON", page: "0", size: "20" });
  const { notices } = (await fixture("analysis-world")).readAnalysisWorld(), { handler } = await createRuntime();
  assert.match(text(), new RegExp(`마감 전 공고${notices.length}건`));
  assert.deepEqual(names(), notices.slice(0, 20).map(({ noticeName }) => noticeName));
  for (const [index, row] of rows().entries()) {
    const { bidNoticeId, baseAmount } = notices[index];
    const { data: { forecast } } = await (await handler(new URL(`/api/v1/bid-analysis/bid-notices/${bidNoticeId}/forecast`, "http://localhost"), {})).json();
    assert.equal(row.querySelector("a").getAttribute("href"), `/forecasts/${bidNoticeId}`);
    assert.match(cell(row, "기초금액"), new RegExp(`^${baseAmount.toLocaleString("ko-KR")}원$`));
    assert.match(cell(row, "AI 투찰가"), new RegExp(`^${forecast.recommended.bidAmount.toLocaleString("ko-KR")}원`));
    assert.match(cell(row, "예상 참여"), new RegExp(`^${forecast.expectedCompanyCount}곳`));
  }
  // 휴대폰에서 감추는 마감과 기초금액은 공고명 아래에 적는다.
  assert.match(rows()[0].cells[0].textContent, /\d\d\.\d\d 10:00 마감 · \d+(시간|일) 남음기초금액 [\d,]+원$/);
});

test("금액을 계산할 수 없게 된 공고도 목록에 남기고 까닭을 적는다", async () => {
  await mountList({ respond: async (url, read) => {
    if (!url.startsWith("/api/v1/bid-analysis/forecasts?")) return undefined;
    const page = await read();
    return { ...page, notices: page.notices.map((notice, index) => (index === 1 ? { ...notice, forecast: null } : notice)) };
  } });
  const changed = rows()[1];
  assert.equal(rows().length, 20);
  assert.equal(cell(changed, "AI 투찰가"), "금액 없음공고 조건이 바뀌었어요");
  for (const label of ["1순위 확률", "기초금액", "예상 참여", "하한선 미달"]) assert.equal(cell(changed, label), "-");
  assert.match(changed.cells[0].textContent, /마감 · \d+(시간|일) 남음$/);
  assert.match(changed.querySelector("a").getAttribute("href"), /^\/forecasts\/\d+$/);
});

test("조건을 바꾸면 주소와 목록이 함께 바뀌고 첫 쪽부터 다시 본다", async () => {
  await mountList({ search: "?entry=home" });
  const steps = [
    [() => click("2페이지"), { page: "2" }, { page: "1" }],
    [() => click("공사"), { bidType: "CONSTRUCTION" }, { bidType: "CONSTRUCTION", page: "0" }],
    [() => click("내 맞춤 공고"), { bidType: "CONSTRUCTION", matched: "1" }, { bidType: "CONSTRUCTION", matchedOnly: "true" }],
    [async () => { await click("순서"); await click("1순위 확률 높은순"); }, { bidType: "CONSTRUCTION", matched: "1", sort: "FIRST_PLACE_PROBABILITY" }, { sort: "FIRST_PLACE_PROBABILITY" }],
    [async () => { await click("전체 공고"); await click("전체"); await type("공고 검색", " 한빛시 "); await submit(); }, { keyword: "한빛시", sort: "FIRST_PLACE_PROBABILITY" }, { keyword: "한빛시", matchedOnly: "false" }],
  ];
  for (const [change, expectedAddress, expectedRequest] of steps) {
    await change();
    assert.deepEqual(address(), { entry: "home", ...expectedAddress });
    const sent = Object.fromEntries(lastList());
    assert.deepEqual({ ...sent, ...expectedRequest }, sent);
  }
  assert.ok(names().length > 0 && names().every((name) => name.includes("한빛시")));
  const chances = rows().map((row) => Number.parseFloat(cell(row, "1순위 확률")));
  assert.deepEqual(chances, chances.toSorted((a, b) => b - a));
  await click("검색어 지우기");
  assert.deepEqual(address(), { entry: "home", sort: "FIRST_PLACE_PROBABILITY" });
  assert.equal(lastList().has("keyword"), false);
});

test("화면이 다시 그려지기 전에 잇달아 바꿔도 앞서 고른 조건이 남는다", async () => {
  await mountList();
  await click("공사", "내 맞춤 공고");
  assert.deepEqual(address(), { bidType: "CONSTRUCTION", matched: "1" });
  assert.equal(lastList().get("bidType"), "CONSTRUCTION");
});

test("주소에 모르는 값이 있으면 처음 상태로 본다", async () => {
  await mountList({ search: "?bidType=ALIEN&sort=NAME&page=-3&matched=yes" });
  assert.deepEqual(Object.fromEntries(lastList()), { matchedOnly: "false", sort: "CLOSING_SOON", page: "0", size: "20" });
});

test("보여 줄 공고가 없으면 이유에 맞는 말을 한다", async () => {
  for (const [search, scenario, message] of [
    ["?keyword=없는공고", "analysis", /'없는공고'에 맞는 공고가 없어요/],
    ["?matched=1", "analysis-empty", /맞춤 조건에 맞는 공고가 없어요\. 조건을 바꾸거나 전체 공고를 보세요/],
    ["", "analysis-empty", /지금 AI 투찰가가 나온 공고가 없어요/],
  ]) {
    await mountList({ search, scenario });
    assert.match(text(), message);
  }
  assert.equal(link("조건 바꾸기"), undefined);
  // 보는 동안 공고가 마감되어 뒤쪽이 사라졌을 때
  await mountList({ search: "?page=9" });
  assert.match(text(), /이 쪽에 있던 공고는 마감됐어요/);
  await click("처음부터 보기");
  assert.deepEqual([address(), rows().length], [{}, 20]);
});

test("새 조건의 목록이 오기 전에는 앞 목록이 비었던 까닭을 그대로 둔다", async () => {
  const neverArrives = new Promise(() => {});
  await mountList({ search: "?keyword=없는공고", respond: (url) => (url.includes("/forecasts?") && !url.includes("keyword") ? neverArrives : undefined) });
  await click("검색어 지우기");
  assert.deepEqual(address(), {});
  assert.match(text(), /'없는공고'에 맞는 공고가 없어요/);
});

test("열어 둔 사이에 마감된 공고는 마감됐다고 적고, 목록을 다시 읽어 뺀다", async (t) => {
  const { notices } = (await fixture("analysis-world")).readAnalysisWorld(), [first, second] = notices;
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: Date.parse(first.closesAt) - 90_000 });
  let offline = false;
  const lists = () => requests.filter((url) => url.includes("/forecasts?")).length;
  await mountList({ respond: (url) => { if (offline && url.includes("/forecasts?")) throw new Error("offline"); } });
  assert.match(cell(rows()[0], "마감"), /2분 남음$/);
  // 분이 바뀌는 순간마다 새로 계산한다.
  await passTime(t.mock.timers, 30_000);
  assert.match(cell(rows()[0], "마감"), /1분 남음$/);
  assert.equal(lists(), 1);
  // 다시 읽지 못하면 보던 목록을 그대로 두고 다음 분에 또 읽는다.
  offline = true;
  await passTime(t.mock.timers, 60_000);
  assert.match(cell(rows()[0], "마감"), /마감됨$/);
  assert.deepEqual([lists(), rows().length], [2, 20]);
  offline = false;
  await passTime(t.mock.timers, 60_000);
  assert.deepEqual([lists(), names()[0]], [3, second.noticeName]);
  assert.match(text(), new RegExp(`마감 전 공고${notices.length - 1}건`));
  // 마감된 공고가 없으면 다시 읽지 않는다.
  await passTime(t.mock.timers, 60_000);
  assert.equal(lists(), 3);
});

test("새 조건의 목록을 읽는 사이에 앞 목록의 공고가 마감돼도 하던 요청을 그대로 기다린다", async (t) => {
  const [first] = (await fixture("analysis-world")).readAnalysisWorld().notices, neverArrives = new Promise(() => {});
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: Date.parse(first.closesAt) - 10_000 });
  await mountList({ respond: (url) => (url.includes("keyword") ? neverArrives : undefined) });
  await type("공고 검색", "한빛시");
  await submit();
  await passTime(t.mock.timers, 1_000);
  assert.equal(lastList().get("keyword"), "한빛시");
  const sent = requests.length;
  await passTime(t.mock.timers, 10_000);
  assert.match(cell(rows()[0], "마감"), /마감됨$/);
  assert.equal(requests.length, sent);
});

test("공고 상세에 적힌 공고번호나 발주기관으로도 찾는다", async () => {
  const { sourceKey, header } = (await fixture("bids")).createBidsFixtureData("analysis", 20_003).detailProps.detail;
  await mountList({ search: `?keyword=${sourceKey.bidNtceNo}` });
  assert.deepEqual(names(), [header.noticeName]);
  await mountList({ search: "?keyword=누리도 소방본부" });
  assert.ok(rows().length > 0 && rows().every((row) => row.cells[0].textContent.includes("물품 · 누리도 소방본부")));
});

test("내 맞춤 공고는 같은 미리보기의 입찰공고에 저장한 조건으로 고른다", async () => {
  const runtime = await createRuntime(), current = new URL("http://localhost/api/v1/bid-notice-filters/current");
  const read = async (init = {}) => (await (await runtime.handler(current, init)).json()).data;
  // 저장한 조건이 없으면 서버처럼 모든 공고가 맞는다.
  await mountList({ search: "?matched=1", runtime });
  assert.match(text(), /마감 전 공고26건/);
  const { filter, version } = await read();
  await read({ method: "PUT", body: JSON.stringify({ expectedVersion: version, filter: { ...filter, bidTypes: ["CONSTRUCTION"], amountType: "BASE_PRICE", amountMin: 100_000_000 } }) });
  await mountList({ search: "?matched=1", runtime });
  const { notices } = (await fixture("analysis-world")).readAnalysisWorld();
  assert.deepEqual(names(), notices.filter(({ agency, baseAmount }) => agency.bidType === "CONSTRUCTION" && baseAmount >= 100_000_000).map(({ noticeName }) => noticeName));
  assert.ok(rows().length > 0 && rows().length < 20);
  await click("전체 공고");
  assert.match(text(), /마감 전 공고26건/);
});

test("목록을 읽지 못하면 다시 시도할 수 있고, 성적을 읽지 못해도 목록은 보여 준다", async () => {
  let failing = true;
  await mountList({ respond: (url) => { if (url.includes("scorecard") || failing) throw new Error("offline"); } });
  assert.match(text(), /AI 투찰가를 불러오지 못했어요/);
  assert.doesNotMatch(text(), /AI 투찰가는 최근/);
  failing = false;
  await click("다시 시도");
  assert.equal(rows().length, 20);
});

test("공고 예측은 공고 정보와 그 업무의 성적을 함께 보여 주고, 로그인하면 이 화면으로 돌아온다", async () => {
  const { detail } = (await fixture("bids")).createBidsFixtureData("analysis", 20_000).detailProps, { handler } = await createRuntime();
  const mount = (account) => mountScreen({ screen: "/src/features/bid-analysis/forecast-notice-screen.tsx", component: "ForecastNoticeScreen", props: { detail }, account, handler });
  await mount(null);
  assert.equal(document.querySelector("h1").textContent, detail.header.noticeName);
  assert.equal(link("로그인하기"), `/auth?returnTo=${encodeURIComponent("/forecasts/20000")}`);
  assert.equal(link("공고 상세 보기"), "/bids/20000");
  assert.equal(link("이 기관의 개찰 분석 보기"), `/analysis/agencies?keyword=${encodeURIComponent(detail.agencies.demandAgency.name)}`);
  const type = { CONSTRUCTION: "공사", SERVICE: "용역", GOODS: "물품" }[detail.header.bidType];
  assert.match(text(), new RegExp(`${type} 공고의 AI 성적평균 대비[\\d.]+배하한선 미달[\\d.]+%10위 안[\\d.]+%최근 ${type} 개찰 \\d+건`));
  await mount(member);
  assert.match(text(), /이 공고는 [\d,]+원에 넣는 걸 추천해요/);
});

test("AI 예측과 투찰 분석은 저마다 자기 화면만 탭으로 보여 준다", async () => {
  const tabs = () => { const menu = document.querySelector("nav[aria-label='AI 예측'], nav[aria-label='투찰 분석']"); return [menu.getAttribute("aria-label"), ...[...menu.children].map((tab) => tab.textContent)]; };
  await mountList();
  assert.deepEqual(tabs(), ["AI 예측", "AI 투찰가", "AI 성적표"]);
  assert.equal(document.querySelector("a[aria-current=page]").textContent, "AI 투찰가");
  const { handler } = await createRuntime();
  await mountScreen({ screen: "/src/features/bid-analysis/agency-list-screen.tsx", component: "AgencyListScreen", handler });
  assert.deepEqual(tabs(), ["투찰 분석", "투찰 성적", "업체 랭킹", "발주기관"]);
});
