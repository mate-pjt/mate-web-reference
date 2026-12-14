import assert from "node:assert/strict";
import path from "node:path";
import test, { after, before } from "node:test";
import { fileURLToPath } from "node:url";

import { JSDOM } from "jsdom";
import React, { act } from "react";
import { flushSync } from "react-dom";
import { createServer } from "vite";

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

let dom;
let createRoot;
let vite;
let BidFilterToolbar;

const virtualModules = {
  "@/components/icons": `
    import React from "react";
    export function CalendarIcon() { return null; }
    export function LeftArrowIcon() { return null; }
    export function RightArrowIcon() { return null; }
    export function DownArrowIcon() { return React.createElement("span", null, "⌄"); }
    export function CheckIcon() { return null; }
    export function InfoIcon() { return null; }
    export function ResetIcon() { return null; }
  `,
  "@/components/ui/input": `
    import React from "react";
    export function SearchInput({ onValueChange, placeholder, value }) {
      return React.createElement("input", {
        onInput: (event) => onValueChange?.(event.currentTarget.value),
        placeholder,
        value,
      });
    }
  `,
  "@/components/ui/select": `
    import React from "react";
    export function Select({ placeholder, options = [], onValueChange }) {
      return React.createElement("div", null, placeholder, options.map(option => React.createElement("button", { key: option.value, type: "button", onClick: () => onValueChange?.(option.value) }, option.label)));
    }
  `,
  "@/components/ui/figma-image": 'import React from "react";export default function Image(props){return React.createElement("img",props);}',
  "@/data/bids/browser-reader": `
    export async function searchBidIndustries() { return []; }
    export async function loadBidIndustryCategories() { return [{code:"BUILD",name:"건설",displayMode:"VISIBLE",sortOrder:1,industryCount:2}]; }
  `,
  "@/data/bids/api-client": `
    export class BidApiError extends Error {}
  `,
};

before(async () => {
  dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", {
    url: "http://localhost/bids",
  });
  Object.defineProperties(globalThis, {
    window: { configurable: true, value: dom.window },
    document: { configurable: true, value: dom.window.document },
    Node: { configurable: true, value: dom.window.Node },
    HTMLElement: { configurable: true, value: dom.window.HTMLElement },
    MouseEvent: { configurable: true, value: dom.window.MouseEvent },
    IS_REACT_ACT_ENVIRONMENT: { configurable: true, value: true, writable: true },
  });

  // 금액 입력의 변경 이벤트를 감지하려면 DOM을 설정한 뒤 React를 연결한다.
  ({ createRoot } = await import("react-dom/client"));
  vite = await createServer({
    root: PROJECT_ROOT,
    appType: "custom",
    logLevel: "silent",
    resolve: {
      alias: [
        ...Object.keys(virtualModules).map((source) => ({
          find: source,
          replacement: `virtual:mate-test:${source}`,
        })),
        { find: "@", replacement: path.join(PROJECT_ROOT, "src") },
      ],
    },
    server: { middlewareMode: true },
    plugins: [{
      name: "mate-bid-filter-react-integration-mocks",
      enforce: "pre",
      resolveId(source) {
        const prefix = "virtual:mate-test:";
        return source.startsWith(prefix) ? `\0mate-test:${source.slice(prefix.length)}` : null;
      },
      load(id) {
        const prefix = "\0mate-test:";
        return id.startsWith(prefix) ? virtualModules[id.slice(prefix.length)] : null;
      },
    }],
  });
  ({ BidFilterToolbar } = await vite.ssrLoadModule(
    "/src/components/bids/bid-filter-toolbar.tsx",
  ));
});

after(async () => {
  await vite?.close();
  dom?.window.close();
});

test("RESULT final-award range applies separately from the saved personal filter", async () => {
  resetDom();
  const calls = [];
  const root = createRoot(document.getElementById("root"));
  try {
    await act(async () => root.render(React.createElement(BidFilterToolbar, {
      ...props(), view: "RESULT", onSave: async () => { throw new Error("must not save personal filter"); },
      onSaveResultAmount: async (min, max) => { calls.push([min, max]); return true; },
    })));
    await click(button("낙찰금액"));
    await click(button("~ 1억 원 미만"));
    await click(button("저장"));
    assert.deepEqual(calls, [[null, 99_999_999]]);
  } finally { await act(async () => root.unmount()); }
});

test("bid types toggle as a multi selection and a failed save keeps its draft open", async () => {
  resetDom();
  const saved = [];
  let succeeds = false;
  const root = createRoot(document.getElementById("root"));
  try {
    act(() => flushSync(() => root.render(React.createElement(BidFilterToolbar, {
      ...props(),
      onSave: async (draft) => {
        saved.push(draft);
        return succeeds;
      },
    }))));

    await click(button("공고 유형"));
    await click(button("공사"));
    await click(button("물품"));
    await click(button("저장"));
    assert.deepEqual(saved[0].bidTypes, ["CONSTRUCTION", "GOODS"]);
    assert.ok(button("공사"), "failed save must keep the editor open");

    succeeds = true;
    await click(button("저장"));
    assert.equal(optionalButton("공사"), undefined);

    await click(button("계약방법"));
    await click(button("일반경쟁"));
    await click(button("제한경쟁"));
    await click(button("저장"));
    assert.deepEqual(saved[2].contractMethods, ["GENERAL", "LIMITED"]);
  } finally {
    await act(async () => root.unmount());
  }
});

test("default construction hides filter reset and additional conditions restore it", async () => {
  resetDom();
  const root = createRoot(document.getElementById("root"));
  const defaults = props();
  let resets = 0;
  const render = async (filter) => act(async () => root.render(React.createElement(BidFilterToolbar, {
    ...defaults, filter, onResetAll: async () => { resets++; },
  })));
  try {
    await render({ ...defaults.filter, bidTypes: ["CONSTRUCTION"] });
    assert.equal(optionalButton("필터 초기화"), undefined);
    await render({ ...defaults.filter, bidTypes: ["CONSTRUCTION"], amountMax: 100_000_000 });
    await click(button("필터 초기화"));
    assert.equal(resets, 1);
    await render({ ...defaults.filter, bidTypes: ["GOODS"] });
    assert.ok(optionalButton("필터 초기화"));
    await render(defaults.filter);
    assert.equal(optionalButton("필터 초기화"), undefined);
  } finally { await act(async () => root.unmount()); }
});

test("closing-soon hides the period control for its fixed three-day window", () => {
  resetDom();
  const root = createRoot(document.getElementById("root"));
  try {
    act(() => flushSync(() => root.render(React.createElement(BidFilterToolbar, {
      ...props(),
      view: "CLOSING_SOON",
    }))));
    assert.equal(optionalButton("기간"), undefined);
  } finally {
    act(() => root.unmount());
  }
});

test("amount presets preserve the other draft fields", async () => {
  resetDom();
  let saved;
  const root = createRoot(document.getElementById("root"));
  try {
    act(() => flushSync(() => root.render(React.createElement(BidFilterToolbar, {
      ...props(),
      filter: { ...props().filter, bidTypes: ["GOODS"] },
      onSave: async (draft) => {
        saved = draft;
        return true;
      },
    }))));

    await click(button("금액"));
    await click(button("1억 원 ~ 5억 원"));
    await click(button("저장"));

    assert.deepEqual(saved.bidTypes, ["GOODS"]);
    assert.equal(saved.amountType, "ESTIMATED_PRICE");
    assert.equal(saved.amountMin, 100_000_000);
    assert.equal(saved.amountMax, 499_999_999);
  } finally {
    await act(async () => root.unmount());
  }
});

test("invalid guest amount range stays open with an explanation before onSave or URL work", async () => {
  resetDom();
  let saves = 0;
  const root = createRoot(document.getElementById("root"));
  try {
    await act(async () => root.render(React.createElement(BidFilterToolbar, {
      ...props(), persistsPersonalFilter: false,
      filter: { ...props().filter, amountType: "BASE_PRICE", amountMin: 200, amountMax: 100 },
      onSave: async () => { saves++; return true; },
    })));
    await click(button("기초금액 · 200 ~ 100원"));
    await click(button("적용"));
    assert.equal(saves, 0);
    assert.match(document.querySelector('[role="alert"]').textContent, /최소 금액은 최대 금액보다/);
    assert.ok(button("적용"));
  } finally { await act(async () => root.unmount()); }
});

test("a rejected save shows retry guidance without an unhandled rejection", async () => {
  resetDom();
  const root = createRoot(document.getElementById("root"));
  try {
    await act(async () => root.render(React.createElement(BidFilterToolbar, { ...props(), onSave: async () => { throw Error("offline"); } })));
    await click(button("금액")); await click(button("1억 원 ~ 5억 원")); await click(button("저장"));
    assert.match(document.querySelector('[role="alert"]').textContent, /조건을 적용하지 못했어요/);
    assert.ok(button("저장"));
  } finally { await act(async () => root.unmount()); }
});

test("unchanged filters cannot save and reverting a selection disables save again", async () => {
  resetDom();
  let saves = 0;
  const root = createRoot(document.getElementById("root"));
  try {
    await act(async () => root.render(React.createElement(BidFilterToolbar, {
      ...props(), filter: { ...props().filter, bidTypes: ["CONSTRUCTION"] },
      onSave: async () => { saves++; return true; },
    })));
    await click(button("계약방법"));
    assert.equal(button("저장").disabled, true);
    assert.equal(button("초기화").disabled, true);
    await click(button("저장"));
    assert.equal(saves, 0);
    await click(button("일반경쟁"));
    assert.equal(button("저장").disabled, false);
    await click(button("일반경쟁"));
    assert.equal(button("저장").disabled, true);
    await click(button("제한경쟁"));
    await click(button("저장"));
    assert.equal(saves, 1);
  } finally { await act(async () => root.unmount()); }
});

function dateControl(label) {
  const control = document.querySelector(`[aria-label="${label}"]`);
  assert.ok(control, `${label} 표시`);
  return control;
}

async function typeDate(label, value) {
  await act(async () => {
    const field = dateControl(label);
    Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, "value").set.call(field, value);
    field.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
  });
}

async function dateKey(target, key, altKey = false) {
  await act(async () => {
    target.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key, altKey, bubbles: true }));
  });
}

test("기간 달력에서 연도를 넘겨 선택해도 저장하기 전까지 기존 기간이 유지된다", async () => {
  resetDom();
  const root = createRoot(document.getElementById("root"));
  const saved = [];
  const filter = { ...props().filter, dateType: "BID_BEGIN", dateFrom: "2026-01-01", dateTo: "2026-05-01" };
  try {
    await act(async () => root.render(React.createElement(BidFilterToolbar, {
      ...props(), filter, onSave: async value => { saved.push(value); return true; },
    })));
    await click(button("입찰개시일 · 26.01.01 ~ 26.05.01"));
    const start = dateControl("기간 시작일");
    await click(start);
    assert.equal(dateControl("2026년 1월 1일").getAttribute("aria-pressed"), "true");
    await click(dateControl("이전 달"));
    await click(dateControl("2025년 12월 31일"));
    assert.equal(start.value, "2025-12-31");
    assert.equal(document.activeElement, start);
    assert.equal(document.querySelector('[role="dialog"]'), null);
    assert.deepEqual(saved, []);
    await click(button("저장"));
    assert.deepEqual(saved, [{ ...filter, dateFrom: "2025-12-31" }]);
  } finally { await act(async () => root.unmount()); }
});

test("개찰일 달력에서 윤일과 여섯째 줄 날짜를 고르고 시작일과 종료일을 바꿔 연다", async () => {
  resetDom();
  const root = createRoot(document.getElementById("root"));
  const saved = [];
  try {
    await act(async () => root.render(React.createElement(BidFilterToolbar, {
      ...props(), view: "RESULT", onSave: async value => { saved.push(value); return true; },
    })));
    await click(button("개찰일"));
    const start = dateControl("기간 시작일");
    const end = dateControl("기간 종료일");
    await typeDate("기간 시작일", "2024-01-30");
    await typeDate("기간 종료일", "2024-03-01");
    await click(start);
    await click(dateControl("다음 달"));
    assert.equal(document.querySelector('[aria-label="2024년 2월 30일"]'), null);
    await click(dateControl("2024년 2월 29일"));
    await click(start);
    await click(end);
    assert.equal(document.querySelectorAll('[role="dialog"]').length, 1);
    await click(dateControl("2024년 3월 31일"));
    await click(button("저장"));
    assert.deepEqual(saved.map(v => [v.dateFrom, v.dateTo]), [["2024-02-29", "2024-03-31"]]);
  } finally { await act(async () => root.unmount()); }
});

test("기간 달력의 방향키로 날짜를 옮기고 Escape를 누르면 달력만 닫는다", async () => {
  resetDom();
  const root = createRoot(document.getElementById("root"));
  try {
    await act(async () => root.render(React.createElement(BidFilterToolbar, props())));
    await click(button("기간"));
    const start = dateControl("기간 시작일");
    await typeDate("기간 시작일", "2025-02-28");
    await dateKey(start, "ArrowDown", true);
    assert.equal(document.activeElement, dateControl("2025년 2월 28일"));
    await dateKey(document.activeElement, "ArrowRight");
    assert.equal(document.activeElement, dateControl("2025년 3월 1일"));
    await dateKey(document.activeElement, "Escape");
    assert.equal(document.activeElement, start);
    assert.equal(start.value, "2025-02-28");
    assert.equal(document.querySelector('[role="dialog"]'), null);
    await dateKey(start, "Escape");
    assert.equal(document.querySelector('[aria-label="기간 시작일"]'), null);
  } finally { await act(async () => root.unmount()); }
});

test("달력 제목을 눌러 초점이 빠진 뒤 Escape로 달력만 닫고 입력 중인 기간을 저장한다", async () => {
  resetDom();
  const root = createRoot(document.getElementById("root"));
  let saved;
  try {
    await act(async () => root.render(React.createElement(BidFilterToolbar, {
      ...props(), onSave: async filter => { saved = filter; return true; },
    })));
    await click(button("기간"));
    await typeDate("기간 시작일", "2026-01-01");
    await typeDate("기간 종료일", "2026-01-31");
    const end = dateControl("기간 종료일");
    await click(end);
    const title = document.querySelector('[role="dialog"] [aria-live]');
    assert.equal(title.textContent, "2026년 1월");
    // JSDOM에서는 제목처럼 초점을 받지 않는 곳을 눌러도 blur가 자동 발생하지 않는다.
    await act(async () => document.activeElement.blur());
    await click(title);
    await dateKey(document.activeElement, "Escape");
    assert.equal(document.querySelector('[role="dialog"]'), null);
    assert.equal(document.activeElement, end);
    await click(button("저장"));
    assert.equal(saved.dateFrom, "2026-01-01");
    assert.equal(saved.dateTo, "2026-01-31");
  } finally { await act(async () => root.unmount()); }
});

test("date and amount presets save the displayed default or explicitly selected basis", async () => {
  resetDom();
  const saved = [];
  const root = createRoot(document.getElementById("root"));
  try {
    await act(async () => root.render(React.createElement(BidFilterToolbar, {
      ...props(), onSave: async draft => { saved.push(draft); return true; },
    })));
    await click(button("기간")); await click(button("1개월"));
    assert.match(button("1개월").className, /border-primary-300/);
    await typeDate("기간 종료일", "2099-01-01");
    assert.doesNotMatch(button("1개월").className, /border-primary-300/);
    await click(button("1개월")); await click(button("저장"));
    assert.equal(saved[0].dateType, "BID_BEGIN");
    assert.ok(saved[0].dateFrom < saved[0].dateTo);
    await click(button("금액")); await click(button("기초금액"));
    await click(button("1억 원 ~ 5억 원")); await click(button("저장"));
    assert.equal(saved[1].amountType, "BASE_PRICE");
    assert.equal(saved[1].amountMax, 499_999_999);
  } finally { await act(async () => root.unmount()); }
});

function props() {
  return {
    canImportCompany: false,
    disabled: false,
    filter: {
      bidTypes: [],
      regionCodes: [],
      industryCodes: [],
      contractMethods: [],
      dateType: null,
      dateFrom: null,
      dateTo: null,
      amountType: null,
      amountMin: null,
      amountMax: null,
      regionOnly: false,
      jointContract: "ALL",
    },
    onImportCompany: async () => undefined,
    onResetAll: async () => undefined,
    onSave: async () => true,
    persistsPersonalFilter: true,
    regions: [],
    view: "ALL",
  };
}

function resetDom() {
  document.body.innerHTML = "<div id='root'></div>";
}

function optionalButton(text) {
  return [...document.querySelectorAll("button")]
    .find((candidate) => candidate.textContent.replace("⌄", "").trim() === text);
}

function button(text) {
  const result = optionalButton(text);
  assert.ok(result, `button '${text}' must exist`);
  return result;
}

async function click(target) {
  await act(async () => {
    target.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await Promise.resolve();
  });
}

test("industry category selection fetches actual category options even without a keyword", async () => {
  resetDom();
  const calls = [];
  const root = createRoot(document.getElementById("root"));
  try {
    await act(async () => root.render(React.createElement(BidFilterToolbar, { ...props(), industrySearch: async (...args) => { calls.push(args); return [{ code: "001", name: "실제 업종" }]; } })));
    await click(button("업종"));
    const select = document.querySelector('[aria-label="업종 대분류"]');
    assert.match(select.textContent, /건설/);
    await act(async () => { select.value = "BUILD"; select.dispatchEvent(new dom.window.Event("change", { bubbles: true })); });
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 300)); });
    assert.equal(calls.at(-1)[0], ""); assert.equal(calls.at(-1)[2], "BUILD");
    assert.match(document.body.textContent, /실제 업종/);
  } finally { await act(async () => root.unmount()); }
});

test("saved industry names and short date labels retain the original codes and ISO dates when saving", async () => {
  resetDom();
  let saved;
  const calls = [];
  const filter = { ...props().filter, industryCodes: ["4991"], dateType: "BID_BEGIN", dateFrom: "2026-01-01", dateTo: "2026-02-01", amountType: "BASE_PRICE", amountMax: 100_000_000 };
  const root = createRoot(document.getElementById("root"));
  try {
    await act(async () => root.render(React.createElement(BidFilterToolbar, {
      ...props(), filter,
      industrySearch: async (query) => { calls.push(query); return [{ code: "4991", name: "금속창호 · 지붕건축물 조립" }]; },
      onSave: async draft => { saved = draft; return true; },
    })));
    assert.deepEqual(calls, [""], "resolve codes using the supported unfiltered metadata request");
    assert.ok(button("금속창호 · 지붕건축물 조립"));
    assert.ok(button("기초금액 1억 원 이하"));
    await click(button("입찰개시일 · 26.01.01 ~ 26.02.01"));
    assert.deepEqual([...document.querySelectorAll('input[type="date"]')].map(input => input.value), ["2026-01-01", "2026-02-01"]);
    await click(button("입찰마감"));
    await click(button("저장"));
    assert.deepEqual(saved, { ...filter, dateType: "BID_CLOSE" });
  } finally { await act(async () => root.unmount()); }
});

test("unavailable industry metadata keeps the selected code and exact inclusive amount bound", async () => {
  resetDom();
  const root = createRoot(document.getElementById("root"));
  try {
    await act(async () => root.render(React.createElement(BidFilterToolbar, {
      ...props(), filter: { ...props().filter, industryCodes: ["4991"], amountType: "BASE_PRICE", amountMin: 0, amountMax: 99_999_999 },
      industrySearch: async () => { throw Error("metadata unavailable"); },
    })));
    assert.ok(button("업종 4991"));
    assert.ok(button("기초금액 99,999,999원 이하"));
    assert.equal(optionalButton("기초금액 1억 원 이하"), undefined);
  } finally { await act(async () => root.unmount()); }
});

for (const [label, month] of [["이전 달", 3], ["다음 달", 7]]) {
  test(`달력에서 ${label} 버튼을 연속 실행해도 날짜를 선택하거나 닫지 않는다`, async t => {
    resetDom();
    const root = createRoot(document.getElementById("root"));
    t.after(() => act(async () => root.unmount()));
    await act(async () => root.render(React.createElement(BidFilterToolbar, props())));
    await click(button("기간"));
    await typeDate("기간 시작일", "2026-05-14");
    const start = dateControl("기간 시작일");
    await dateKey(start, "ArrowDown", true);
    const control = dateControl(label);
    control.focus();
    // JSDOM은 Enter의 기본 클릭을 실행하지 않으므로 초점을 받은 요소를 매번 누른다.
    await click(document.activeElement);
    await click(document.activeElement);
    assert.equal(start.value, "2026-05-14");
    assert.equal(document.activeElement, control);
    assert.equal(dateControl("기간 시작일 달력").querySelector("[aria-live]").textContent, `2026년 ${month}월`);
    await dateKey(control, "Escape");
    assert.equal(document.activeElement, start);
  });
}

test("열린 달력은 화면 양 끝을 보정하고 높이가 부족하면 초점이 있는 항목을 보여 준다", async t => {
  resetDom();
  function replace(target, key, value) {
    const original = Object.getOwnPropertyDescriptor(target, key);
    Object.defineProperty(target, key, { configurable: true, writable: true, value });
    t.after(() => {
      if (original) Object.defineProperty(target, key, original);
      else delete target[key];
    });
  }
  const viewport = document.documentElement;
  let frame, scrolled;
  replace(viewport, "clientWidth", 320);
  replace(viewport, "clientHeight", 568);
  replace(window, "requestAnimationFrame", callback => { frame = callback; return 1; });
  replace(window, "cancelAnimationFrame", () => { frame = undefined; });
  replace(HTMLElement.prototype, "scrollIntoView", function () { scrolled = this.getAttribute("aria-label"); });
  const root = createRoot(document.getElementById("root"));
  try {
    await act(async () => root.render(React.createElement(BidFilterToolbar, props())));
    await click(button("기간"));
    await typeDate("기간 시작일", "2026-05-31");
    await click(dateControl("기간 시작일"));
    const calendar = dateControl("기간 시작일 달력");
    assert.equal(calendar.style.maxWidth, "304px");
    assert.equal(scrolled, "기간 시작일 달력");
    replace(calendar, "offsetLeft", 10);
    function resize(left, width, height) {
      viewport.clientWidth = width;
      viewport.clientHeight = height;
      calendar.getBoundingClientRect = () => ({ left, right: left + Math.min(320, width - 16), height: 388 });
      scrolled = undefined;
      window.dispatchEvent(new window.Event("resize"));
      frame();
    }
    resize(20, 320, 388);
    assert.equal(calendar.style.left, "-2px");
    assert.equal(calendar.style.right, "auto");
    assert.equal(scrolled, "기간 시작일 달력");
    resize(-10, 320, 320);
    assert.equal(calendar.style.left, "28px");
    assert.equal(scrolled, "2026년 5월 31일");
    const next = dateControl("다음 달");
    next.focus();
    resize(200, 768, 320);
    assert.equal(calendar.style.left, "");
    assert.equal(calendar.style.right, "");
    assert.equal(calendar.style.maxWidth, "752px");
    assert.equal(scrolled, "다음 달");
    window.dispatchEvent(new window.Event("resize"));
    assert.equal(typeof frame, "function");
    await dateKey(next, "Escape");
    assert.equal(frame, undefined);
    window.dispatchEvent(new window.Event("resize"));
    assert.equal(frame, undefined);
  } finally { await act(async () => root.unmount()); }
});
