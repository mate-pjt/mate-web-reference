import assert from "node:assert/strict";
import test from "node:test";
import { screenTests } from "./react-test-kit.mjs";

const { mount: mountScreen, load, click, tap, choose, type, wait, text, requests, member } = screenTests("opening-analysis-tests");

/** 개찰 분석 카드를 합성 개찰로 띄운다. */
async function mount({ account, scenario = "result-analysis", bidNoticeId = 2, results = [{ bidResultId: 7, bidClsfcNo: "0", rbidNo: "000" }], respond } = {}) {
  const { createBidAnalysisFixtureHandler } = await load("/src/features/reference-preview/live-fixtures/bid-analysis.ts");
  await mountScreen({ screen: "/src/features/bid-analysis/opening-analysis-section.tsx", component: "OpeningAnalysisSection", props: { bidNoticeId, results }, account, handler: createBidAnalysisFixtureHandler(scenario), respond });
}
/** 회차 요약에서 경쟁 결과의 일부만 바꿔 답한다. */
const withCompetition = (changesOf) => async (url, read) => {
  if (!url.endsWith("/analysis")) return undefined;
  const { status, competition } = await read();
  return { status, competition: { ...competition, ...(typeof changesOf === "function" ? changesOf(competition) : changesOf) } };
};
/** 맨 아래 표의 줄. 그 위에는 언제나 실제 1순위와 견주는 표가 있다. */
const lastRows = () => [...[...document.querySelectorAll("table")].at(-1).tBodies[0].rows];

test("로그인하지 않으면 가장 유리했던 금액과 실제 1순위를 견주고 회사 결과는 부르지 않는다", async () => {
  await mount();
  assert.match(text(), /이번 개찰에서 가장 유리했던 금액은 587,451,356원이에요/);
  assert.match(text(), /1,365가지 방법 중 48가지에서 1순위가 되는 금액이에요\. 실제 1순위 금액은 2가지였어요/);
  assert.match(text(), /하한선 미달 373곳 \(73\.3%\)/);
  assert.deepEqual(requests, ["/api/v1/bid-notices/2/bid-results/7/analysis", "/api/v1/bid-notices/2/bid-results/7/analysis/forecast"]);
  assert.match(text(), /AI 투찰가개찰 전 자료로 예측한 금액601,976,177원/);
  assert.match(text(), /실제 1순위.*594,951,032원100\.2822% \(\+0\.2822%\)1위2가지/);
});

test("참여한 회사에는 우리 금액이 평균보다 얼마나 유리했는지와 하한선에 모자란 금액을 먼저 알려 준다", async () => {
  await mount({ account: member });
  assert.match(text(), /우리 회사는 평균보다 6\.3배 유리한 금액을 넣었어요/);
  assert.match(text(), /하한선에 2,404,711원 모자랐어요/);
  await mount({ account: member, scenario: "result-analysis-other" });
  assert.match(text(), /이번 개찰에서 가장 유리했던 금액은/);
  // 반올림해 1.0배로 보이면 유리하거나 불리했다고 말하지 않는다.
  await mount({ account: member, respond: async (url, read) => (url.endsWith("/my-company") ? { company: { ...(await read()).company, averageMultiple: 0.97 } } : undefined) });
  assert.match(text(), /우리 회사의 1순위 확률은 참여 업체 평균과 비슷했어요/);
});

test("계산할 수 없는 회차는 숫자 대신 이유를 보여 준다", async () => {
  await mount({ scenario: "result-analysis-a-value" });
  assert.match(text(), /A값을 확인하지 못했어요/);
  assert.doesNotMatch(text(), /배/);
  for (const [status, reason] of [["RESERVE_PRICE_MISSING", /예비가격 15개가 공개되지 않아/], ["RESULT_MISMATCH", /나라장터 결과와 맞지 않아요/], ["NEW_REASON", /이 회차는 개찰 분석을 보여 드릴 수 없어요/], ["AVAILABLE", /이 회차는 개찰 분석을 보여 드릴 수 없어요/]]) {
    await mount({ respond: () => ({ status, competition: null, draw: null }) });
    assert.match(text(), reason);
    assert.equal(document.querySelector("table"), null);
  }
  // 3번은 용역이라 공사 예시의 A값과 순공사원가로 계산하지 않는다.
  await mount({ bidNoticeId: 3 });
  assert.match(text(), /예비가격 15개가 공개되지 않아/);
});

test("막대 길이는 조합 수가 아니라 확률로 견준다. 같은 금액이 여럿이면 조합이 많아도 확률은 낮을 수 있다", async () => {
  const withCount = (company, combinationCount, sameAmountCompanyCount, chance = combinationCount / 1365 / sameAmountCompanyCount) => ({ ...company, combinationCount, sameAmountCompanyCount, firstPlaceProbability: chance, averageMultiple: chance * 509 });
  await mount({
    respond: async (url, read) => {
      if (url.endsWith("/forecast")) return { forecast: null };
      const { status, competition, draw, companies, ...page } = await read();
      if (url.includes("/companies")) return { ...page, companies: [withCount(companies[0], 60, 3), withCount(companies[1], 30, 1)] };
      return { status, draw, competition: { ...competition, firstPlace: withCount(competition.firstPlace, 60, 3), mostFavorable: withCount(competition.mostFavorable, 30, 1) } };
    },
  });
  for (const tab of ["사정률 분포", "업체별 순위"]) {
    await click(tab);
    assert.deepEqual(lastRows().map(({ cells }) => [cells[5].querySelector("[style]").style.width.replace(/(\.\d\d)\d+/, "$1"), cells[5].textContent]), [["66.66%", "60가지 (1.5%)"], ["100%", "30가지 (2.2%)"]]);
  }
});

test("AI 투찰가가 가장 유리해도 막대는 넘치지 않고, 같은 금액을 낸 업체가 있으면 순위를 하나로 정하지 않는다", async () => {
  for (const [expectedRank, sameAmountCompanyCount, place] of [[1, 1, "1위"], [1, 2, "1위 추첨"], [3, 2, "공동 3위"]]) {
    await mount({ respond: async (url, read) => (url.endsWith("/forecast") ? { forecast: { ...(await read()).forecast, position: "ELIGIBLE", expectedRank, belowMinimumOrder: null, sameAmountCompanyCount, firstPlaceProbability: 0.07033 } } : undefined) });
    const [expected, , best] = lastRows().map(({ cells }) => [cells[4].textContent, cells[5].querySelector("[style]").style.width]);
    assert.deepEqual([expected, best[1]], [[place, "100%"], "50%"]);
  }
});

test("손가락으로 누른 구간은 설명을 열고, 다시 누르거나 그래프 바깥을 누르면 닫는다", async () => {
  await mount();
  const bar = document.querySelector("figure button");
  // 키보드 Enter는 누름 없이 클릭만 온다.
  for (const [element, isOpen, types] of [[bar, true], [document.body, false], [bar, true], [bar, false], [bar, true, ["click"]]]) {
    await tap(element, types);
    assert.equal(document.querySelector("figure dl") !== null, isOpen);
  }
});

test("분포는 그래프와 표로 같은 값을 보여 주고, 평균 대비는 구간에 넣은 업체 수로 나눈다", async () => {
  const zone = { fromRate: 100, companyCount: 2, plannedPriceCombinationCount: 273, firstPlaceCombinationCount: 100 };
  await mount({ respond: withCompetition({ companyCount: 100, rateZones: [zone, { ...zone, fromRate: 100.1, companyCount: 0, firstPlaceCombinationCount: 0 }] }) });
  const [bar, emptyBar] = [...document.querySelectorAll("figure button")].map((button) => button.getAttribute("aria-label"));
  // 100곳 중 2곳이 1,365가지 중 100가지를 차지했다: (100 ÷ 1,365) ÷ (2 ÷ 100) = 3.66배
  assert.match(bar, /예정가격이 나올 확률 20\.0%, 업체가 넣은 비율 2\.0%, 평균 대비 3\.7배/);
  assert.match(emptyBar, /업체가 넣은 비율 0%, 평균 대비 -/);
  await click("표로 보기");
  assert.equal(document.querySelector("figure"), null);
  assert.deepEqual([...document.querySelectorAll("tbody tr")].slice(-2).map((row) => row.textContent), ["100.0~100.1%20.0%2.0%3.7배", "100.1~100.2%20.0%0%-"]);
});

test("휴대폰에서도 이름표 네 개가 서로 가리지 않고, 세로선은 자기 이름표 안에 있다", async () => {
  const zone = { fromRate: 100, companyCount: 2, plannedPriceCombinationCount: 273, firstPlaceCombinationCount: 100 };
  await mount({ account: member, respond: withCompetition(({ mostFavorable }) => ({ rateZones: [zone, { ...zone, fromRate: 100.1 }], mostFavorable: { ...mostFavorable, bidRate: 100.125 } })) });
  const flags = [...document.querySelectorAll('[class="sm:hidden"] .whitespace-nowrap')].map(({ textContent, style }) => [textContent.replace(/ [\d.]+%$/, ""), style.top, style.left]);
  // 62.5% 지점의 긴 이름표는 좌우 어느 쪽에도 다 들어가지 않아 그래프 끝에서 188px까지만 당긴다. 양 끝의 이름표만 한 줄을 나눠 쓴다.
  assert.deepEqual(flags, [["우리 회사", "0px", "min(0%, 100% - 140px)"], ["가장 유리한 금액", "32px", "min(62.5%, 100% - 188px)"], ["예정가격", "64px", "100%"], ["1순위", "0px", "100%"]]);
});

test("실제 1순위나 분포 구간이 없어도 나머지는 보여 주고, 예정가격은 0.01원까지 적는다", async () => {
  const { plannedPriceOf } = await load("/src/features/reference-preview/live-fixtures/opening-calculation.ts");
  assert.equal(plannedPriceOf([100_000_000, 100_000_000, 100_000_000, 100_000_033]), 100_000_008.25);
  await mount({ respond: withCompetition({ plannedPrice: 658_109_325.25, firstPlace: null, rateZones: [] }) });
  assert.match(text(), /가장 유리했던 금액은 587,451,356원.*예정가격658,109,325\.25원.*사정률 분포를 그릴 자료가 없어요/);
  assert.match(text(), /탈락선과 예정가격 사이에 업체가 없었어요/);
  assert.doesNotMatch(text(), /실제 1순위/);
  await click("금액 바꿔 보기");
  assert.match(text(), /587,451,356원을 넣었다면/);
  assert.equal(document.querySelector('input[type="range"]'), null);
});

test("1순위 조합이 처음인 사람은 설명을 열어 볼 수 있다", async () => {
  await mount();
  await click("1순위 조합이 뭐예요?");
  assert.match(document.querySelector('[role="dialog"]').textContent, /뽑는 방법은 모두 1,365가지예요.*예정가격보다 높으면 탈락하고.*같은 금액을 넣은 업체가 있으면/);
});

test("분석을 불러오지 못하면 다시 시도할 수 있다", async () => {
  let failing = true;
  await mount({ respond: () => { if (failing) throw new Error("offline"); } });
  assert.match(text(), /개찰 분석을 불러오지 못했어요/);
  failing = false;
  await click("다시 시도");
  assert.match(text(), /587,451,356원/);
});

test("우리 회사 결과나 AI 투찰가를 못 읽어도 분석은 보여 주고 그 부분만 다시 시도한다", async () => {
  const failing = new Set(["/my-company", "/analysis/forecast"]);
  await mount({ account: member, respond: (url) => { if ([...failing].some((path) => url.endsWith(path))) throw new Error("offline"); } });
  assert.match(text(), /우리 회사 결과를 불러오지 못했어요.*AI 투찰가의 결과를 불러오지 못했어요.*가장 유리했던 금액은 587,451,356원/);
  failing.clear();
  await click("다시 시도");
  assert.match(text(), /우리 회사는 평균보다 6\.3배 유리한 금액을 넣었어요/);
  await click("다시 시도");
  assert.doesNotMatch(text(), /불러오지 못했어요/);
  assert.match(text(), /AI 투찰가개찰 전 자료로 예측한 금액/);
});

test("회차가 여러 개면 고른 회차의 분석을 새로 읽는다", async () => {
  await mount({ results: [{ bidResultId: 7, bidClsfcNo: "0", rbidNo: "000" }, { bidResultId: 9, bidClsfcNo: "0", rbidNo: "001" }] });
  await choose("분석할 회차", "9");
  assert.ok(requests.includes("/api/v1/bid-notices/2/bid-results/9/analysis"));
});

test("분포의 막대를 누르면 그 구간의 예정가격 후보와 업체를 펼친다", async () => {
  await mount({ account: member });
  await click("사정률 99.8%");
  assert.equal(requests.at(-1), "/api/v1/bid-notices/2/bid-results/7/analysis/ladder?fromRate=99.8&page=0&size=30");
  assert.match(text(), /사정률 99\.8~99\.9% 구간/);
  const rows = [...document.querySelectorAll('section[aria-label="구간 자세히 보기"] tbody tr')].map((row) => row.textContent);
  assert.ok(rows.some((row) => /예정가격 · 1순위 .+원/.test(row)), "예정가격 줄마다 그 가격의 1순위를 적는다");
  assert.ok(rows.some((row) => !row.includes("예정가격")), "같은 구간에 투찰한 업체도 함께 보인다");
  await click("구간 닫기");
  assert.equal(document.querySelector('section[aria-label="구간 자세히 보기"]'), null);
});

test("업체 목록은 개찰 순위로 시작하고, 1순위 확률이 높은 순서로 바꾸면 첫 쪽부터 보여 준다", async () => {
  await mount();
  await click("업체별 순위");
  assert.match(text(), /가격으로 겨룬 업체 509곳/);
  for (const [button, query, first] of [["개찰 순위순", "sort=RANK&page=0", "1위"], ["다음 페이지", "sort=RANK&page=1", "11위"], ["1순위 확률 높은 순", "sort=PROBABILITY&page=0", "미달"]]) {
    await click(button);
    assert.ok(requests.at(-1).endsWith(`companies?${query}&size=10`), requests.at(-1));
    assert.ok(lastRows().length === 10 && lastRows()[0].textContent.startsWith(first), lastRows()[0].textContent);
  }
});

test("투찰 성적을 모은 업체는 어느 표에서든 이름을 눌러 그 성적으로 가고, 모으지 않은 업체는 이름만 보인다", async () => {
  const hrefOf = (cell) => cell.querySelector("a")?.getAttribute("href") ?? null;
  await mount({ respond: withCompetition(({ firstPlace, mostFavorable }) => ({ firstPlace: { ...firstPlace, bidderId: 31 }, mostFavorable: { ...mostFavorable, bidderId: null } })) });
  assert.deepEqual(lastRows().map(({ cells }) => hrefOf(cells[1])).filter(Boolean), ["/analysis/companies/31"]);
  await click("사정률 99.8%");
  assert.ok(document.querySelector('section[aria-label="구간 자세히 보기"] td a[href^="/analysis/companies/"]'));
  await click("업체별 순위");
  // 미리보기 자료에서 지점은 투찰 성적이 없다.
  const companies = lastRows().map(({ cells }) => [cells[1].textContent.endsWith("대전지점"), hrefOf(cells[1])]);
  assert.ok(companies.some(([isBranch]) => isBranch) && companies.some(([isBranch]) => !isBranch));
  for (const [isBranch, href] of companies) assert.equal(/^\/analysis\/companies\/\d+$/.test(href), !isBranch);
});

test("우리 회사 줄은 금액으로 찾고, 같은 금액이 더 있으면 업체명과 대표자명까지 같을 때만 표시한다", async () => {
  const { isSameCompany } = await load("/src/features/bid-analysis/format.ts");
  const alone = { companyName: null, ceoName: null, bidAmount: 100, sameAmountCompanyCount: 1 };
  const tied = { companyName: "한빛건설", ceoName: "김한빛", bidAmount: 100, sameAmountCompanyCount: 2 }, unknownCeo = { ...tied, ceoName: null };
  assert.deepEqual([[alone, alone], [tied, tied]].map((pair) => isSameCompany(...pair)), [true, true]);
  const others = [[{ ...alone, bidAmount: 101 }, alone], [{ ...tied, companyName: "두빛건설" }, tied], [{ ...tied, ceoName: "이한빛" }, tied], [unknownCeo, unknownCeo], [tied, null]];
  assert.deepEqual(others.filter((pair) => isSameCompany(...pair)), []);
});

test("금액을 바꿔 볼 때 참여한 회사는 실제로 낸 금액을 빼고 계산한다", async () => {
  await mount({ account: member });
  await click("금액 바꿔 보기");
  assert.match(text(), /우리 회사 금액만 바꿔 계산해요.*17가지/);
  assert.doesNotMatch(text(), /확률을 똑같이 나눴어요/);
  await mount();
  await click("금액 바꿔 보기");
  assert.match(requests.at(-1), /amount-outcome\?amount=587451356$/);
  assert.match(text(), /같은 금액을 낸 업체가 1곳 있어서 확률을 똑같이 나눴어요/);
  // 밀대의 범위를 벗어난 금액도 사정률은 그대로 적는다: ((300,000,000 − A) ÷ 89.745% + A) ÷ 기초금액
  await type("투찰금액", "300000000");
  assert.match(text(), /사정률 50\.2023% \(-49\.7977%\)/);
});

test("순공사원가의 98%가 탈락선이 된 공사는 그 기준으로 사정률과 금액을 바꾼다", async () => {
  // 예정가격이 기초금액과 같게 정해졌고, 순공사원가 95,000,030원의 98%를 원 단위로 올린 금액이 낙찰하한가보다 높다.
  await mount({ respond: withCompetition({ baseAmount: 100_000_000, aValue: 0, plannedPrice: 100_000_000, plannedPriceRate: 100, minimumAmount: 93_100_030, constructionCostAmount: 93_100_030 }) });
  await click("금액 바꿔 보기");
  await type("투찰금액", "93100030");
  assert.match(text(), /사정률 100\.0000%/);
  await type("사정률 밀대", "99");
  assert.equal(document.querySelector("#opening-amount").value, "92,169,030");
  // 다시 실제 예정가격으로 돌아오면 공개된 탈락선과 1원도 다르지 않다.
  await type("사정률 밀대", "100");
  assert.equal(document.querySelector("#opening-amount").value, "93,100,030");
  // 실제 사정률 99.99000025%는 화면에 99.9900%로 보인다. 그 사정률을 골라도 공개된 탈락선에 1원 모자라지 않는다.
  await mount({ respond: withCompetition({ baseAmount: 100_005_000, lowerLimitRate: 90, aValue: 0, plannedPrice: 99_994_999.75, plannedPriceRate: 99.99, minimumAmount: 93_090_691, constructionCostAmount: 93_090_691 }) });
  await click("금액 바꿔 보기");
  for (const rate of ["99", "99.99"]) await type("사정률 밀대", rate);
  assert.equal(document.querySelector("#opening-amount").value, "93,090,691");
});

test("공개된 하한선에 1원보다 작은 금액이 남으면 올려서 넣는다", async () => {
  // 예정가격 100,000,008.25원의 90%는 90,000,007.425원이라 90,000,007원을 넣으면 탈락한다.
  await mount({ respond: withCompetition({ baseAmount: 100_000_000, lowerLimitRate: 90, aValue: 0, plannedPrice: 100_000_008.25, plannedPriceRate: 100, minimumAmount: 90_000_007.43, constructionCostAmount: null }) });
  await click("금액 바꿔 보기");
  for (const rate of ["99", "100"]) await type("사정률 밀대", rate);
  assert.equal(document.querySelector("#opening-amount").value, "90,000,008");
  await wait(400);
  assert.match(requests.at(-1), /amount-outcome\?amount=90000008$/);
});

test("실제 예정가격이 100억 원 미만인 공사는 밀대를 100억 원 위로 옮겨도 고른 사정률에 머문다", async () => {
  await mount({ respond: withCompetition({ baseAmount: 10_000_000_000, lowerLimitRate: 90, aValue: 0, plannedPrice: 9_900_000_000, plannedPriceRate: 99, constructionCostAmount: 9_216_900_000 }) });
  await click("금액 바꿔 보기");
  await type("사정률 밀대", "100");
  assert.equal(document.querySelector("#opening-amount").value, "9,310,000,000");
  assert.match(text(), /사정률 100\.0000%/);
  assert.equal(document.querySelector('input[aria-label="사정률 밀대"]').value, "100");
});

test("금액을 바꾸는 동안에는 묻지 않고, 멈춘 금액만 계산한다", async () => {
  await mount();
  await click("금액 바꿔 보기");
  requests.length = 0;
  for (const amount of ["590", "590000", "590000000"]) await type("투찰금액", amount);
  assert.deepEqual(requests, []);
  assert.match(text(), /587,451,356원을 넣었다면/);
  await wait(400);
  assert.deepEqual(requests, ["/api/v1/bid-notices/2/bid-results/7/analysis/amount-outcome?amount=590000000"]);
  assert.match(text(), /590,000,000원을 넣었다면/);
});

test("금액이 같은 업체가 있으면 순위를 하나로 정하지 않고 추첨이나 공동 순위라고 적는다", async () => {
  await mount({ respond: async (url, read) => (url.includes("amount=600000000") ? { ...(await read()), position: "ELIGIBLE", expectedRank: 3, sameAmountCompanyCount: 2 } : undefined) });
  await click("금액 바꿔 보기");
  for (const [amount, sentence] of [["594951032", "이번에는 금액이 같은 2곳이 1순위를 두고 추첨해요."], ["594951031", "이번 추첨에서는 1순위예요."], ["600000000", "이번 추첨에서는 공동 3순위예요."]]) {
    await type("투찰금액", amount);
    await wait(400);
    assert.ok(text().includes(sentence), sentence);
  }
});

test("우리 회사 결과가 늦게 와도 이미 넣은 금액은 지우지 않고, 넣기 전이면 우리 금액에서 시작한다", async () => {
  for (const [typed, shown] of [["590000000", "590,000,000"], ["", "592,543,974"]]) {
    const myCompany = Promise.withResolvers();
    await mount({ account: member, respond: (url) => (url.endsWith("/my-company") ? myCompany.promise : undefined) });
    await click("금액 바꿔 보기");
    if (typed) await type("투찰금액", typed);
    myCompany.resolve();
    await wait(400);
    assert.deepEqual([document.querySelector("#opening-amount").value, requests.at(-1).split("?")[1]], [shown, `amount=${shown.replaceAll(",", "")}&replacedAmount=592543974`]);
  }
});

test("예비가격은 실제로 뽑힌 번호에서 시작하고 네 개를 새로 고르면 그 결과를 계산한다", async () => {
  await mount();
  await click("예비가격 15개");
  assert.match(text(), /이번 예정가격은 높은 쪽이었어요\. 이보다 낮게 나올 추첨이 952가지\(69\.7%\)였어요/);
  assert.equal(requests.filter((url) => url.includes("draw-outcome")).length, 0);
  await click("4번");
  assert.match(text(), /번호를 1개 더 골라 주세요/);
  await click("1번");
  assert.match(requests.at(-1), /draw-outcome\?numbers=1,6,9,14$/);
  assert.match(text(), /1, 6, 9, 14번이 뽑혔다면 1순위는/);
  await click("실제 번호로");
  assert.doesNotMatch(text(), /뽑혔다면/);
  await mount({ respond: async (url, read) => { const data = await read(); return url.endsWith("/analysis") ? { ...data, draw: { ...data.draw, lowerCombinationCount: 682, sameCombinationCount: 1 } } : data; } });
  await click("예비가격 15개");
  assert.match(text(), /이번 예정가격은 한가운데였어요\. 이보다 낮게 나올 추첨과 높게 나올 추첨이 682가지\(50\.0%\)로 같았어요/);
  for (const [firstPlaceCompanyName, sentence] of [["(주)대한건설", "1순위는 (주)대한건설이에요."], ["한빛(주)", "1순위는 한빛(주)예요."]]) {
    await mount({ respond: async (url, read) => (url.includes("draw-outcome") ? { ...(await read()), firstPlaceCompanyCount: 1, firstPlaceCompanyName } : undefined) });
    for (const name of ["예비가격 15개", "4번", "1번"]) await click(name);
    assert.ok(text().includes(sentence), sentence);
  }
});

test("1순위 금액을 여러 업체가 냈으면 한 곳으로 정하지 않고 추첨이라고 알려 준다", async () => {
  const tied = { price: 656_300_000, rate: 100.0061, combinationCount: 3, isActual: false, minimumAmount: 592_500_000, firstPlaceAmount: 592_543_974, firstPlaceCompanyCount: 2, firstPlaceCompanyName: null };
  const respond = (url) => url.includes("draw-outcome") ? tied : url.includes("/ladder") ? { rows: [{ plannedPrice: tied, company: null }], page: 0, size: 30, totalElements: 1, totalPages: 1, hasNext: false } : undefined;
  await mount({ account: member, respond });
  await click("사정률 99.8%");
  assert.match(text(), /예정가격 · 1순위 동점 2곳 추첨/);
  await click("예비가격 15개");
  await click("4번");
  await click("1번");
  assert.match(text(), /1, 6, 9, 14번이 뽑혔다면 금액이 같은 우리 회사 등 2곳이 1순위 추첨을 해요/);
});
