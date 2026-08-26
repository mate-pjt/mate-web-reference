import assert from "node:assert/strict";
import path from "node:path";
import test, { after, before } from "node:test";
import { fileURLToPath } from "node:url";

import { JSDOM } from "jsdom";
import React, { act } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { createServer } from "vite";

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

let dom;
let vite;
let BidFilterToolbar;

const virtualModules = {
  "@/components/icons": `
    import React from "react";
    export function DownArrowIcon() { return React.createElement("span", null, "⌄"); }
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
    export function Select({ placeholder }) {
      return React.createElement("button", { type: "button" }, placeholder);
    }
  `,
  "@/data/bids/browser-reader": `
    export async function searchBidIndustries() { return []; }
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

test("closing-soon hides the period control for its fixed seven-day window", () => {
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
    await click(button("1~5억"));
    await click(button("저장"));

    assert.deepEqual(saved.bidTypes, ["GOODS"]);
    assert.equal(saved.amountType, "BASE_PRICE");
    assert.equal(saved.amountMin, 100_000_000);
    assert.equal(saved.amountMax, 499_999_999);
  } finally {
    await act(async () => root.unmount());
  }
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
