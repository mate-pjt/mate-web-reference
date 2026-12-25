import assert from "node:assert/strict";
import test from "node:test";
import { screenTests } from "./react-test-kit.mjs";

const { mount: mountScreen, load, click, tap, type, submit, text, requests, member } = screenTests("analysis-screens-tests");

const screens = {
  performance: ["performance-screen", "PerformanceScreen"], ranking: ["company-ranking-screen", "CompanyRankingScreen"],
  agencies: ["agency-list-screen", "AgencyListScreen"], agency: ["agency-screen", "AgencyScreen"], scorecard: ["scorecard-screen", "ScorecardScreen"],
};
async function mount(name, { props, account = member, respond } = {}) {
  const [file, component] = screens[name];
  const { createAnalysisPagesFixtureHandler } = await load("/src/features/reference-preview/live-fixtures/analysis-pages.ts");
  await mountScreen({ screen: `/src/features/bid-analysis/${file}.tsx`, component, props, account, handler: createAnalysisPagesFixtureHandler("analysis", () => true), respond });
}
const rowsOf = (caption) => [...document.querySelectorAll("table")].find((table) => table.caption?.textContent === caption).querySelectorAll("tbody tr");

test("우리 회사 성적은 금액이 유리했는지와 결과가 운이었는지를 나눠 말한다", async () => {
  await mount("performance", { props: { target: null } });
  assert.match(text(), /92번 투찰해서 2번 1순위가 됐어요/);
  assert.match(text(), /참여 업체 평균보다 1\.3배 유리한 금액을 골라 왔어요\. 실제 1순위도 이 금액으로 기대할 수 있는 만큼 나왔어요/);
  assert.match(text(), /다시 계산할 수 없는 투찰 3번은 뺐어요/);
  assert.deepEqual(requests, ["/api/v1/bid-analysis/my-company/performance?months=6", "/api/v1/bid-analysis/my-company/openings?months=6&firstPlaceOnly=false&page=0&size=10"]);
  assert.equal(rowsOf("공고별 투찰 결과").length, 10);
});

test("1순위만 보기는 첫 쪽부터 다시 읽는다", async () => {
  await mount("performance", { props: { target: null } });
  await click("2");
  assert.match(requests.at(-1), /page=1&size=10$/);
  await click("1순위만 보기");
  assert.match(requests.at(-1), /firstPlaceOnly=true&page=0&size=10$/);
  assert.equal(rowsOf("공고별 투찰 결과").length, 2);
});

test("기간이나 업무를 바꾸면 그 조건으로 다시 계산한다", async () => {
  await mount("performance", { props: { target: 5 } });
  await click("물품");
  assert.ok(requests.includes("/api/v1/bid-analysis/bidders/5/performance?months=6&bidType=GOODS"));
  await click("3개월");
  assert.ok(requests.includes("/api/v1/bid-analysis/bidders/5/performance?months=3&bidType=GOODS"));
});

test("미리보기에서도 기간을 바꾸면 그 기간의 개찰만 센다", async () => {
  await mount("performance", { props: { target: null } });
  await click("12개월");
  assert.match(text(), /개찰 2026\.02\.\d\d~2026\.12\.04/);
  await click("3개월");
  assert.match(text(), /92번 투찰해서.*개찰 2026\.10\.19~2026\.12\.04|개찰 2026\.10\.19~2026\.12\.04.*92번 투찰해서/s);
});

// 다른 미리보기를 보다가 위쪽 메뉴로 들어와도 그 미리보기의 상태가 이어진다.
for (const scenario of ["analysis", "figma"]) test(`${scenario} 미리보기에서 공고별 결과의 공고를 누르면 같은 공고와 같은 투찰 결과가 열린다`, async () => {
  const [{ createLiveFixtureRuntime }, bids] = await Promise.all(["runtime", "bids"].map((name) => load(`/src/features/reference-preview/live-fixtures/${name}.ts`)));
  const { handler } = createLiveFixtureRuntime(scenario);
  const read = async (path) => (await (await handler(new URL(path, "http://localhost"), {})).json()).data;
  const { openings } = await read("/api/v1/bid-analysis/my-company/openings?months=12&page=0&size=100");
  assert.ok(openings.length > 90);
  for (const opening of openings) {
    const { detail } = bids.createBidsFixtureData(scenario, opening.bidNoticeId).detailProps, noticePath = `bid-notices/${opening.bidNoticeId}`;
    assert.deepEqual([detail.id, detail.header.noticeName, detail.schedule.openAt.slice(0, 10)], [opening.bidNoticeId, opening.noticeName, opening.openedOn]);
    const { company } = await read(`/api/v1/bid-analysis/${noticePath}/bid-results/1/my-company`);
    assert.deepEqual([company.bidAmount, company.openingRank, company.belowMinimumOrder], [opening.bidAmount, opening.openingRank, opening.belowMinimumOrder]);
    assert.ok(Math.abs(company.firstPlaceProbability - opening.firstPlaceProbability) < 0.002);
    // 가장 높은 예비가격은 공고에 적힌 범위의 맨 위 구간에 있다.
    const { draw } = await read(`/api/v1/bid-analysis/${noticePath}/bid-results/1/analysis`);
    const { items: [amount] } = await read(`/api/v1/${noticePath}/base-amounts`);
    assert.equal(Math.ceil(Math.max(...draw.reservePrices.map(({ rate }) => rate)) - 100), amount.reservePriceRangeEndRate);
  }
  // 피그마 목록의 공고에는 투찰 분석의 개찰이 섞이지 않는다.
  if (scenario === "figma") for (const bidNoticeId of [100, 2719]) assert.equal((await read(`/api/v1/bid-notices/${bidNoticeId}/bid-results`)).results.length, 0);
});

test("다른 업체의 성적은 긴 업체명 대신 이 업체라고 적고, 견줄 자료가 없는 표는 비었다고 알린다", async (t) => {
  const errors = t.mock.method(console, "error", () => {});
  // 물품은 한 공고를 여러 분류로 개찰해서 같은 공고가 여러 번 나올 수 있다.
  const oneNotice = (rows) => rows.map((row) => ({ ...row, bidNoticeId: 9 }));
  await mount("performance", { props: { target: 5 }, respond: async (url, read) => {
    const answer = await read();
    return url.includes("/performance") ? { ...answer, agencies: [], history: oneNotice(answer.history) } : { ...answer, openings: oneNotice(answer.openings) };
  } });
  assert.deepEqual(errors.mock.calls.map((call) => String(call.arguments[0]).slice(0, 80)), []);
  assert.match(text(), /이 업체가 앞선 비율/);
  assert.doesNotMatch(text(), /우리 회사/);
  assert.match(text(), /자주 투찰한 기관보여 드릴 자료가 없어요/);
});

test("흐름 그래프의 설명은 손가락으로 눌러 열고, 다시 누르거나 바깥을 누르면 닫힌다", async () => {
  await mount("performance", { props: { target: null } });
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
  await mount("performance", { props: { target: null }, respond: async (url, read) => {
    if (!url.includes("/performance")) return undefined;
    const performance = await read();
    return { ...performance, history: performance.history.map((point, index) => (index ? point : { ...point, bidRate: 214748.3647 })) };
  } });
  const scale = document.querySelector('[role="img"][aria-label*="사정률 흐름"]').querySelectorAll(".border-t");
  assert.ok(scale.length <= 9, `눈금 ${scale.length}개`);
});

test("흐름 그래프는 같은 개찰에 AI 투찰가를 넣었을 때로 바꿔 볼 수 있고, 예측이 없는 개찰은 비워 둔다", async () => {
  let history;
  const respondWith = (summaryForecast) => async (url, read) => {
    if (!url.includes("/performance")) return undefined;
    const performance = await read();
    // 첫 개찰은 예측이 없고, 다음 두 개찰은 1위다. 그중 앞의 것은 같은 금액을 낸 업체가 있어 추첨해야 하므로 1순위로 표시하지 않는다.
    history = performance.history.slice(0, 5).map((point, index) => ({ ...point, forecast: index ? { rate: 102.4, position: "ELIGIBLE", openingRank: Math.max(index - 1, 1), sameAmountCompanyCount: index === 1 ? 2 : 1 } : null }));
    return { ...performance, history, summary: { ...performance.summary, forecast: summaryForecast } };
  };
  const chart = () => document.querySelector('[role="img"][aria-label*="사정률 흐름"]');
  const dots = () => chart().querySelectorAll(".bg-grayscale-800").length;
  const scale = () => [...chart().querySelectorAll(".border-t")].map((line) => line.textContent).join();
  await mount("performance", { props: { target: null }, respond: respondWith({ openingCount: 4, expectedFirstPlaceCount: 1.04, averageMultiple: 1.6, bidderExpectedFirstPlaceCount: 0.36 }) });
  assert.match(chart().getAttribute("aria-label"), /우리 회사 투찰/);
  assert.equal(dots(), 5);
  const before = scale();
  await click("AI 투찰가");
  assert.equal(scale(), before);
  assert.match(chart().getAttribute("aria-label"), /AI 투찰가/);
  assert.equal(dots(), 4);
  assert.equal(chart().querySelectorAll(".border-2").length, 1);
  assert.match(text(), /AI 투찰가가 있는 4건만 세면 1순위가 될 만한 횟수는 우리 회사 0\.4번, AI 투찰가 1\.0번이에요/);
  await mount("performance", { props: { target: null }, respond: respondWith(null) });
  assert.ok(![...document.querySelectorAll("button")].some((button) => button.textContent === "AI 투찰가"));
});

test("등록한 회사가 없거나 투찰이 없으면 숫자 대신 할 일을 알려 준다", async () => {
  const empty = { bidder: null, from: "2026-10-19", to: "2026-12-04", summary: null, rateZones: [], rateBands: [], history: [], agencies: [], rivals: [] };
  await mount("performance", { props: { target: null }, respond: () => empty });
  assert.match(text(), /회사를 등록하면 그동안의 투찰 성적을 바로 볼 수 있어요/);
  await mount("performance", { props: { target: null }, respond: () => ({ ...empty, bidder: { companyName: "(주)새회사", mainRegion: null } }) });
  assert.match(text(), /이 기간에는 분석할 투찰이 없어요/);
});

test("로그인하지 않으면 분석 자료를 부르지 않고 로그인하도록 안내한다", async () => {
  for (const [name, props, message = /로그인하면/] of [["performance", { target: null }, /로그인하면 우리 회사의 투찰 성적을/], ["performance", { target: 5 }, /로그인하면 이 업체의 투찰 성적을/], ["ranking"], ["agencies"], ["agency", { agencyId: 1 }]]) {
    await mount(name, { props, account: null });
    assert.match(text(), message);
    assert.deepEqual(requests, [], name);
  }
});

test("업체 랭킹은 1순위 확률의 합으로 줄을 세우고, 찾는 업체의 번호를 주소에 싣지 않는다", async () => {
  await mount("ranking");
  assert.match(text(), /25번 이상 투찰한 업체를 평균 대비 배율로 줄 세웠어요/);
  const shown = rowsOf("업체 랭킹").length;
  await click(/(\d+위까지 보기)/.exec(text())[1]);
  assert.ok(rowsOf("업체 랭킹").length > shown);
  await type("업체명 또는 사업자등록번호", "우람");
  await submit();
  assert.equal(requests.at(-1), "/api/v1/bid-analysis/bidder-searches");
  assert.match(text(), /우람기업/);
  await type("업체명 또는 사업자등록번호", "000-00-00005");
  await submit();
  assert.equal(requests.at(-1), "/api/v1/bid-analysis/bidder-searches");
  assert.deepEqual([...document.querySelectorAll("form + ul a")].map((link) => link.getAttribute("href")), ["/analysis/companies/5"]);
});

test("미리보기의 업체 찾기도 서버처럼 최근 1년의 투찰을 세고, 응답에 사업자번호를 담지 않는다", async () => {
  const { createLiveFixtureRuntime } = await load("/src/features/reference-preview/live-fixtures/runtime.ts");
  const { handler } = createLiveFixtureRuntime("analysis");
  const read = async (path, init = {}) => (await (await handler(new URL(path, "http://localhost"), init)).json()).data;
  const search = (keyword) => read("/api/v1/bid-analysis/bidder-searches", { method: "POST", body: JSON.stringify({ keyword }) });
  const countIn = async (bidderId, months) => (await read(`/api/v1/bid-analysis/bidders/${bidderId}/performance?months=${months}`)).summary?.openingCount ?? 0;
  const found = await search("우람");
  let olderBids = 0;
  for (const bidder of found) {
    assert.deepEqual(Object.keys(bidder), ["bidderId", "companyName", "mainRegion", "bidCount"]);
    assert.equal(bidder.bidCount, await countIn(bidder.bidderId, 12));
    olderBids += bidder.bidCount - await countIn(bidder.bidderId, 3);
  }
  assert.ok(olderBids > 0, "석 달만 세면 빠지는 투찰이 있어야 한다");
  const { content: [company] } = await read("/api/v1/companies/search?keyword=x&page=0&size=10");
  assert.deepEqual((await search(company.businessNumber)).map(({ companyName }) => companyName), [company.companyName]);
});

test("순위에 오른 업체가 세 곳까지면 빈 표를 그리지 않는다", async () => {
  await mount("ranking", { respond: async (url, read) => { const ranking = await read(); return { ...ranking, bidders: ranking.bidders.slice(0, 2) }; } });
  assert.match(text(), /업체 랭킹 TOP 2/);
  assert.doesNotMatch(text(), /보여 드릴 자료가 없어요/);
});

test("공고 상세에서 온 기관은 처음부터 그 이름으로 찾고, 로그인하고 돌아와도 잊지 않는다", async () => {
  const props = { initialKeyword: "한빛시" };
  await mount("agencies", { props });
  assert.deepEqual(requests, ["/api/v1/bid-analysis/agencies?months=6&keyword=%ED%95%9C%EB%B9%9B%EC%8B%9C"]);
  assert.match(text(), /'한빛시' 검색 결과/);
  await mount("agencies", { props, account: null });
  const returnTo = new URL(document.querySelector('a[href^="/auth"]').href, "http://localhost").searchParams.get("returnTo");
  assert.equal(new URL(returnTo, "http://localhost").searchParams.get("keyword"), "한빛시");
});

test("발주기관은 이름으로 찾고, 예정가격이 버릇 없이 나왔는지 말해 준다", async () => {
  await mount("agencies");
  await type("기관명", "교육청");
  await submit();
  assert.match(requests.at(-1), /agencies\?months=6&keyword=%EA%B5%90%EC%9C%A1%EC%B2%AD$/);
  assert.equal(rowsOf("발주기관").length, 1);
  await mount("agency", { props: { agencyId: 1 } });
  assert.match(text(), /한빛시의 예정가격은 평균 99\.895% \(-0\.105%\)였어요/);
  assert.match(text(), /높게 나오거나 낮게 나오는 버릇은 없어요/);
  assert.match(text(), /예정가격이 나올 수 없는 구간에 넣은 투찰 0\.58%는 뺐어요/);
  await click("실제 예정가격");
  assert.match(text(), /개찰이 많아질수록 아래 막대가 위 막대와 같은 모양이 돼요/);
  await click("표로 보기");
  const dates = [...rowsOf("개찰별 예정가격")].map((row) => row.children[1].textContent);
  assert.deepEqual(dates, dates.toSorted().toReversed());
  assert.equal(document.querySelector('[role="img"][aria-label*="사정률 흐름"]'), null);
  await click("물품");
  assert.match(text(), /이 기간에는 분석할 개찰이 없어요/);
});

test("개찰이 적은 기관에서도 예정가격 절반이 나오는 범위가 그래프 밖으로 나가지 않는다", async () => {
  await mount("agency", { props: { agencyId: 1 }, respond: async (url, read) => {
    const analysis = await read();
    return { ...analysis, history: [{ ...analysis.history[0], plannedPriceRate: 99.7, firstPlaceRate: 99.5 }] };
  } });
  const { top, height } = document.querySelector('[role="img"][aria-label*="사정률 흐름"] > .bg-primary-100').style;
  assert.ok(parseFloat(top) >= 0 && parseFloat(top) + parseFloat(height) <= 100, `위에서 ${top}, 높이 ${height}`);
});

test("평균이 두 번은 나와야 평균선을 긋고 범례에 적는다", async () => {
  for (const [openingCount, lineCount] of [[20, 0], [21, 1]]) {
    await mount("agency", { props: { agencyId: 1 }, respond: async (url, read) => { const analysis = await read(); return { ...analysis, history: analysis.history.slice(-openingCount) }; } });
    const chart = document.querySelector('[role="img"][aria-label*="사정률 흐름"]');
    assert.equal(chart.querySelectorAll("path").length, lineCount);
    assert.equal(chart.closest("figure").querySelector("figcaption").textContent.includes("최근 20건 평균"), lineCount === 1);
  }
});

test("기관의 투찰이 모두 나올 수 없는 구간에 있으면 몰린 곳을 꼽지 않고, 실제 예정가격의 비율은 구간을 모두 더해 100%다", async () => {
  await mount("agency", { props: { agencyId: 1 }, respond: async (url, read) => {
    const { summary, zones, ...analysis } = await read();
    return { ...analysis, summary: { ...summary, openingCount: summary.openingCount * 2 }, zones: zones.map((zone) => ({ ...zone, companyShare: 0 })) };
  } });
  assert.match(text(), /예정가격이 나올 수 있는 구간에 넣은 투찰이 없어요/);
  assert.doesNotMatch(text(), /가장 많이 몰렸어요/);
  await click("실제 예정가격");
  const shares = [...document.querySelectorAll('button[aria-label^="사정률 "]')].map((bar) => Number(/실제로 나온 비율 ([\d.]+)%/.exec(bar.getAttribute("aria-label"))[1]));
  assert.ok(Math.abs(shares.reduce((sum, share) => sum + share, 0) - 100) < 3, `더해서 ${shares.reduce((sum, share) => sum + share, 0)}%`);
});

test("AI 성적표는 로그인하지 않아도 볼 수 있고 빗나간 결과도 보여 준다", async () => {
  await mount("scorecard", { account: null });
  assert.deepEqual(requests, ["/api/v1/bid-notices/forecast-scorecard"]);
  assert.match(text(), /개찰 150건에서 참여 업체 평균보다 1\.4배 유리했어요/);
  assert.match([...rowsOf("최근 채점한 공고")].map((row) => row.textContent).join(), /하한선 미달/);
  assert.doesNotMatch(text(), /최근 6주만 보여 줘요/);
  // 막대 이름이 겹치지 않게 최근 6주만 보여 준다.
  let card;
  await mount("scorecard", { respond: async (_url, read) => {
    card = await read();
    return { ...card, byWeek: [{ weekStart: "2026-10-19", openingCount: 7, averageMultiple: 1 }, ...card.byWeek], summary: { ...card.summary, expectedFirstPlaceCount: 1215.26 } };
  } });
  assert.match(text(), /최근 6주만 보여 줘요/);
  assert.doesNotMatch(text(), /10\.19/);
  assert.match(text(), /AI 투찰가1,215\.3번/);
  // 예측은 개찰 뒤에 다시 계산한 횟수와 견준다. 실제 1순위에는 유찰된 개찰이 없다는 것도 적는다.
  const counts = [...rowsOf("예측한 1순위 횟수와 개찰 뒤 횟수")].map((row) => [...row.cells].slice(2).map((cell) => Number.parseFloat(cell.textContent)));
  assert.deepEqual(counts, card.calibration.map((row) => [row.predictedCount, row.expectedCount, row.actualCount].map((count) => Number(count.toFixed(1)))));
  assert.ok(Math.abs(counts.reduce((sum, row) => sum + row[1], 0) - card.summary.expectedFirstPlaceCount) < 0.3, `${counts} / ${card.summary.expectedFirstPlaceCount}`);
  assert.match(text(), /유찰된 개찰은 결과 자료에 없어서/);
  // 휴대폰에서 감추는 열은 공고명 아래에 적는다.
  assert.match(rowsOf("최근 채점한 공고")[0].cells[0].textContent, /AI [\d,]+원\s[\d.]+% \([+-][\d.]+%\)\s예정가격 [\d.]+% \([+-][\d.]+%\)$/);
  await mount("scorecard", { respond: () => ({ summary: null, byType: [], byMonth: [], byWeek: [], calibration: [], recent: [] }) });
  assert.match(text(), /아직 채점한 개찰이 없어요/);
});

test("AI 성적표의 말은 화면에 적은 배율과 어긋나지 않는다", async () => {
  // 1.06배는 1.1배로, 0.94배는 0.9배로 적는다.
  for (const [averageMultiple, verdict] of [
    [0.94, /참여 업체 평균의 0\.9배로 불리했어요/], [0.96, /참여 업체 평균과 비슷했어요/], [1.04, /참여 업체 평균과 비슷했어요/], [1.06, /참여 업체 평균보다 1\.1배 유리했어요/],
  ]) {
    await mount("scorecard", { respond: async (_url, read) => { const card = await read(); return { ...card, summary: { ...card.summary, averageMultiple, actualFirstPlaceMultiple: 0.8 } }; } });
    assert.match(text(), verdict);
    // 실제로 1순위가 된 금액도 확률은 평균보다 낮았을 수 있다.
    assert.match(text(), /실제 1순위 업체들이 넣은 금액의 1순위 확률은 참여 업체 평균의 0\.8배였어요/);
  }
  await mount("performance", { props: { target: null }, respond: async (_url, read) => { const report = await read(); if (report.summary) return { ...report, summary: { ...report.summary, averageMultiple: 1.06 } }; } });
  assert.match(text(), /참여 업체 평균보다 1\.1배 유리한 금액을 골라 왔어요/);
});

test("AI 성적표는 달마다의 성적을 견주고, 1순위가 나온 개찰이 없던 달의 비율은 비워 둔다", async () => {
  let card;
  const month = { month: "2026-09", openingCount: 1234, averageMultiple: 1.58, betterThanFirstPlaceShare: 0.248, belowMinimumShare: 0.186, topTenShare: 0.347 };
  await mount("scorecard", { respond: async (_url, read) => { card = await read(); return { ...card, byMonth: [month, { ...month, month: "2026-10", openingCount: 2, betterThanFirstPlaceShare: null }] }; } });
  const cells = [...rowsOf("월별 AI 성적")].map((row) => [...row.cells].map((cell) => cell.textContent));
  assert.deepEqual(cells, [["2026.091,234건", "1,234건", "1.6배", "24.8%", "18.6%", "34.7%"], ["2026.102건", "2건", "1.6배", "-", "18.6%", "34.7%"]]);
  // 미리보기의 달과 업무는 같은 개찰을 나눠 센 것이다.
  for (const rows of [card.byMonth, card.byType]) assert.equal(rows.reduce((sum, { openingCount }) => sum + openingCount, 0), card.summary.openingCount);
});

test("미리보기에서 개찰 뒤에 예측한 공고는 같은 주의 개찰을 배우지 않는다", async () => {
  const { FORECAST_STARTED_ON, mondayOf, readAnalysisWorld } = await load("/src/features/reference-preview/live-fixtures/analysis-world.ts");
  const weeks = Map.groupBy(readAnalysisWorld().openings.filter(({ openedOn, forecast }) => forecast && openedOn < FORECAST_STARTED_ON), ({ openedOn, agency }) => `${mondayOf(openedOn)} ${agency.bidType} ${agency.range}`);
  assert.ok([...weeks.values()].some((openings) => new Set(openings.map(({ openedOn }) => openedOn)).size > 3));
  for (const [week, openings] of weeks) assert.equal(new Set(openings.map(({ forecast }) => `${forecast.rate} ${forecast.predictedProbability}`)).size, 1, week);
});

test("공고 목록은 개찰 전에는 AI 투찰가를, 개찰 뒤에는 그 결과를 적고 아직 읽지 못한 공고는 비워 둔다", async () => {
  const bid = (id, status = "NORMAL") => ({ rowKey: `${id}`, id, noticeNumber: `R${id}`, noticeOrder: "000", displayTitle: `공고${id}`, status, bidType: "CONSTRUCTION", participationRegions: [], estimatedPrice: null, row: { kind: "NOTICE", baseAmount: null } });
  const forecast = (id, result = null) => [id, { bidNoticeId: id, forecast: { bidAmount: 584755084, result }, myCompanyResult: null }];
  const table = async (props) => {
    await mountScreen({ screen: "/src/components/bids/bid-list-table.tsx", component: "BidListTable", props: { bids: [bid(1), bid(2, "CANCELLED"), bid(3)], listHref: "/bids", onPageChange() {}, onReset() {}, page: 1, totalPages: 1, totalResults: 3, view: "ALL", ...props } });
    return [...document.querySelectorAll("tr")].map((row) => row.lastElementChild.textContent);
  };
  // 2번은 취소된 공고, 3번은 읽지 못한 공고다.
  assert.deepEqual(await table({ analyses: new Map([forecast(1), forecast(2)]) }), ["AI 투찰가(원)", "584,755,084원", "-", ""]);
  assert.deepEqual(await table({ analyses: new Map([[1, { bidNoticeId: 1, forecast: null, myCompanyResult: null }]]) }), ["AI 투찰가(원)", "-", "-", ""]);
  const first = { position: "ELIGIBLE", openingRank: 1, belowMinimumOrder: null, sameAmountCompanyCount: 1 }, below = { position: "BELOW_MINIMUM", openingRank: null, belowMinimumOrder: 3, sameAmountCompanyCount: 1 };
  assert.deepEqual(await table({ view: "RESULT", analyses: new Map([forecast(1, first), forecast(3, below)]) }), ["AI 투찰가 결과", "1위", "-", "하한선 미달"]);
  assert.equal((await table({}))[0], "추정가격(원)");
});

test("불러오지 못하면 다시 시도할 수 있다", async () => {
  for (const [name, props, message, loaded] of [
    ["performance", { target: null }, /투찰 성적을 불러오지 못했어요/, /92번 투찰해서/],
    ["scorecard", {}, /AI 성적표를 불러오지 못했어요/, /1\.4배 유리했어요/],
  ]) {
    let failing = true;
    await mount(name, { props, respond: () => { if (failing) throw new Error("offline"); } });
    assert.match(text(), message);
    failing = false;
    await click("다시 시도");
    assert.match(text(), loaded);
  }
});
