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
    export function DownArrowIcon() { return React.createElement("span", null, "⌄"); }
    export function CheckIcon() { return null; }
    export function CloseIcon() { return null; }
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
    assert.match(button("저장").className, /font-semibold/);
    await click(button("저장"));
    assert.deepEqual(calls, [[null, 99_999_999]]);
  } finally { await act(async () => root.unmount()); }
});

async function editAmount(label, value) {
  await act(async () => {
    const field = document.querySelector(`[aria-label="${label}"]`);
    Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, "value").set.call(field, value);
    field.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
  });
}

for (const [view, field, label, bound] of [
  ["ALL", "amountMax", "최대 금액", "이하"],
  ["CLOSING_SOON", "amountMin", "최소 금액", "이상"],
]) {
  test(`${view}에서 마지막 ${label}을 지워 저장하면 금액 종류도 해제된다`, async () => {
    resetDom();
    const root = createRoot(document.getElementById("root"));
    const initial = { ...props().filter, bidTypes: ["CONSTRUCTION"] };
    let filter = { ...initial, amountType: "BASE_PRICE", [field]: 100_000_000 };
    const render = () => act(async () => root.render(React.createElement(BidFilterToolbar, {
      ...props(), view, filter, onSave: async draft => { filter = draft; return true; },
    })));
    const title = `기초금액 1억 원 ${bound}`;
    try {
      await render();
      await click(button(title));
      await editAmount(label, "");
      await click(button(title));
      await click(button(title));
      assert.equal(document.querySelector(`[aria-label="${label}"]`).value, "100,000,000");
      await editAmount(label, "");
      assert.equal(button("저장").disabled, false);
      await click(button("저장"));
      assert.deepEqual(filter, initial);
      await render();
      assert.ok(!optionalButton("필터 초기화"));
      await click(button("금액"));
      assert.match(document.body.textContent, /금액 제한 없음/);
      assert.equal(button("초기화").disabled, true);
      assert.equal(button("저장").disabled, true);
    } finally { await act(async () => root.unmount()); }
  });
}

test("금액 종류만 선택하면 조건이 바뀌지 않고 이후 상한 0원은 선택한 종류로 저장한다", async () => {
  resetDom();
  const root = createRoot(document.getElementById("root"));
  const filter = { ...props().filter, contractMethods: ["GENERAL", "NEGOTIATED"] };
  const saved = [];
  try {
    await act(async () => root.render(React.createElement(BidFilterToolbar, {
      ...props(), filter, onSave: async draft => { saved.push(draft); return true; },
    })));
    await click(button("금액"));
    await click(button("기초금액"));
    assert.equal(button("저장").disabled, true);
    assert.equal(button("초기화").disabled, true);
    await editAmount("최대 금액", "100");
    await editAmount("최대 금액", "");
    assert.equal(button("저장").disabled, true);
    await editAmount("최대 금액", "0");
    await click(button("저장"));
    assert.deepEqual(saved, [{ ...filter, amountType: "BASE_PRICE", amountMax: 0 }]);
  } finally { await act(async () => root.unmount()); }
});

test("금액 범위 없이 종류만 저장돼 있어도 적용된 금액 조건으로 표시하지 않는다", async () => {
  resetDom();
  const root = createRoot(document.getElementById("root"));
  try {
    await act(async () => root.render(React.createElement(BidFilterToolbar, {
      ...props(), filter: { ...props().filter, amountType: "BASE_PRICE" },
    })));
    assert.ok(!optionalButton("필터 초기화"));
    await click(button("금액"));
    assert.equal(button("초기화").disabled, true);
    assert.equal(button("저장").disabled, true);
  } finally { await act(async () => root.unmount()); }
});

test("낙찰금액의 초기 표시, 명시한 0원 상한, 지우기와 초기화를 구분한다", async () => {
  resetDom();
  const root = createRoot(document.getElementById("root"));
  const saved = [];
  const render = resultAmountMax => act(async () => root.render(React.createElement(BidFilterToolbar, {
    ...props(), view: "RESULT", resultAmountMax,
    onSaveResultAmount: async (min, max) => { saved.push([min, max]); return true; },
  })));
  const editMax = value => editAmount("최대 금액", value);
  try {
    await render();
    await click(button("낙찰금액"));
    assert.match(document.body.textContent, /0원~0원/);
    await editMax("0");
    assert.equal(button("저장").disabled, false);
    assert.match(document.body.textContent, /0원~0원/);
    await editMax("");
    assert.match(document.body.textContent, /금액 제한 없음/);
    await editMax("0");
    await click(button("저장"));
    await render(0);
    await click(button("낙찰금액 0원 이하"));
    await click(button("초기화"));
    assert.match(document.body.textContent, /금액 제한 없음/);
    await click(button("저장"));
    assert.deepEqual(saved, [[null, 0], [null, null]]);
    await render();
    await click(button("낙찰금액"));
    assert.match(document.body.textContent, /금액 제한 없음/);
    await editMax("0");
    await click(button("낙찰금액"));
    await click(button("낙찰금액"));
    assert.match(document.body.textContent, /금액 제한 없음/);
    await click(button("낙찰금액"));
    await render(0);
    await click(button("낙찰금액 0원 이하"));
    assert.match(document.body.textContent, /0원~0원/);
    assert.doesNotMatch(document.body.textContent, /금액 제한 없음/);
  } finally { await act(async () => root.unmount()); }
});

test("일반 금액을 초기화해 저장하면 마감에서도 제한이 없고 별도 낙찰금액은 최초 표시를 유지한다", async () => {
  resetDom();
  const root = createRoot(document.getElementById("root"));
  let filter = { ...props().filter, amountType: "BASE_PRICE", amountMax: 100_000_000 };
  const render = view => act(async () => root.render(React.createElement(BidFilterToolbar, {
    ...props(), view, filter, onSave: async draft => { filter = draft; return true; },
  })));
  try {
    await render("ALL");
    await click(button("기초금액 1억 원 이하"));
    await click(button("초기화"));
    await click(button("저장"));
    assert.equal(filter.amountMax, null);
    await render("CLOSING_SOON");
    await click(button("금액"));
    assert.match(document.body.textContent, /금액 제한 없음/);
    await click(button("금액"));
    await render("RESULT");
    await click(button("낙찰금액"));
    assert.match(document.body.textContent, /0원~0원/);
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
    assert.equal(button("저장").title, "현재 주소에만 조건을 반영합니다.");
    await click(button("저장"));
    assert.equal(saves, 0);
    assert.match(document.querySelector('[role="alert"]').textContent, /최소 금액은 최대 금액보다/);
    assert.ok(button("저장"));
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
    assert.equal(button("저장").title, "개인 필터에 저장합니다.");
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

for (const [view, title] of [["ALL", "기간"], ["RESULT", "개찰일"]]) {
  test(`${title} 팝업은 선택한 기간만 테두리 없이 강조하고 날짜와 제목은 진한 회색으로 표시한다`, async () => {
    resetDom();
    const root = createRoot(document.getElementById("root"));
    try {
      await act(async () => root.render(React.createElement(BidFilterToolbar, { ...props(), view })));
      await click(button(title));
      assert.equal(button("저장").disabled, true);
      assert.match(button("저장").className, /font-semibold/);
      if (view === "ALL") {
        await click(button("참가마감"));
        assert.match(button("참가마감").className, /text-grayscale-700/);
        assert.match(button("참가마감").className, /shadow-\[0_0_20px_#00000014\]/);
        assert.match(button("입찰개시일").className, /text-grayscale-600/);
      }
      await click(button("1개월"));
      assert.equal(button("저장").disabled, false);
      assert.match(button("저장").className, view === "RESULT" ? /font-medium/ : /font-semibold/);
      const selected = button("1개월");
      assert.match(selected.className, /border-transparent/);
      assert.match(selected.className, /bg-primary-100/);
      assert.match(selected.className, /text-primary-400/);
      assert.match(button("3개월").className, /border-grayscale-200/);
      assert.match(button("3개월").className, /bg-white/);
      for (const label of ["기간 시작일", "기간 종료일"]) {
        const input = document.querySelector(`[aria-label="${label}"]`);
        assert.ok(input.closest(".text-grayscale-700"));
      }
      const heading = document.querySelector("h2");
      assert.equal(heading.textContent, title);
      assert.match(heading.className, /translate-y-px/);
      assert.match(heading.className, /font-bold/);
      assert.match(heading.className, /text-grayscale-700/);
      assert.ok(heading.closest('[class~="shadow-[0_0_24px_#f1f3f5]"]'));
    } finally { await act(async () => root.unmount()); }
  });
}

test("date and amount presets save the displayed default or explicitly selected basis", async () => {
  resetDom();
  const saved = [];
  const root = createRoot(document.getElementById("root"));
  try {
    await act(async () => root.render(React.createElement(BidFilterToolbar, {
      ...props(), onSave: async draft => { saved.push(draft); return true; },
    })));
    await click(button("기간")); await click(button("1개월"));
    assert.equal(button("1개월").getAttribute("aria-pressed"), "true");
    const endDate = document.querySelector('[aria-label="기간 종료일"]');
    await act(async () => {
      Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, "value").set.call(endDate, "2099-01-01");
      endDate.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
    });
    assert.equal(button("1개월").getAttribute("aria-pressed"), "false");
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
    assert.ok(document.querySelector('input[placeholder="업종 검색"]'));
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

test("업종명이 뒤늦게 표시돼 기간 버튼이 줄을 옮겨도 열린 날짜 창은 화면 안에 남는다", async t => {
  resetDom();
  const root = createRoot(document.getElementById("root"));
  const industries = Promise.withResolvers();
  let width = 390;
  t.mock.getter(dom.window.Element.prototype, "clientWidth", () => width);
  t.mock.getter(HTMLElement.prototype, "offsetWidth", () => Math.min(380, width - 16));
  try {
    await act(async () => root.render(React.createElement(BidFilterToolbar, {
      ...props(), filter: { ...props().filter, industryCodes: ["4991"] },
      industrySearch: () => industries.promise,
    })));
    const trigger = button("기간");
    const measure = t.mock.method(trigger.parentElement, "getBoundingClientRect", () => ({
      left: optionalButton("업종 4991") ? 251 : 134,
    }));
    await click(trigger);
    const panel = trigger.nextElementSibling;
    assert.equal(panel.style.maxWidth, "374px");
    assert.equal(panel.style.left, "-243px");

    await act(async () => industries.resolve([{ code: "4991", name: "금속창호ㆍ지붕건축물조립공사업" }]));
    assert.ok(button("금속창호ㆍ지붕건축물조립공사업"));
    assert.equal(panel.style.left, "-126px");
    width = 768;
    window.dispatchEvent(new window.Event("resize"));
    assert.equal(panel.style.maxWidth, "752px");
    assert.equal(panel.style.left, "0px");

    await click(trigger);
    const measured = measure.mock.callCount();
    window.dispatchEvent(new window.Event("resize"));
    assert.equal(measure.mock.callCount(), measured);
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

test("계약방법 전체·마감·개찰 시안 순서를 따르고 협상계약은 마감과 개찰에서만 저장한다", async () => {
  resetDom();
  const root = createRoot(document.getElementById("root"));
  const saved = [];
  try {
    for (const view of ["ALL", "CLOSING_SOON", "RESULT"]) {
      await act(async () => root.render(React.createElement(BidFilterToolbar, {
        ...props(), key: view, view,
        filter: { ...props().filter, regionCodes: ["11"] },
        onSave: async (draft) => { saved.push(draft); return true; },
      })));
      await click(button("계약방법"));
      const expected = ["전체", "일반경쟁", "제한경쟁", "수의계약", "지명경쟁"];
      if (view !== "ALL") expected.push("협상계약");
      const options = [...button("일반경쟁").parentElement.querySelectorAll("button")].map(el => el.textContent);
      assert.deepEqual(options, expected);
      if (view !== "ALL") {
        await click(button("협상계약"));
        await click(button("저장"));
        assert.deepEqual(saved.at(-1).contractMethods, ["NEGOTIATED"]);
        assert.deepEqual(saved.at(-1).regionCodes, ["11"]);
      }
    }
  } finally { await act(async () => root.unmount()); }
});

test("마감 탭에서 계약방법만 저장하면 금액 범위 없이 저장한 기초금액 기준을 유지한다", async () => {
  resetDom();
  const root = createRoot(document.getElementById("root"));
  const initial = { ...props().filter, amountType: "BASE_PRICE" };
  let filter = initial;
  const render = () => act(async () => root.render(React.createElement(BidFilterToolbar, {
    ...props(), view: "CLOSING_SOON", filter, onSave: async draft => { filter = draft; return true; },
  })));
  try {
    await render();
    await click(button("계약방법"));
    assert.equal(button("저장").disabled, true);
    await click(button("협상계약"));
    await click(button("저장"));
    assert.deepEqual(filter, { ...initial, contractMethods: ["NEGOTIATED"] });
    await render();
    await click(button("금액"));
    await editAmount("최대 금액", "0");
    await click(button("저장"));
    assert.deepEqual(filter, { ...initial, contractMethods: ["NEGOTIATED"], amountMax: 0 });
  } finally { await act(async () => root.unmount()); }
});

test("전체 탭에서 일반경쟁을 선택했다 되돌리면 숨겨진 협상계약이 남고 저장할 수 없다", async () => {
  resetDom();
  const root = createRoot(document.getElementById("root"));
  const saved = [];
  try {
    await act(async () => root.render(React.createElement(BidFilterToolbar, {
      ...props(), filter: { ...props().filter, contractMethods: ["NEGOTIATED"] },
      onSave: async draft => { saved.push(draft.contractMethods); return true; },
    })));
    await click(button("계약방법"));
    assert.equal(optionalButton("협상계약"), undefined);
    assert.equal(button("초기화").disabled, true);
    await click(button("일반경쟁"));
    assert.equal(button("저장").disabled, false);
    await click(button("일반경쟁"));
    assert.equal(button("저장").disabled, true);
    await click(button("저장"));
    assert.deepEqual(saved, []);
    await click(button("제한경쟁"));
    await click(button("저장"));
    assert.deepEqual(saved, [["NEGOTIATED", "LIMITED"]]);
  } finally { await act(async () => root.unmount()); }
});

test("전체 탭에서 계약방법을 추가하거나 해제해도 보이지 않는 협상계약은 유지한다", async () => {
  resetDom();
  const root = createRoot(document.getElementById("root"));
  const saved = [];
  try {
    await act(async () => root.render(React.createElement(BidFilterToolbar, {
      ...props(), filter: { ...props().filter, contractMethods: ["GENERAL", "NEGOTIATED"] },
      onSave: async draft => { saved.push(draft.contractMethods); return true; },
    })));
    for (const action of ["제한경쟁", "일반경쟁", "전체", "초기화"]) {
      await click(button("계약방법 · 일반경쟁"));
      await click(button(action));
      await click(button("저장"));
      assert.deepEqual(saved.at(-1), action === "제한경쟁" ? ["GENERAL", "NEGOTIATED", "LIMITED"] : ["NEGOTIATED"]);
    }
    assert.equal(saved.length, 4);
    await click(button("계약방법 · 일반경쟁"));
    await click(button("일반경쟁"));
    await click(button("일반경쟁"));
    assert.equal(button("저장").disabled, true);
  } finally { await act(async () => root.unmount()); }
});

test("개찰의 낙찰금액은 로그인 상태에서도 현재 주소에만 저장한다", async () => {
  resetDom();
  const root = createRoot(document.getElementById("root"));
  const amounts = [];
  try {
    await act(async () => root.render(React.createElement(BidFilterToolbar, {
      ...props(), view: "RESULT",
      onSave: async () => { assert.fail("개인 조건 저장은 호출하지 않는다"); },
      onSaveResultAmount: async (min, max) => { amounts.push([min, max]); return true; },
    })));
    await click(button("낙찰금액"));
    assert.equal(button("저장").disabled, true);
    assert.equal(button("저장").title, "현재 주소에만 조건을 반영합니다.");
    assert.equal(document.querySelector('[aria-label="최소 금액"]').placeholder, "최소");
    assert.equal(document.querySelector('[aria-label="최대 금액"]').placeholder, "최대");
    await click(button("~ 1억 원 미만"));
    await click(button("저장"));
    assert.deepEqual(amounts, [[null, 99_999_999]]);
    assert.equal(optionalButton("저장"), undefined);
  } finally { await act(async () => root.unmount()); }
});

const regions = [
  { code: "11", name: "서울특별시", fullName: "서울특별시", parentCode: null, depth: 1 },
  { code: "11110", name: "종로구", fullName: "서울특별시 종로구", parentCode: "11", depth: 2 },
  { code: "26", name: "부산광역시", fullName: "부산광역시", parentCode: null, depth: 1 },
];

test("시도만 고르면 저장할 수 없고 시군구 전체를 고른 뒤 공동도급과 지역 업체를 선택한다", async () => {
  resetDom();
  const root = createRoot(document.getElementById("root"));
  const saved = [];
  try {
    await act(async () => root.render(React.createElement(BidFilterToolbar, {
      ...props(), regions, onSave: async value => { saved.push(value); return true; },
    })));
    await click(button("지역"));
    const local = document.querySelector('input[type="checkbox"]');
    assert.equal(local.disabled, true);
    await click(button("서울특별시"));
    assert.equal(local.disabled, false);
    assert.equal(button("저장").disabled, true);
    assert.equal(button("초기화").disabled, true);
    await click(button("지역"));
    await click(button("지역"));
    assert.equal(document.querySelector('input[type="checkbox"]').disabled, true);
    await click(button("서울특별시"));
    const [district, joint] = [...document.querySelectorAll("button")].filter(el => el.textContent === "전체");
    await click(district);
    assert.equal(button("저장").disabled, false);
    assert.equal(joint.getAttribute("aria-pressed"), "false");
    assert.ok(document.querySelector('[aria-label="서울특별시 전체 삭제"]'));
    await click(document.querySelector('input[type="checkbox"]'));
    await click(joint);
    assert.equal(joint.getAttribute("aria-pressed"), "true");
    assert.match(document.body.textContent, /서울특별시 전체 ∙ 전체 ∙ 관내/);
    await click(button("저장"));
    assert.deepEqual(saved, [{ ...props().filter, regionCodes: ["11"], regionOnly: true }]);
  } finally { await act(async () => root.unmount()); }
});

test("기존 복수 지역에서 선택한 곳만 지우고 마지막 지역을 빼면 관내 조건도 해제한다", async () => {
  resetDom();
  const root = createRoot(document.getElementById("root"));
  let filter = { ...props().filter, regionCodes: ["11110", "26"], regionOnly: true, jointContract: "REQUIRED" };
  const render = () => act(async () => root.render(React.createElement(BidFilterToolbar, {
    ...props(), filter, regions, onSave: async value => { filter = value; return true; },
  })));
  try {
    await render();
    await click(button("서울특별시 종로구 외 1개"));
    await click(document.querySelector('[aria-label="부산광역시 전체 삭제"]'));
    await click(button("저장"));
    assert.deepEqual(filter.regionCodes, ["11110"]);
    assert.equal(filter.regionOnly, true);
    await render();
    await click(button("서울특별시 종로구"));
    await click(document.querySelector('[aria-label="서울특별시 종로구 삭제"]'));
    await click(button("저장"));
    assert.deepEqual(filter, { ...props().filter, jointContract: "REQUIRED" });
  } finally { await act(async () => root.unmount()); }
});

test("계약방법의 삭제 버튼으로 한 건만 지워도 다른 계약과 숨겨진 협상계약은 유지한다", async () => {
  resetDom();
  const root = createRoot(document.getElementById("root"));
  let filter = { ...props().filter, contractMethods: ["NEGOTIATED"] };
  try {
    await act(async () => root.render(React.createElement(BidFilterToolbar, {
      ...props(), filter, onSave: async value => { filter = value; return true; },
    })));
    await click(button("계약방법"));
    await click(button("일반경쟁"));
    await click(button("제한경쟁"));
    await click(document.querySelector('[aria-label="일반경쟁 삭제"]'));
    await click(button("저장"));
    assert.deepEqual(filter.contractMethods, ["NEGOTIATED", "LIMITED"]);
  } finally { await act(async () => root.unmount()); }
});

test("금액 구간은 억 단위로 표시하고 직접 입력을 시작하면 기존 상한까지 정확히 보여 준다", async () => {
  resetDom();
  const root = createRoot(document.getElementById("root"));
  const saved = [];
  try {
    await act(async () => root.render(React.createElement(BidFilterToolbar, {
      ...props(), onSave: async value => { saved.push(value); return true; },
    })));
    await click(button("금액"));
    await click(button("~ 1억 원 미만"));
    assert.match(document.body.textContent, /0원~1억 원/);
    assert.equal(document.querySelector('[aria-label="최대 금액"]').value, "");
    await click(button("10억원 ~ 50억  원"));
    assert.match(document.body.textContent, /10억 원~50억 원/);
    assert.equal(document.querySelector('[aria-label="최소 금액"]').value, "");
    await click(button("저장"));
    assert.equal(saved[0].amountMin, 1_000_000_000);
    assert.equal(saved[0].amountMax, 4_999_999_999);
    await click(button("금액"));
    await click(button("~ 1억 원 미만"));
    await editAmount("최소 금액", "3000");
    assert.equal(document.querySelector('[aria-label="최대 금액"]').value, "99,999,999");
    await click(button("저장"));
    assert.equal(saved[1].amountMin, 3000);
    assert.equal(saved[1].amountMax, 99_999_999);
  } finally { await act(async () => root.unmount()); }
});

test("맞춤 입찰공고에서는 원래 보기를 함께 선택한 것으로 표시하지 않는다", async () => {
  resetDom();
  const root = createRoot(document.getElementById("root"));
  const { BidViewSelector } = await vite.ssrLoadModule("/src/components/bids/bid-view-selector.tsx");
  const selected = [];
  try {
    await act(async () => root.render(React.createElement(BidViewSelector, {
      matched: true, value: "ALL", onValueChange: value => selected.push(value), onMatchedSelect: () => {},
    })));
    await click(button("나를 위한 맞춤 입찰공고"));
    const current = [...document.querySelectorAll('[aria-current="true"]')];
    assert.deepEqual(current.map(el => el.textContent), ["나를 위한 맞춤 입찰공고"]);
    await click(button("곧 마감되는 입찰공고"));
    assert.deepEqual(selected, ["CLOSING_SOON"]);
  } finally { await act(async () => root.unmount()); }
});

async function moveAmountThumb(thumb, direction) {
  await act(async () => {
    if (direction === "left") thumb.stepDown();
    else thumb.stepUp();
    thumb.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
  });
}

test("10억 원에서 최소 금액 손잡이를 한 칸 움직이면 왼쪽은 200만 원, 오른쪽은 500만 원 차이로 저장한다", async () => {
  resetDom();
  const root = createRoot(document.getElementById("root"));
  const saved = [];
  try {
    await act(async () => root.render(React.createElement(BidFilterToolbar, {
      ...props(), onSave: async value => { saved.push([value.amountMin, value.amountMax]); return true; },
    })));
    for (const direction of ["left", "right"]) {
      await click(button("금액"));
      await click(button("10억원 ~ 50억  원"));
      await moveAmountThumb(document.querySelector('[aria-label="최소 금액 범위"]'), direction);
      await click(button("저장"));
    }
    assert.deepEqual(saved, [[998_000_000, 4_999_999_999], [1_005_000_000, 4_999_999_999]]);
  } finally { await act(async () => root.unmount()); }
});

test("1억 원 미만에서 최대 금액을 왼쪽으로 끌면 줄어들고 오른쪽 끝에서 범위만 확장하면 원래 상한을 저장한다", async () => {
  resetDom();
  const root = createRoot(document.getElementById("root"));
  const saved = [];
  const openRange = async () => {
    await click(button("금액"));
    await click(button("~ 1억 원 미만"));
    const thumb = document.querySelector('[aria-label="최대 금액 범위"]');
    await act(async () => {
      thumb.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
      thumb.focus();
    });
    return thumb;
  };
  const release = thumb => act(async () => {
    thumb.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
  });
  try {
    await act(async () => root.render(React.createElement(BidFilterToolbar, {
      ...props(), onSave: async value => { saved.push(value.amountMax); return true; },
    })));
    const dragged = await openRange();
    await moveAmountThumb(dragged, "left");
    await release(dragged);
    assert.equal(document.querySelector('[aria-label="최대 금액"]').value, "98,000,000");
    await click(button("저장"));

    const end = await openRange();
    await release(end);
    assert.ok(end.valueAsNumber < Number(end.max));
    assert.equal(document.querySelector('[aria-label="최대 금액"]').value, "99,999,999");
    await click(button("저장"));

    const expanded = await openRange();
    await release(expanded);
    await moveAmountThumb(expanded, "right");
    await click(button("저장"));
    assert.deepEqual(saved, [98_000_000, 99_999_999, 110_000_000]);
  } finally { await act(async () => root.unmount()); }
});
