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

test("로그인하지 않아도 공고의 금액으로 투찰금액을 계산하고, 사정률을 바꾸면 다시 계산한다", async () => {
  await mount();
  assert.deepEqual(requests, ["/api/v1/bid-notices/2/bid-price-conditions"]);
  // (656,260,000 − 42,208,397) × 89.745% + 42,208,397 = 593,289,008.1 → 원 단위로 올린다.
  assert.equal(paidAmount(), "593,289,009원");
  await type("사정률", "99.5");
  assert.equal(paidAmount(), "590,344,206원");
});

test("공사의 A값을 모르면 0원으로 계산했다고 알리고, 넣으면 알림이 사라진다", async () => {
  await mount({ respond: async (_url, read) => ({ ...(await read()), aValue: null }) });
  assert.match(text(), /A값을 비워 두어 0원으로 계산했어요/);
  await type("A값", "42208397");
  assert.equal(paidAmount(), "593,289,009원");
  assert.doesNotMatch(text(), /A값을 비워 두어/);
});

test("예정가격이 나올 수 없는 사정률이면 확률 대신 이유를 알려 준다", async () => {
  await mount();
  await type("사정률", "97.1");
  assert.match(text(), /예정가격이 97\.5625%보다 낮게 나올 수 없어서, 이 금액은 반드시 하한선 미달이에요/);
  await type("사정률", "102.9");
  assert.match(text(), /예정가격이 102\.3571%보다 높게 나올 수 없어요/);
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
  assert.match(text(), /투찰률이 .*% 이상이면 통과해요/);
  await type("가격이 아닌 점수", "28");
  const rate = /투찰률이 ([\d.]+)% 이상이면/.exec(text())[1];
  await click("이 투찰률 쓰기");
  assert.ok(text().includes(`× ${rate}%`), `${rate}%로 다시 계산해야 한다`);
});

test("기초금액이 없으면 입력을 기다리고, 공사가 아니면 A값을 묻지 않는다", async () => {
  await mount({ respond: () => ({ businessType: "SERVICE", baseAmount: null, estimatedPrice: null, lowerLimitRate: null, aValue: null, pureConstructionCost: null, reservePriceRangeBeginRate: null, reservePriceRangeEndRate: null }) });
  assert.match(text(), /기초금액과 투찰률을 넣으면 투찰금액을 계산해 드려요/);
  assert.doesNotMatch(text(), /A값공고문/);
});

test("공고 금액을 불러오지 못하면 다시 시도할 수 있다", async () => {
  let failing = true;
  await mount({ respond: () => { if (failing) throw new Error("offline"); } });
  assert.match(text(), /공고 금액을 불러오지 못했어요/);
  failing = false;
  await click("다시 시도");
  assert.equal(paidAmount(), "593,289,009원");
});
