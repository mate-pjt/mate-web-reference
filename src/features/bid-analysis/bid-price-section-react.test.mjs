import assert from "node:assert/strict";
import test from "node:test";
import { screenTests } from "./react-test-kit.mjs";

const { mount: mountScreen, update, load, click, tap, type, text, requests, member } = screenTests("bid-price-section-tests");

/** 개찰 전 공고의 AI 투찰가와 계산기를 함께 띄운다. */
async function mount({ account, session, scenario = "price", respond } = {}) {
  const { createBidAnalysisFixtureHandler } = await load("/src/features/reference-preview/live-fixtures/bid-analysis.ts");
  await mountScreen({ screen: "/src/features/bid-analysis/bid-price-section.tsx", component: "BidPriceSection", props: { bidNoticeId: 2 }, account, session, handler: createBidAnalysisFixtureHandler(scenario), respond });
}
const paidAmount = () => document.querySelector('p[aria-live="polite"]').textContent;
const field = (label) => document.querySelector(`input[aria-label="${label}"]`);
const button = (name) => [...document.querySelectorAll("button")].find((item) => item.textContent === name);

test("추천 금액과 확률을 먼저 보여 주고 계산기는 같은 사정률에서 시작한다", async () => {
  await mount({ account: member });
  assert.match(text(), /이 공고는 601,976,177원에 넣는 걸 추천해요/);
  assert.match(text(), /예정가격은 추첨으로 정해져서 누구도 맞힐 수 없어요/);
  assert.equal(paidAmount(), "601,976,177원");
  assert.match(text(), /하한선 미달 가능성/);
});

test("추천 구간을 누르면 계산기의 조건을 고친 뒤에도 표에 적힌 금액이 나온다", async () => {
  await mount({ account: member });
  const second = [...document.querySelectorAll("tbody tr")][1].children[2].textContent;
  assert.notEqual(second, "601,976,177원");
  await click("2위 구간을 계산기에 넣기");
  assert.equal(paidAmount(), second);
  await type("기초금액", "500000000");
  await click("±2%");
  assert.notEqual(paidAmount(), second);
  await click("2위 구간을 계산기에 넣기");
  assert.equal(paidAmount(), second);
  assert.equal(field("기초금액").value, "656,260,000");
  assert.equal(button("±3%").getAttribute("aria-pressed"), "true");
});

test("공고와 다른 조건을 넣으면 예상 1순위 확률을 감추고, 되돌리면 다시 보여 준다", async () => {
  await mount({ account: member });
  const chance = /예상 1순위 확률0\.\d+%/, hidden = /공고와 다른 조건을 넣어서 예상 1순위 확률은 알 수 없어요/;
  assert.match(text(), chance);
  for (const [change, restore] of [[() => click("±2%"), () => click("±3%")], [() => type("기초금액", "500000000"), () => type("기초금액", "656260000")], [() => type("A값", "0"), () => type("A값", "42208397")]]) {
    await change();
    assert.doesNotMatch(text(), chance);
    assert.match(text(), hidden);
    await restore();
    assert.match(text(), chance);
    assert.doesNotMatch(text(), hidden);
  }
});

test("그래프는 마우스로 누르면 바로, 손가락으로는 설명을 연 칸을 다시 누르면 계산기에 넣는다", async () => {
  await mount({ account: member });
  const chart = document.querySelector('[role="img"][aria-label^="사정률별 1순위 확률"]');
  chart.getBoundingClientRect = () => ({ left: 0, width: 940 });
  const state = () => [/누르면 계산기에 넣어요/.test(chart.textContent), paidAmount()];
  await tap(chart);
  assert.deepEqual(state(), [true, "601,976,177원"]);
  await tap(chart);
  const [isOpen, lowest] = state();
  assert.ok(!isOpen && lowest !== "601,976,177원");
  await click("계산기에 넣기");
  assert.equal(paidAmount(), "601,976,177원");
  await tap(chart, ["pointerdown", "click"], "mouse");
  assert.equal(paidAmount(), lowest);
});

test("추천 구간이 세 개뿐이면 모두 보기를 두지 않는다", async () => {
  const cut = ({ status, forecast }) => ({ status, forecast: { ...forecast, topZones: forecast.topZones.slice(0, 3) } });
  await mount({ account: member, respond: async (url, read) => (url.endsWith("/forecast") ? cut(await read()) : undefined) });
  assert.match(text(), /추천 구간 TOP 3/);
  assert.equal(button("모두 보기"), undefined);
});

test("다른 공고로 옮기면 계산기에 적은 사정률과 조건을 버린다", async () => {
  await mount({ account: member });
  await type("사정률", "99.5");
  await type("기초금액", "500000000");
  await update({ bidNoticeId: 6 });
  assert.equal(paidAmount(), "601,976,177원");
  assert.equal(field("기초금액").value, "656,260,000");
});

test("확률이 비슷하면서 하한선 미달이 훨씬 적은 금액이 있으면 함께 알려 준다", async () => {
  await mount({ account: member });
  assert.doesNotMatch(text(), /하한선 미달이 걱정되면/);
  // 추천 금액이 하한선 미달이 잦은 98%대인 공고로 바꾼다.
  const risky = async (url, read) => {
    if (!url.endsWith("/forecast")) return undefined;
    const result = await read();
    return { ...result, forecast: { ...result.forecast, recommended: result.forecast.topZones.find((zone) => zone.fromRate === 98.4) } };
  };
  await mount({ account: member, respond: risky });
  assert.match(text(), /하한선 미달 가능성97\.5%.*하한선 미달이 걱정되면 602,859,617원도 있어요\. 하한선 미달 가능성은 1\.1%, 1순위 확률은 0\.42%예요/);
  await click("미달이 적은 금액을 계산기에 넣기");
  assert.equal(paidAmount(), "602,859,617원");
});

test("로그인하지 않아도 계산기는 쓰고, AI 투찰가는 로그인하도록 안내한다", async () => {
  await mount();
  assert.match(text(), /로그인하면 1순위 확률이 높으면서 하한선에 덜 미달하는 금액과 그 이유를 볼 수 있어요/);
  assert.deepEqual(requests, ["/api/v1/bid-notices/2/bid-price-conditions"]);
  // (656,260,000 − 42,208,397) × 89.745% + 42,208,397 = 593,289,008.1 → 원 단위로 올린다.
  assert.equal(paidAmount(), "593,289,009원");
  await type("사정률", "99.5");
  assert.equal(paidAmount(), "590,344,206원");
});

test("로그인 정보를 확인하지 못하면 알리고 다시 확인할 수 있으며, 계산기는 그대로 쓴다", async () => {
  let refreshed = 0;
  await mount({ session: { status: "error", refreshAuthentication: async () => { refreshed += 1; throw new Error("offline"); } } });
  assert.match(text(), /로그인 정보를 확인하지 못했어요/);
  assert.equal(paidAmount(), "593,289,009원");
  await click("다시 시도");
  assert.equal(refreshed, 1);
});

test("공사의 A값을 모르면 계산하지 않고 기다리고, 0이라고 적은 것과는 구분한다", async () => {
  await mount({ respond: async (_url, read) => ({ ...(await read()), aValue: null }) });
  assert.match(text(), /A값을 넣으면 투찰금액을 계산해 드려요\.공고문에 A값이 없으면 0을 넣어 주세요/);
  assert.equal(button("금액 복사"), undefined);
  assert.doesNotMatch(text(), /하한선 미달 가능성/);
  await type("A값", "0");
  // 656,260,000 × 89.745% = 588,960,537
  assert.equal(paidAmount(), "588,960,537원");
  await type("A값", "42208397");
  assert.equal(paidAmount(), "593,289,009원");
});

test("0% 기준으로 바꾸면 적던 칸도 따라 바뀌고, 사정률을 비우거나 0% 이하로 적으면 계산하지 않는다", async () => {
  await mount();
  await type("사정률", "99.5");
  // 버튼을 눌러도 칸이 포커스를 잃지 않는 브라우저가 있다. 이 테스트의 click도 포커스를 옮기지 않는다.
  await click("0% 기준");
  assert.equal(field("사정률").value, "-0.5");
  await type("사정률", "-0.25");
  assert.equal(field("사정률").value, "-0.25");
  await click("100% 기준");
  assert.equal(field("사정률").value, "99.75");
  // (656,260,000 × 99.75% − 42,208,397) × 89.745% + 42,208,397 = 591,816,606.8
  assert.equal(paidAmount(), "591,816,607원");
  await type("사정률", "");
  assert.match(text(), /사정률을 넣으면 투찰금액을 계산해 드려요/);
  await click("0% 기준");
  await type("사정률", "-105");
  assert.match(text(), /사정률을 넣으면 투찰금액을 계산해 드려요/);
  assert.equal(button("금액 복사"), undefined);
});

test("예정가격이 나올 수 없는 사정률이면 확률 대신 이유를 알려 준다", async () => {
  await mount();
  await type("사정률", "97.1");
  assert.match(text(), /예정가격이 97\.5625%보다 낮게 나올 수 없어서, 이 금액은 반드시 하한선 미달이에요/);
  await type("사정률", "102.9");
  assert.match(text(), /예정가격이 102\.3571%보다 높게 나올 수 없어요\. 더 낮게 써도 하한선 미달이 되지 않아요/);
  assert.doesNotMatch(text(), /하한선 미달 가능성\d/);
});

test("나올 수 없는 사정률이어도 하한선 미달이 될 수 있는 금액이면 경고와 확률을 함께 보여 준다", async () => {
  // 예정가격이 100억 원 아래면 순공사원가의 98%가 하한선이라, 102%를 노린 91억 8천만 원도 예정가격이 98.6~100%로 정해지면 미달이다.
  await mount({ respond: async (_url, read) => ({ ...(await read()), baseAmount: 10_000_000_000, lowerLimitRate: 90, aValue: 0, pureConstructionCost: 9_500_000_000, reservePriceRangeBeginRate: -2, reservePriceRangeEndRate: 2 }) });
  await type("사정률", "102");
  assert.equal(paidAmount(), "9,180,000,000원");
  assert.match(text(), /예정가격은 98\.4000~101\.6000% 사이에서만 나와요/);
  assert.match(text(), /하한선 미달 가능성\d/);
  assert.doesNotMatch(text(), /미달이 되지 않아요/);
});

test("확률을 계산할 수 없는 예비가격 범위면 공고의 범위를 알려 준다", async () => {
  await mount({ respond: async (_url, read) => ({ ...(await read()), reservePriceRangeBeginRate: -2.5, reservePriceRangeEndRate: 2.5 }) });
  assert.match(text(), /이 공고의 예비가격은 기초금액의 97\.5~102\.5%에서 나와요/);
  assert.doesNotMatch(text(), /하한선 미달 가능성\d/);
  await click("±2%");
  assert.match(text(), /하한선 미달 가능성\d/);
});

test("적격심사 점수로 구한 투찰률을 계산기에 넣는다", async () => {
  await mount();
  await click("점수로 계산");
  await type("가격이 아닌 점수", "19");
  // 추정가격 3억~10억 원 공사: 90 − (80 − (95 − 19)) ÷ 20 − 0.005 = 89.795
  assert.match(text(), /가격에서 76점을 받아야 해요\. 통과하려면 투찰률이 89\.795% 이상이어야 해요/);
  await click("이 투찰률 쓰기");
  assert.match(text(), /× 89\.795%/);
});

test("쓸 적격심사 기준을 모르면 칸을 비워 두고, 모두 넣어야 투찰률을 쓸 수 있다", async () => {
  await mount({ respond: async (_url, read) => ({ ...(await read()), businessType: "SERVICE", aValue: 0, pureConstructionCost: null }) });
  await click("점수로 계산");
  const labels = ["가격 배점", "계수", "기준 비율", "통과 점수", "가격이 아닌 점수"];
  assert.deepEqual(labels.map((label) => field(label).value), ["", "", "", "", ""]);
  for (const [index, value] of ["60", "0", "88", "85"].entries()) await type(labels[index], value);
  assert.match(text(), /모두 넣어 주세요/);
  assert.equal(button("이 투찰률 쓰기").disabled, true);
  await type("가격이 아닌 점수", "40");
  assert.match(text(), /계수는 0보다 커야 해요/);
  await type("계수", "4");
  await type("기준 비율", "0");
  assert.match(text(), /기준 비율은 0보다 크고 100 이하여야 해요/);
  assert.equal(button("이 투찰률 쓰기").disabled, true);
  await type("기준 비율", "88");
  assert.equal(button("이 투찰률 쓰기").disabled, false);
  await click("이 투찰률 쓰기");
  assert.match(text(), /× 84\.245%/);
});

test("만들 수 없는 공고는 이유를 말하고, 기초금액이 없으면 계산기가 입력을 기다린다", async () => {
  await mount({ account: member, respond: (url) => (url.endsWith("/forecast") ? { status: "NOT_ENOUGH_OPENINGS", forecast: null } : undefined) });
  assert.match(text(), /조건이 비슷한 개찰 결과가 모자라서 AI 투찰가를 만들 수 없어요/);
  const range = { reservePriceRangeBeginRate: null, reservePriceRangeEndRate: null }, empty = { ...range, businessType: "SERVICE", baseAmount: null, estimatedPrice: null, lowerLimitRate: null, aValue: null, pureConstructionCost: null };
  for (const [missing, conditions] of [["금액 조건이 모두", {}], ["예비가격 범위가", range], ["낙찰하한율이", { ...range, lowerLimitRate: null }], ["A값이", { ...range, aValue: null }], ["기초금액이", empty]]) {
    await mount({ account: member, respond: async (url, read) => (url.endsWith("/forecast") ? { status: "BASE_AMOUNT_MISSING", forecast: null } : { ...(await read()), ...conditions }) });
    assert.ok(text().includes(`${missing} 공개되면 AI 투찰가를 보여드려요.`), missing);
  }
  assert.match(text(), /기초금액, 투찰률을 넣으면 투찰금액을 계산해 드려요/);
  assert.equal(field("A값"), null);
});

test("공고 금액을 읽지 못하면 두 카드 모두 알리고, 다시 시도하면 못 읽은 것만 다시 읽는다", async () => {
  let failing = true;
  await mount({ account: member, respond: (url) => { if (failing && url.endsWith("/bid-price-conditions")) throw new Error("500"); } });
  assert.match(text(), /AI 투찰가를 불러오지 못했어요\..*공고 금액을 불러오지 못했어요\./);
  failing = false;
  requests.length = 0;
  await click("다시 시도");
  assert.deepEqual(requests, ["/api/v1/bid-notices/2/bid-price-conditions"]);
  assert.match(text(), /이 공고는 601,976,177원에 넣는 걸 추천해요/);
  assert.equal(paidAmount(), "601,976,177원");
});

test("미리보기의 공고 목록과 알림은 상세와 같은 AI 투찰가와 개찰 결과를 적고, A값을 모르는 공사는 비운다", async () => {
  const { createBidAnalysisFixtureHandler } = await load("/src/features/reference-preview/live-fixtures/bid-analysis.ts");
  const placeOf = (result) => result && [result.position, result.openingRank ?? result.expectedRank ?? null, result.belowMinimumOrder, result.sameAmountCompanyCount];
  // 1·2번이 공사다. 개찰 결과는 이름에 analysis가 든 상태의 공사에만 있다.
  for (const [scenario, forecasted, opened] of [["default", [3, 4], []], ["bid-alerts-analysis", [1, 2, 3, 4], [1, 2]]]) {
    const handler = createBidAnalysisFixtureHandler(scenario), read = async (path) => (await (await handler(new URL(`/api/v1/bid-analysis/bid-notices${path}`, "http://localhost")))?.json())?.data;
    for (const { bidNoticeId: id, forecast, myCompanyResult } of await read("?ids=1,2,3,4")) {
      const planned = (await read(`/${id}/forecast`)).forecast?.recommended, outcome = (await read(`/${id}/bid-results/7/analysis/forecast`))?.forecast ?? null, { company } = await read(`/${id}/bid-results/7/my-company`);
      assert.deepEqual([planned, outcome, company].map(Boolean), [forecasted, opened, opened].map((ids) => ids.includes(id)));
      assert.deepEqual([forecast?.bidAmount, forecast?.bidAmount, placeOf(forecast?.result ?? null), placeOf(myCompanyResult)], [planned?.bidAmount, (outcome ?? planned)?.bidAmount, placeOf(outcome), placeOf(company)]);
    }
  }
});
