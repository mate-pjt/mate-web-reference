import assert from "node:assert/strict";
import test from "node:test";
import { screenTests } from "./react-test-kit.mjs";

const { mount: mountScreen, load, click, tap, text, requests, member } = screenTests("analysis-screens-tests");

async function mount({ target = null, account = member, respond } = {}) {
  const { createAnalysisPagesFixtureHandler } = await load("/src/features/reference-preview/live-fixtures/analysis-pages.ts");
  await mountScreen({ screen: "/src/features/bid-analysis/performance-screen.tsx", component: "PerformanceScreen", props: { target }, account, handler: createAnalysisPagesFixtureHandler("analysis", () => true), respond });
}
const rowsOf = (caption) => [...document.querySelectorAll("table")].find((table) => table.caption?.textContent === caption).querySelectorAll("tbody tr");

test("우리 회사 성적은 금액이 유리했는지와 결과가 운이었는지를 나눠 말한다", async () => {
  await mount();
  assert.match(text(), /92번 투찰해서 2번 1순위가 됐어요/);
  assert.match(text(), /참여 업체 평균보다 1\.3배 유리한 금액을 골라 왔어요\. 실제 1순위도 이 금액으로 기대할 수 있는 만큼 나왔어요/);
  assert.match(text(), /다시 계산할 수 없는 투찰 3번은 뺐어요/);
  assert.deepEqual(requests, ["/api/v1/bid-analysis/my-company/performance?months=6", "/api/v1/bid-analysis/my-company/openings?months=6&firstPlaceOnly=false&page=0&size=10"]);
  assert.equal(rowsOf("공고별 투찰 결과").length, 10);
});

test("1순위만 보기는 첫 쪽부터 다시 읽는다", async () => {
  await mount();
  await click("2");
  assert.match(requests.at(-1), /page=1&size=10$/);
  await click("1순위만 보기");
  assert.match(requests.at(-1), /firstPlaceOnly=true&page=0&size=10$/);
  assert.equal(rowsOf("공고별 투찰 결과").length, 2);
});

test("기간이나 업무를 바꾸면 그 조건으로 다시 계산한다", async () => {
  await mount({ target: 5 });
  await click("물품");
  assert.ok(requests.includes("/api/v1/bid-analysis/bidders/5/performance?months=6&bidType=GOODS"));
  await click("3개월");
  assert.ok(requests.includes("/api/v1/bid-analysis/bidders/5/performance?months=3&bidType=GOODS"));
});

test("미리보기에서도 기간을 바꾸면 그 기간의 개찰만 센다", async () => {
  await mount();
  await click("12개월");
  assert.match(text(), /개찰 2026\.02\.\d\d~2026\.12\.04/);
  await click("3개월");
  assert.match(text(), /92번 투찰해서.*개찰 2026\.10\.19~2026\.12\.04|개찰 2026\.10\.19~2026\.12\.04.*92번 투찰해서/s);
});

test("미리보기에서 공고별 결과의 공고를 누르면 같은 공고와 같은 투찰 결과가 열린다", async () => {
  const [pages, analysis, bids] = await Promise.all(["analysis-pages", "bid-analysis", "bids"].map((name) => load(`/src/features/reference-preview/live-fixtures/${name}.ts`)));
  const read = async (handler, path) => (await (await handler(new URL(path, "http://localhost"), {})).json()).data;
  const { openings } = await read(pages.createAnalysisPagesFixtureHandler("analysis", () => true), "/api/v1/bid-analysis/my-company/openings?months=12&page=0&size=100");
  const handler = analysis.createBidAnalysisFixtureHandler("analysis"), notices = bids.createBidsFixtureHandler("analysis");
  assert.ok(openings.length > 90);
  for (const opening of openings) {
    const { detail } = bids.createBidsFixtureData("analysis", opening.bidNoticeId).detailProps;
    assert.deepEqual([detail.id, detail.header.noticeName, detail.schedule.openAt.slice(0, 10)], [opening.bidNoticeId, opening.noticeName, opening.openedOn]);
    const { company } = await read(handler, `/api/v1/bid-analysis/bid-notices/${opening.bidNoticeId}/bid-results/1/my-company`);
    assert.deepEqual([company.bidAmount, company.openingRank, company.belowMinimumOrder], [opening.bidAmount, opening.openingRank, opening.belowMinimumOrder]);
    assert.ok(Math.abs(company.firstPlaceProbability - opening.firstPlaceProbability) < 0.002);
    // 가장 높은 예비가격은 공고에 적힌 범위의 맨 위 구간에 있다.
    const { draw } = await read(handler, `/api/v1/bid-analysis/bid-notices/${opening.bidNoticeId}/bid-results/1/analysis`);
    const { items: [amount] } = await read(notices, `/api/v1/bid-notices/${opening.bidNoticeId}/base-amounts`);
    assert.equal(Math.ceil(Math.max(...draw.reservePrices.map(({ rate }) => rate)) - 100), amount.reservePriceRangeEndRate);
  }
});

test("피그마 미리보기의 공고는 번호가 겹쳐도 투찰 분석의 개찰로 답하지 않는다", async () => {
  const { createLiveFixtureRuntime } = await load("/src/features/reference-preview/live-fixtures/runtime.ts");
  const read = async (scenario, path) => (await (await createLiveFixtureRuntime(scenario).handler(new URL(path, "http://localhost"), {})).json()).data;
  assert.equal((await read("analysis", "/api/v1/bid-notices/100/bid-results")).results.length, 1);
  assert.equal((await read("figma", "/api/v1/bid-notices/100/bid-results")).results.length, 0);
  assert.equal((await read("figma", "/api/v1/bid-analysis/bid-notices/100/bid-results/1/analysis")).status, "RESERVE_PRICE_MISSING");
  assert.equal((await read("figma", "/api/v1/bid-analysis/bid-notices/100/bid-results/1/my-company")).company, null);
});

test("다른 업체의 성적은 긴 업체명 대신 이 업체라고 적고, 견줄 자료가 없는 표는 비었다고 알린다", async (t) => {
  const errors = t.mock.method(console, "error", () => {});
  // 물품은 한 공고를 여러 분류로 개찰해서 같은 공고가 여러 번 나올 수 있다.
  const oneNotice = (rows) => rows.map((row) => ({ ...row, bidNoticeId: 9 }));
  await mount({ target: 5, respond: async (url, read) => {
    const answer = await read();
    return url.includes("/performance") ? { ...answer, agencies: [], history: oneNotice(answer.history) } : { ...answer, openings: oneNotice(answer.openings) };
  } });
  assert.deepEqual(errors.mock.calls.map((call) => String(call.arguments[0]).slice(0, 80)), []);
  assert.match(text(), /이 업체가 앞선 비율/);
  assert.doesNotMatch(text(), /우리 회사/);
  assert.match(text(), /자주 투찰한 기관보여 드릴 자료가 없어요/);
});

test("흐름 그래프의 설명은 손가락으로 눌러 열고, 다시 누르거나 바깥을 누르면 닫힌다", async () => {
  await mount();
  const chart = document.querySelector('[role="img"][aria-label*="사정률 흐름"]');
  chart.getBoundingClientRect = () => ({ left: 0, width: 940 });
  const isOpen = () => chart.nextElementSibling.textContent.includes("개찰일");
  await tap(chart);
  assert.ok(isOpen());
  // 사정률은 100% 기준과 0% 기준을 함께 적는다.
  assert.match(chart.nextElementSibling.textContent, /우리 회사 투찰\d+\.\d{4}% \([+-]\d+\.\d{4}%\)/);
  await tap(chart);
  assert.ok(!isOpen());
  await tap(chart);
  await tap(document.body, ["pointerdown"]);
  assert.ok(!isOpen());
});

test("금액을 잘못 넣은 투찰이 섞여도 흐름 그래프의 눈금은 늘어나지 않는다", async () => {
  await mount({ respond: async (url, read) => {
    if (!url.includes("/performance")) return undefined;
    const performance = await read();
    return { ...performance, history: performance.history.map((point, index) => (index ? point : { ...point, bidRate: 214748.3647 })) };
  } });
  const scale = document.querySelector('[role="img"][aria-label*="사정률 흐름"]').querySelectorAll(".border-t");
  assert.ok(scale.length <= 9, `눈금 ${scale.length}개`);
});

test("등록한 회사가 없거나 투찰이 없으면 숫자 대신 할 일을 알려 준다", async () => {
  const empty = { bidder: null, from: "2026-10-19", to: "2026-12-04", summary: null, rateZones: [], rateBands: [], history: [], agencies: [], rivals: [] };
  await mount({ respond: () => empty });
  assert.match(text(), /회사를 등록하면 그동안의 투찰 성적을 바로 볼 수 있어요/);
  await mount({ respond: () => ({ ...empty, bidder: { companyName: "(주)새회사", mainRegion: null } }) });
  assert.match(text(), /이 기간에는 분석할 투찰이 없어요/);
});

test("로그인하지 않으면 분석 자료를 부르지 않고 로그인하도록 안내한다", async () => {
  await mount({ account: null });
  assert.match(text(), /로그인하면 우리 회사의 투찰 성적을 볼 수 있어요/);
  await mount({ account: null, target: 5 });
  assert.match(text(), /로그인하면 이 업체의 투찰 성적을 볼 수 있어요/);
  assert.deepEqual(requests, []);
});

test("불러오지 못하면 다시 시도할 수 있다", async () => {
  let failing = true;
  await mount({ respond: () => { if (failing) throw new Error("offline"); } });
  assert.match(text(), /투찰 성적을 불러오지 못했어요/);
  failing = false;
  await click("다시 시도");
  assert.match(text(), /92번 투찰해서/);
});
