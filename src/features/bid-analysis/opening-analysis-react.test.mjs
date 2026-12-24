import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import path from "node:path";
import test, { after, before, beforeEach } from "node:test";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import React, { act } from "react";
import { createServer } from "vite";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
// 화면이 부르는 API는 미리보기와 같은 합성 개찰이 답한다. 요청 경로는 requests에 쌓인다.
const mocks = {
  "@/data/bids/api-client": "export const fetchBidApiData = (path) => globalThis.__opening(path);",
  "@/components/icons": 'export const InfoIcon = () => null;',
  "@/components/ui/reference-dialog": 'import React from "react"; export const ReferenceDialog = ({ title, children }) => React.createElement("section", { role: "dialog" }, title, children);',
};
let dom, vite, createRoot, Section, createHandler, requests, mounted;

before(async () => {
  dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/bids/2" });
  Object.defineProperties(globalThis, {
    window: { configurable: true, value: dom.window }, document: { configurable: true, value: dom.window.document },
    HTMLElement: { configurable: true, value: dom.window.HTMLElement }, IS_REACT_ACT_ENVIRONMENT: { configurable: true, value: true },
  });
  ({ createRoot } = await import("react-dom/client"));
  vite = await createServer({
    root, cacheDir: path.join(tmpdir(), "mate-opening-analysis-tests"), appType: "custom", logLevel: "silent", server: { middlewareMode: true },
    resolve: { alias: [...Object.keys(mocks).map((find) => ({ find, replacement: `virtual:opening:${find}` })), { find: "@", replacement: path.join(root, "src") }] },
    plugins: [{
      name: "opening-analysis-mocks", enforce: "pre",
      resolveId: (id) => (id.startsWith("virtual:opening:") ? `\0${id}` : null),
      load: (id) => (id.startsWith("\0virtual:opening:") ? mocks[id.slice("\0virtual:opening:".length)] : null),
    }],
  });
  Section = (await vite.ssrLoadModule("/src/features/bid-analysis/opening-analysis-section.tsx")).OpeningAnalysisSection;
  createHandler = (await vite.ssrLoadModule("/src/features/reference-preview/live-fixtures/bid-analysis.ts")).createBidAnalysisFixtureHandler;
});
after(async () => { await vite?.close(); dom?.window.close(); delete globalThis.__opening; });
beforeEach(() => { requests = []; });

/** 카드를 띄운다. respond가 값을 돌려주면 합성 개찰 대신 그 값으로 답한다. */
async function mount({ scenario = "result-analysis", bidNoticeId = 2, results = [{ bidResultId: 7, bidClsfcNo: "0", rbidNo: "000" }], respond = () => undefined } = {}) {
  const handler = createHandler(scenario);
  globalThis.__opening = async (url) => {
    requests.push(url);
    const custom = respond(url);
    return custom !== undefined ? custom : (await (await handler(new URL(url, "http://localhost"), {})).json()).data;
  };
  const host = document.createElement("div");
  document.body.replaceChildren(host);
  if (mounted) await act(async () => mounted.unmount());
  mounted = createRoot(host);
  await act(async () => mounted.render(React.createElement(Section, { bidNoticeId, results })));
  await settle();
}
const settle = () => act(async () => { for (let turn = 0; turn < 5; turn += 1) await new Promise((resolve) => setTimeout(resolve)); });
const text = () => document.body.textContent;
async function click(name) {
  const element = [...document.querySelectorAll("button")].find((button) => button.textContent === name);
  assert.ok(element, `${name} 버튼이 없어요`);
  await act(async () => element.dispatchEvent(new window.MouseEvent("click", { bubbles: true })));
  await settle();
}

test("가장 유리했던 금액과 실제 1순위를 조합 수로 견준다", async () => {
  await mount();
  assert.match(text(), /이번 개찰에서 가장 유리했던 금액은 587,451,356원이에요/);
  assert.match(text(), /1,365가지 방법 중 48가지에서 1순위가 되는 금액이에요\. 실제 1순위 금액은 2가지였어요/);
  const [first, best] = [...document.querySelectorAll("table tbody tr")].map((row) => row.textContent);
  assert.match(first, /실제 1순위.*594,951,032원100\.2822% \(\+0\.2822%\)1위2가지/);
  assert.match(best, /가장 유리한 금액.*587,451,356원.*미달 \d+번째48가지/);
  assert.match(text(), /1순위가 될 수 있던 폭2,347원/);
  assert.match(text(), /하한선 미달 373곳 \(73\.3%\)/);
  assert.deepEqual(requests, ["/api/v1/bid-notices/2/bid-results/7/analysis"]);
});

test("분포는 그래프와 표로 같은 값을 보여 준다", async () => {
  await mount();
  const bar = document.querySelector('figure button[aria-label^="사정률 100.0%"]').getAttribute("aria-label");
  const [, planned, company, advantage] = /예정가격이 나올 확률 ([\d.]+%), 업체가 넣은 비율 ([\d.]+%), 평균 대비 ([\d.]+배)/.exec(bar);
  await click("표로 보기");
  assert.equal(document.querySelector("figure"), null);
  const row = [...document.querySelectorAll("tbody tr")].find((item) => item.textContent.startsWith("100.0~100.1%"));
  assert.equal(row.textContent, `100.0~100.1%${planned}${company}${advantage}`);
});

test("계산할 수 없는 회차는 숫자 대신 이유를 보여 준다", async () => {
  await mount({ scenario: "result-analysis-a-value" });
  assert.match(text(), /A값을 확인하지 못했어요/);
  for (const [status, reason] of [["RESERVE_PRICE_MISSING", /예비가격 15개가 공개되지 않아/], ["RESULT_MISMATCH", /나라장터 결과와 맞지 않아요/]]) {
    await mount({ respond: () => ({ status, competition: null }) });
    assert.match(text(), reason);
    assert.equal(document.querySelector("table"), null);
  }
  // 3번은 용역이라 공사 예시의 A값과 순공사원가로 계산하지 않는다.
  await mount({ bidNoticeId: 3 });
  assert.match(text(), /예비가격 15개가 공개되지 않아/);
});

test("실제 1순위나 분포 구간이 없어도 나머지는 보여 주고, 예정가격은 0.01원까지 적는다", async () => {
  const response = await createHandler("result-analysis")(new URL("http://localhost/api/v1/bid-notices/2/bid-results/7/analysis"), {});
  const { status, competition } = (await response.json()).data;
  await mount({ respond: () => ({ status, competition: { ...competition, plannedPrice: 658_109_325.25, firstPlace: null, rateZones: [] } }) });
  assert.match(text(), /가장 유리했던 금액은 587,451,356원.*예정가격658,109,325\.25원.*사정률 분포를 그릴 자료가 없어요/);
  assert.match(text(), /탈락선과 예정가격 사이에 업체가 없었어요/);
  assert.doesNotMatch(text(), /실제 1순위/);
});

test("분석을 불러오지 못하면 다시 시도할 수 있고, 회차를 바꾸면 그 회차를 읽는다", async () => {
  let failing = true;
  await mount({ results: [{ bidResultId: 7, bidClsfcNo: "0", rbidNo: "000" }, { bidResultId: 9, bidClsfcNo: "0", rbidNo: "001" }], respond: () => { if (failing) throw new Error("offline"); } });
  assert.match(text(), /개찰 분석을 불러오지 못했어요/);
  failing = false;
  await click("다시 시도");
  assert.match(text(), /587,451,356원/);
  const select = document.querySelector('select[aria-label="분석할 회차"]');
  await act(async () => { select.value = "9"; select.dispatchEvent(new window.Event("change", { bubbles: true })); });
  await settle();
  assert.equal(requests.at(-1), "/api/v1/bid-notices/2/bid-results/9/analysis");
});

test("1순위 조합이 처음인 사람은 설명을 열어 볼 수 있다", async () => {
  await mount();
  await click("1순위 조합이 뭐예요?");
  assert.match(document.querySelector('[role="dialog"]').textContent, /뽑는 방법은 모두 1,365가지예요.*예정가격보다 높으면 탈락하고.*같은 금액을 넣은 업체가 있으면/);
});
