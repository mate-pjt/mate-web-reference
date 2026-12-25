import assert from "node:assert/strict";
import test from "node:test";
import { screenTests } from "./react-test-kit.mjs";

const { mount: mountScreen, load, click, type, text, requests } = screenTests("bid-price-section-tests");

/** 개찰 전 공고의 계산기를 띄운다. */
async function mount({ scenario = "price", respond } = {}) {
  const { createBidAnalysisFixtureHandler } = await load("/src/features/reference-preview/live-fixtures/bid-analysis.ts");
  await mountScreen({ screen: "/src/features/bid-analysis/bid-price-section.tsx", component: "BidPriceSection", props: { bidNoticeId: 2 }, handler: createBidAnalysisFixtureHandler(scenario), respond });
}
const paidAmount = () => document.querySelector('p[aria-live="polite"]').textContent;
const field = (label) => document.querySelector(`input[aria-label="${label}"]`);
const button = (name) => [...document.querySelectorAll("button")].find((item) => item.textContent === name);

test("로그인하지 않아도 공고의 금액으로 투찰금액을 계산하고, 사정률을 바꾸면 다시 계산한다", async () => {
  await mount();
  assert.deepEqual(requests, ["/api/v1/bid-notices/2/bid-price-conditions"]);
  // (656,260,000 − 42,208,397) × 89.745% + 42,208,397 = 593,289,008.1 → 원 단위로 올린다.
  assert.equal(paidAmount(), "593,289,009원");
  await type("사정률", "99.5");
  assert.equal(paidAmount(), "590,344,206원");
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

test("기초금액이 없으면 입력을 기다리고, 공사가 아니면 A값을 묻지 않는다", async () => {
  await mount();
  assert.ok(field("A값"));
  await mount({ respond: () => ({ businessType: "SERVICE", baseAmount: null, estimatedPrice: null, lowerLimitRate: null, aValue: null, pureConstructionCost: null, reservePriceRangeBeginRate: null, reservePriceRangeEndRate: null }) });
  assert.match(text(), /기초금액, 투찰률을 넣으면 투찰금액을 계산해 드려요/);
  assert.equal(field("A값"), null);
});

test("공고 금액을 불러오지 못하면 다시 시도할 수 있다", async () => {
  let failing = true;
  await mount({ respond: () => { if (failing) throw new Error("offline"); } });
  assert.match(text(), /공고 금액을 불러오지 못했어요/);
  failing = false;
  await click("다시 시도");
  assert.equal(paidAmount(), "593,289,009원");
});
