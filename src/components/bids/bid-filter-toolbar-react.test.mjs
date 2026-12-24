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
    export function CloseIcon() { return null; }
    export function InfoIcon() { return null; }
    export function ResetIcon() { return null; }
    export function SearchIcon() { return null; }
  `,
  "next/image": 'export default function Image(){return null;}',
  "@/components/ui/select": `
    import React from "react";
    export function Select({ placeholder, options = [], onValueChange }) {
      return React.createElement("div", null, placeholder, options.map(option => React.createElement("button", { key: option.value, type: "button", onClick: () => onValueChange?.(option.value) }, option.label)));
    }
  `,
  "@/components/ui/figma-image": 'import React from "react";export default function Image(props){return React.createElement("img",props);}',
  "@/data/bids/browser-reader": `
    export async function searchBidIndustries() { return []; }
    export let categoryRequests = 0;
    export const categoryModes = {};
    export async function loadBidIndustryCategories() {
      categoryRequests++;
      return [
        ["GENERAL_CONSTRUCTION", "종합건설", 1],
        ["SPECIALTY_CONSTRUCTION", "전문건설", 11],
        ["ELECTRIC_COMM_FIRE", "전기/통신/소방", 3, categoryModes.ELECTRIC_COMM_FIRE],
        ["MECHANICAL_FACILITY", "기계/설비/가스/승강기", 1],
        ["ENVIRONMENT_WASTE", "환경/폐기물", 3],
        ["FOREST_LANDSCAPE_HERITAGE", "산림/조경/문화재", 2],
        ["MANUFACTURING_SUPPLY", "제조/물품/자재", 1, "SEARCH_ONLY"],
      ].map(([code, name, industryCount, displayMode = "VISIBLE"], index) =>
        ({ code, name, displayMode, industryCount, sortOrder: index + 1 }));
    }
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

test("공고 유형 안에서 포커스를 옮기면 선택이 유지되고 검색칸으로 나가면 저장 없이 닫힌다", async t => {
  resetDom();
  const root = createRoot(document.getElementById("root"));
  const search = document.createElement("input");
  document.body.append(search);
  t.after(async () => { search.remove(); await act(async () => root.unmount()); });
  const initial = props();
  const saves = [];
  await act(async () => root.render(React.createElement(BidFilterToolbar, {
    ...initial,
    filter: { ...initial.filter, bidTypes: ["CONSTRUCTION"] },
    onSave: async draft => { saves.push(draft); return true; },
  })));
  const trigger = button("공사");
  await click(trigger);
  const service = button("용역");
  await act(async () => service.focus());
  await click(service);
  assert.equal(service.getAttribute("aria-pressed"), "true");
  assert.equal(trigger.getAttribute("aria-expanded"), "true");
  await act(async () => search.focus());
  assert.equal(document.activeElement, search);
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
  assert.equal(optionalButton("용역"), undefined);
  assert.deepEqual(saves, []);
  await click(trigger);
  assert.equal(button("용역").getAttribute("aria-pressed"), "false");
  assert.equal(document.querySelector('[aria-pressed="true"]').textContent, "공사");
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
    await click(button("기초금액 200원 ~ 100원"));
    assert.equal(button("저장").title, "현재 주소에만 조건을 반영합니다.");
    await click(button("저장"));
    assert.equal(saves, 0);
    assert.match(document.querySelector('[role="alert"]').textContent, /최소 금액은 최대 금액보다/);
    assert.ok(button("저장"));
  } finally { await act(async () => root.unmount()); }
});

for (const action of ["검색칸으로 이동", "Escape"]) {
  test(`금액 오류 후 ${action} 시 저장 없이 필터가 닫히고 목록 안내가 다시 보인다`, async t => {
    resetDom();
    const root = createRoot(document.getElementById("root"));
    const search = document.createElement("input");
    document.body.append(search);
    t.after(async () => { search.remove(); await act(async () => root.unmount()); });
    let saves = 0;
    const pendingLabel = "공고 목록을 새 조건으로 불러오고 있어요.";
    await act(async () => root.render(React.createElement(BidFilterToolbar, {
      ...props(), pendingLabel, onSave: async () => { saves++; return true; },
    })));
    await click(button("금액"));
    await editAmount("최소 금액", "200");
    await editAmount("최대 금액", "100");
    const save = button("저장");
    await act(async () => save.focus());
    await click(save);
    assert.match(document.querySelector('[role="alert"]').textContent, /최소 금액은 최대 금액보다/);
    await act(async () => {
      if (action === "Escape") save.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      else search.focus();
    });
    assert.equal(optionalButton("저장"), undefined);
    assert.equal(saves, 0);
    assert.equal(document.querySelector('[role="alert"]')?.textContent, undefined);
    assert.equal(document.querySelector('[role="status"]').textContent, pendingLabel);
  });
}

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
    assert.equal(button("1개월").getAttribute("aria-pressed"), "true");
    await typeDate("기간 종료일", "2099-01-01");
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

const industryInput = () => document.querySelector('input[aria-label="업종 검색"]');
const industryOption = name => [...document.querySelectorAll('[role="option"]')].find(item => item.textContent === name);
const industryNames = () => [...document.querySelectorAll('[role="listbox"] [role="option"]')].map(item => item.textContent);
const waitForSearch = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 300)); });

async function enterIndustry(value) {
  await act(async () => {
    const input = industryInput();
    Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, "value").set.call(input, value);
    input.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
  });
}

async function industryPopup(t, industrySearch, onSave = async () => true) {
  resetDom();
  const root = createRoot(document.getElementById("root"));
  t.after(async () => { await act(async () => root.unmount()); });
  await act(async () => root.render(React.createElement(BidFilterToolbar, {
    ...props(), industrySearch, onSave,
  })));
  await click(button("업종"));
  assert.ok(industryInput());
}

async function pressIndustryKey(key) {
  await act(async () => {
    document.activeElement.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  });
}

test("전기·통신·소방 묶음이 검색 전용이면 세 분류는 숨기고 검색 결과는 보여 준다", async t => {
  const { categoryModes } = await vite.ssrLoadModule("@/data/bids/browser-reader");
  categoryModes.ELECTRIC_COMM_FIRE = "SEARCH_ONLY";
  t.after(() => { delete categoryModes.ELECTRIC_COMM_FIRE; });
  await industryPopup(t, async () => [{ code: "0037", name: "전기공사업", categoryCodes: ["ELECTRIC_COMM_FIRE"] }]);
  await act(async () => industryInput().focus());
  assert.deepEqual(industryNames(), ["전체", "종합", "전문", "문화재", "기타"]);
  await enterIndustry("전기");
  await waitForSearch();
  assert.deepEqual(industryNames(), ["전기공사업"]);
});

test("업종 메뉴는 여덟 분류를 보여 주고 묶여 온 업종은 해당 분류 안에서만 이름으로 나눈다", async t => {
  const items = [
    ["9607", "토목건축공사업", "GENERAL_CONSTRUCTION"],
    ["4991", "금속창호ㆍ지붕건축물조립공사업", "SPECIALTY_CONSTRUCTION"],
    ["9602", "전기", "ELECTRIC_COMM_FIRE"],
    ["1004", "정보통신공사업", "ELECTRIC_COMM_FIRE"],
    ["9603", "소방", "ELECTRIC_COMM_FIRE"],
    ["1006", "문화재수리업", "FOREST_LANDSCAPE_HERITAGE"],
    ["1007", "조경업", "FOREST_LANDSCAPE_HERITAGE"],
    ["1008", "전기설비점검업", "MECHANICAL_FACILITY"],
  ].map(([code, name, ...categoryCodes]) => ({ code, name, categoryCodes }));
  await industryPopup(t, async (_query, _signal, category) =>
    items.filter(item => !category || item.categoryCodes.includes(category)));
  await act(async () => industryInput().focus());
  assert.deepEqual(industryNames(), ["전체", "종합", "전문", "전기", "통신", "소방", "문화재", "기타"]);
  for (const [label, expected] of [
    ["전체", items.map(item => item.name)],
    ["종합", ["토목건축공사업"]],
    ["전문", ["금속창호ㆍ지붕건축물조립공사업"]],
    ["전기", ["전기"]],
    ["통신", ["정보통신공사업"]],
    ["소방", ["소방"]],
    ["문화재", ["문화재수리업"]],
    ["기타", ["조경업", "전기설비점검업"]],
  ]) {
    await click(industryOption(label));
    await waitForSearch();
    assert.deepEqual(industryNames(), expected, label);
    assert.equal(button("저장").disabled, true);
    await click(button(`${label} · 대분류 다시 선택`));
  }
});

test("직접 검색은 검색 전용 업종과 긴 이름도 응답 순서대로 표시하고 선택한 원래 코드만 저장한다", async t => {
  const short = "방사성동위원소 사용 업무대행자 ∙ 방사성동위원소 등";
  const long = short + " 및 방사성폐기물의 수거·처리 및 운반";
  const items = [
    { code: "9605", name: short, categoryCodes: ["ENVIRONMENT_WASTE"] },
    { code: "9601", name: long, categoryCodes: ["ENVIRONMENT_WASTE"] },
    { code: "0037", name: "전기제품제조업", categoryCodes: ["MANUFACTURING_SUPPLY"] },
  ];
  const calls = [];
  let saved;
  await industryPopup(t, async (query, _signal, category) => {
    calls.push([query, category]);
    return items.filter(item => item.name.includes(query));
  }, async filter => { saved = filter; return true; });
  await enterIndustry("방사성");
  await waitForSearch();
  assert.deepEqual(industryNames(), [short, long]);
  await click(industryOption(long));
  await enterIndustry("전기제품");
  await waitForSearch();
  assert.deepEqual(calls, [["방사성", undefined], ["전기제품", undefined]]);
  assert.deepEqual(industryNames(), ["전기제품제조업"]);
  await click(industryOption("전기제품제조업"));
  await click(button("저장"));
  assert.deepEqual(saved.industryCodes, ["9601", "0037"]);
});

test("검색어 지우기와 대분류 다시 선택 버튼에서 Escape를 눌러도 저장 전 업종을 유지한다", async t => {
  await industryPopup(t, async () => [{ code: "4991", name: "금속창호" }]);
  await enterIndustry("금속");
  await waitForSearch();
  await click(industryOption("금속창호"));
  await act(async () => industryInput().focus());
  await enterIndustry("창호");
  await act(async () => document.querySelector('[aria-label="검색어 지우기"]').focus());
  await pressIndustryKey("Escape");
  assert.equal(document.querySelector('[role="listbox"]'), null);
  assert.ok(document.querySelector('[aria-label="금속창호 삭제"]'));
  assert.equal(industryInput().value, "창호");
  await enterIndustry("");
  await click(industryOption("전문"));
  await act(async () => button("전문 · 대분류 다시 선택").focus());
  await pressIndustryKey("Escape");
  assert.equal(document.querySelector('[role="listbox"]'), null);
  assert.ok(document.querySelector('[aria-label="금속창호 삭제"]'));
  assert.ok(document.activeElement === industryInput());
  await pressIndustryKey("Escape");
  assert.equal(industryInput(), null);
});

test("대분류 다시 선택 후 방향키와 Enter로 전체 업종을 바로 고른다", async t => {
  await industryPopup(t, async () => []);
  await act(async () => industryInput().focus());
  await click(industryOption("전문"));
  const reset = button("전문 · 대분류 다시 선택");
  await act(async () => reset.focus());
  await click(reset);
  assert.ok(document.activeElement === industryInput());
  await pressIndustryKey("ArrowDown");
  await pressIndustryKey("Enter");
  assert.ok(button("전체 · 대분류 다시 선택"));
});

test("업종 검색 재시도 후 입력란에서 방향키와 Enter로 결과를 고른다", async t => {
  let failed = false;
  await industryPopup(t, async () => {
    if (!failed) { failed = true; throw new Error("조회 실패"); }
    return [{ code: "4991", name: "금속창호" }];
  });
  await act(async () => industryInput().focus());
  await enterIndustry("금속");
  await waitForSearch();
  const retry = button("다시 시도");
  await act(async () => retry.focus());
  await click(retry);
  await waitForSearch();
  assert.ok(document.activeElement === industryInput());
  await pressIndustryKey("ArrowDown");
  await pressIndustryKey("Enter");
  assert.ok(document.querySelector('[aria-label="금속창호 삭제"]'));
});

test("대분류만 골라도 해당 업종을 조회하고 창을 다시 열면 분류 선택이 초기화된다", async t => {
  const calls = [];
  await industryPopup(t, async (query, _signal, category) => {
    calls.push([query, category]);
    return [{ code: "001", name: "실제 업종", categoryCodes: ["SPECIALTY_CONSTRUCTION"] }];
  });
  await act(async () => industryInput().focus());
  assert.ok(industryOption("전문"));
  await click(industryOption("전문"));
  await waitForSearch();
  assert.deepEqual(calls.at(-1), ["", "SPECIALTY_CONSTRUCTION"]);
  assert.ok(industryOption("실제 업종"));
  assert.equal(button("저장").disabled, true);
  await click(button("업종"));
  await click(button("업종"));
  await enterIndustry("실제");
  await waitForSearch();
  assert.deepEqual(calls.at(-1), ["실제", undefined]);
});

test("검색어를 다 지워도 선택한 대분류의 업종을 조회하고 직접 분류를 다시 고를 수 있다", async t => {
  const calls = [];
  await industryPopup(t, async (query, _signal, category) => {
    calls.push([query, category]);
    return [
      { code: "4991", name: "금속창호", categoryCodes: ["SPECIALTY_CONSTRUCTION"] },
      { code: "4993", name: "조경", categoryCodes: ["SPECIALTY_CONSTRUCTION"] },
    ].filter(item => item.name.includes(query));
  });
  await act(async () => industryInput().focus());
  await click(industryOption("전문"));
  await enterIndustry("금");
  await waitForSearch();
  assert.deepEqual(calls.at(-1), ["금", "SPECIALTY_CONSTRUCTION"]);
  assert.equal(industryOption("조경"), undefined);
  await enterIndustry("");
  await waitForSearch();
  assert.deepEqual(calls.at(-1), ["", "SPECIALTY_CONSTRUCTION"]);
  assert.ok(industryOption("조경"));
  await click(button("전문 · 대분류 다시 선택"));
  assert.equal(industryOption("조경"), undefined);
  await click(industryOption("전문"));
  await waitForSearch();
  await click(industryOption("조경"));
  await act(async () => industryInput().focus());
  assert.ok(industryOption("전문"));
});

async function focusLongIndustry(t) {
  const name = "금속창호ㆍ지붕건축물조립공사업";
  const options = [{ code: "4991", name }, { code: "9602", name: "전기" }];
  await industryPopup(t, async query => options.filter(item => item.name.includes(query)));
  for (const item of options) {
    await enterIndustry(item.name);
    await waitForSearch();
    await click(industryOption(item.name));
  }
  const remove = document.querySelector(`[aria-label="${name} 삭제"]`);
  const chip = remove.parentElement;
  const list = chip.parentElement;
  const text = chip.querySelector("span");
  Object.defineProperties(text, { scrollWidth: { value: 216 }, clientWidth: { value: 140 } });
  list.parentElement.getBoundingClientRect = () => new dom.window.DOMRect(0, 0, 332, 136);
  chip.getBoundingClientRect = () => new dom.window.DOMRect(0, 108, 332, 28);
  await act(async () => remove.focus());
  const tooltip = () => document.querySelector('[role="tooltip"]')?.textContent;
  assert.equal(tooltip(), name);
  const other = document.querySelector('[aria-label="전기 삭제"]');
  return { name, chip, list, remove, other, tooltip };
}

test("긴 업종에 초점이 있으면 마우스가 떠나도 전체 이름이 보인다", async t => {
  const { name, chip, remove, tooltip } = await focusLongIndustry(t);
  await act(async () => chip.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: document.body })));
  assert.equal(tooltip(), name);
  await act(async () => remove.blur());
  assert.equal(tooltip(), undefined);
});

test("긴 업종에 초점을 둔 채 짧은 업종으로 마우스를 옮겨도 전체 이름이 보인다", async t => {
  const { name, chip, other, tooltip } = await focusLongIndustry(t);
  const shortChip = other.parentElement;
  await act(async () => chip.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: shortChip })));
  await act(async () => shortChip.dispatchEvent(new MouseEvent("mouseover", { bubbles: true })));
  assert.equal(tooltip(), name);
});

test("검색 결과가 열려 있을 때는 긴 업종을 가리켜도 말풍선이 목록을 가리지 않는다", async t => {
  const { name, chip, tooltip } = await focusLongIndustry(t);
  await act(async () => industryInput().focus());
  await enterIndustry("전기");
  await waitForSearch();
  assert.ok(industryOption("전기"));
  await act(async () => chip.dispatchEvent(new MouseEvent("mouseover", { bubbles: true })));
  assert.equal(tooltip(), undefined);
  await pressIndustryKey("Escape");
  assert.equal(tooltip(), name);
});

test("긴 업종을 삭제하면 스크롤과 검색 조건은 유지하고 삭제한 이름의 말풍선은 지운다", async t => {
  const { name, chip, list, remove, tooltip } = await focusLongIndustry(t);
  await act(async () => industryInput().focus());
  await click(industryOption("전문"));
  await enterIndustry("전기");
  await pressIndustryKey("Escape");
  list.scrollTop = 108;
  await act(async () => chip.dispatchEvent(new MouseEvent("mouseover", { bubbles: true })));
  assert.equal(tooltip(), name);
  await click(remove);
  assert.equal(tooltip(), undefined);
  assert.equal(industryInput().value, "전기");
  const remaining = document.querySelector('[aria-label="전기 삭제"]');
  assert.equal(remaining.parentElement.parentElement.scrollTop, 108);
  await act(async () => remaining.focus());
  assert.equal(tooltip(), undefined);
  await click(industryInput());
  assert.ok(button("전문 · 대분류 다시 선택"));
  await click(button("초기화"));
  assert.equal(industryInput().value, "");
  assert.equal(document.querySelector('[role="listbox"]'), null);
  await click(industryInput());
  assert.ok(industryOption("전문"));
});

test("긴 업종을 가리키는 동안 다른 업종에서 초점이 벗어나도 전체 이름이 보인다", async t => {
  const { name, chip, other, tooltip } = await focusLongIndustry(t);
  await act(async () => other.focus());
  await act(async () => chip.dispatchEvent(new MouseEvent("mouseover", { bubbles: true })));
  assert.equal(tooltip(), name);
  await act(async () => button("저장").focus());
  assert.equal(tooltip(), name);
  await act(async () => chip.dispatchEvent(new MouseEvent("mouseout", { bubbles: true })));
  assert.equal(tooltip(), undefined);
});

test("마우스로 긴 업종을 가리킨 채 초점이 있는 다른 업종을 삭제해도 전체 이름이 보인다", async t => {
  const { name, chip, other, tooltip } = await focusLongIndustry(t);
  await act(async () => other.focus());
  await act(async () => chip.dispatchEvent(new MouseEvent("mouseover", { bubbles: true })));
  assert.equal(tooltip(), name);
  await click(document.activeElement);
  assert.equal(document.querySelector('[aria-label="전기 삭제"]'), null);
  assert.equal(tooltip(), name);
  await act(async () => chip.dispatchEvent(new MouseEvent("mouseout", { bubbles: true })));
  assert.equal(tooltip(), undefined);
});

test("스크롤할 때 초점이 있는 긴 업종이 보이는 동안에만 전체 이름을 표시한다", async t => {
  const { name, chip, list, tooltip } = await focusLongIndustry(t);
  const scroll = () => act(async () => list.dispatchEvent(new dom.window.Event("scroll")));
  const tipStyle = () => document.querySelector('[role="tooltip"]').style;
  await scroll();
  assert.equal(tooltip(), name);
  assert.equal(tipStyle().bottom, "32px");
  assert.equal(tipStyle().top, "");
  for (const y of [-28, 136]) {
    chip.getBoundingClientRect = () => new dom.window.DOMRect(0, y, 332, 28);
    await scroll();
    assert.equal(tooltip(), undefined);
    chip.getBoundingClientRect = () => new dom.window.DOMRect(0, 0, 332, 28);
    await scroll();
    assert.equal(tooltip(), name);
    assert.equal(tipStyle().top, "32px");
    assert.equal(tipStyle().bottom, "");
  }
});

test("업종 선택은 검색어와 목록만 닫고 중복 없이 남은 업종의 코드만 저장한다", async t => {
  const reader = await vite.ssrLoadModule("@/data/bids/browser-reader");
  const beforeOpen = reader.categoryRequests;
  const saved = [];
  const options = [{ code: "4991", name: "금속창호" }, { code: "4993", name: "조경" }];
  await industryPopup(t, async query => options.filter(item => item.name.includes(query)),
    async filter => { saved.push(filter); return false; });
  for (const [index, name] of ["금속창호", "조경", "금속창호"].entries()) {
    await enterIndustry(name);
    await waitForSearch();
    if (index === 0) assert.equal(button("저장").disabled, true);
    await click(industryOption(name));
    assert.equal(industryInput().value, "");
    assert.equal(document.querySelector('[role="listbox"]'), null);
  }
  assert.equal(document.querySelectorAll('[aria-label="금속창호 삭제"]').length, 1);
  await click(document.querySelector('[aria-label="조경 삭제"]'));
  assert.equal(reader.categoryRequests - beforeOpen, 1, "업종을 추가하거나 삭제해도 대분류는 처음 열 때만 조회한다");
  await click(button("저장"));
  assert.deepEqual(saved, [{ ...props().filter, industryCodes: ["4991"] }]);
  assert.ok(document.querySelector('[aria-label="금속창호 삭제"]'));
  await click(button("초기화"));
  assert.equal(document.querySelector('[aria-label="금속창호 삭제"]'), null);
  assert.equal(button("저장").disabled, true);
});

test("검색어가 바뀌면 직전 결과를 고를 수 없고 늦게 끝난 검색은 새 결과를 바꾸지 않는다", async t => {
  let rejectPrevious;
  await industryPopup(t, query => {
    if (query === "소방") return new Promise((_, reject) => { rejectPrevious = reject; });
    return Promise.resolve([{ code: "4991", name: "금속창호" }, { code: "4993", name: "조경" }].filter(item => item.name.includes(query)));
  });
  await enterIndustry("금속");
  await waitForSearch();
  assert.ok(industryOption("금속창호"));
  await enterIndustry("소방");
  assert.equal(industryOption("금속창호"), undefined);
  await waitForSearch();
  await enterIndustry("조경");
  await waitForSearch();
  await act(async () => { rejectPrevious(new Error("늦은 오류")); });
  assert.ok(industryOption("조경"));
  assert.equal(optionalButton("다시 시도"), undefined);
  await act(async () => industryInput().dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
  assert.equal(document.querySelector('[role="listbox"]'), null);
  assert.ok(industryInput());
});

test("업종 조회 실패 후 다시 시도하고 검색 결과가 없으면 빈 상태를 알린다", async t => {
  let failed = false;
  await industryPopup(t, async query => {
    if (!failed && query) { failed = true; throw new Error("조회 실패"); }
    return [];
  });
  await enterIndustry("찾는 업종");
  await waitForSearch();
  await click(button("다시 시도"));
  await waitForSearch();
  assert.match(document.body.textContent, /검색 결과가 없어요/);
  assert.equal(button("저장").disabled, true);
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

test("금액 구간을 고르면 필터 버튼에 고른 구간 이름을 짧게 보여 준다", async () => {
  resetDom();
  const root = createRoot(document.getElementById("root"));
  const label = async (amountMin, amountMax, expected) => {
    await act(async () => root.render(React.createElement(BidFilterToolbar, {
      ...props(), filter: { ...props().filter, amountType: "ESTIMATED_PRICE", amountMin, amountMax },
    })));
    assert.ok(button(expected));
  };
  try {
    await label(null, 99_999_999, "추정가격 1억 원 미만");
    await label(100_000_000, 499_999_999, "추정가격 1억 원 ~ 5억 원 미만");
    await label(100_000_000, 500_000_000, "추정가격 1억 원 ~ 5억 원");
    await label(200_000_000, 299_999_999, "추정가격 2억 원 ~ 299,999,999원");
    await label(null, 199_999_999, "추정가격 199,999,999원 이하");
    await label(5_000_000_000, null, "추정가격 50억 원 이상");
    await label(null, 100_000_000, "추정가격 1억 원 이하");
    await label(12_345, 67_890, "추정가격 12,345원 ~ 67,890원");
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
    assert.ok(button("기초금액 1억 원 미만"));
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
