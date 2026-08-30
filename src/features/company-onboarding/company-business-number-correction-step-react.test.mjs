import assert from "node:assert/strict";
import path from "node:path";
import test, { after, before } from "node:test";
import { fileURLToPath } from "node:url";

import { JSDOM } from "jsdom";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { createServer } from "vite";

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

let dom;
let vite;
let CorrectionStep;

before(async () => {
  dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", {
    url: "http://localhost/auth/company/register/document",
  });
  Object.defineProperties(globalThis, {
    window: { configurable: true, value: dom.window },
    document: { configurable: true, value: dom.window.document },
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
        { find: "@/components/ui/button", replacement: "virtual:mate-test:button" },
        { find: "@", replacement: path.join(PROJECT_ROOT, "src") },
      ],
    },
    server: { middlewareMode: true },
    plugins: [{
      name: "mate-correction-step-mocks",
      enforce: "pre",
      resolveId(source) {
        return source === "virtual:mate-test:button" ? "\0mate-test:button" : null;
      },
      load(id) {
        if (id !== "\0mate-test:button") return null;
        return `
          import React from "react";
          export function Button({ children, onClick, type = "button", ...props }) {
            return React.createElement("button", { onClick, type, ...props }, children);
          }
        `;
      },
    }],
  });
  ({ CompanyBusinessNumberCorrectionStep: CorrectionStep } = await vite.ssrLoadModule(
    "/src/features/company-onboarding/company-business-number-correction-step.tsx",
  ));
});

after(async () => {
  await vite?.close();
  dom?.window.close();
});

test("the current and certificate numbers are compared before explicit correction confirmation", async () => {
  document.getElementById("root").replaceChildren();
  const confirmed = [];
  let cancelled = false;
  const root = createRoot(document.getElementById("root"));
  try {
    await act(async () => root.render(React.createElement(CorrectionStep, {
      correction: correction(),
      onCancel() { cancelled = true; },
      onConfirm(choice) { confirmed.push(choice); },
    })));

    assert.match(document.body.textContent, /기존 메이트/);
    assert.match(document.body.textContent, /111-11-11111/);
    assert.match(document.body.textContent, /222-22-22222/);

    await click(button("다음"));
    assert.equal(confirmed.length, 0);
    assert.match(document.querySelector("[role='alert']").textContent, /선택해 주세요/);

    await click(document.querySelector("button[aria-pressed]"));
    await click(button("다음"));
    assert.deepEqual(confirmed, ["CORRECT_CURRENT_UNVERIFIED"]);

    await click(button("취소"));
    assert.equal(cancelled, true);
  } finally {
    await act(async () => root.unmount());
  }
});

function correction() {
  return {
    currentCompanyId: 7,
    currentCompanyName: "기존 메이트",
    currentBusinessNumber: "1111111111",
    certificateBusinessNumber: "2222222222",
    decisionRequired: true,
    allowedChoices: ["CORRECT_CURRENT_UNVERIFIED"],
  };
}

function button(label) {
  const found = [...document.querySelectorAll("button")]
    .find((element) => element.textContent.trim() === label);
  assert.ok(found, `button not found: ${label}`);
  return found;
}

async function click(element) {
  await act(async () => {
    element.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
  });
}
